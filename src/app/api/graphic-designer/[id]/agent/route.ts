import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { canUpdateSchool, type SchoolRole } from "@/lib/authz/schools";
import type { SchoolDesignDNA } from "@/lib/domain/graphic-design";
import { canvasDocumentSchema, type CanvasImageElement } from "@/lib/graphic-designer/canvas";
import {
  buildPastCampaignMemory,
  extractLearnedFactsFromPrompt,
  mergeDesignPlanWithConversation,
  readAgentConversationFromPlan,
  type PersistedAgentMessage,
} from "@/lib/graphic-designer/agent-memory";
import {
  GeminiAgentError,
  generateGeminiImageAsset,
  runGraphicDesignerAgentTurn,
  type AgentProgressEvent,
  type AgentVisualAttachment,
  type RunAgentTurnResult,
} from "@/lib/graphic-designer/gemini-agent";
import { persistGraphicReferenceBytes, PhotoUploadError } from "@/lib/graphic-designer/photo-upload";
import { CURATED_SCHOOL_PHOTOS } from "@/lib/graphic-designer/templates";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const requestSchema = z.object({
  prompt: z.string().trim().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(4000),
      }),
    )
    .max(12)
    .default([]),
  document: canvasDocumentSchema,
  attachedPhotoSources: z.array(z.string().trim().min(1).max(300)).max(4).default([]),
  canvasSnapshotBase64: z.string().max(2_500_000).optional(),
  selectedClarificationMessageId: z.string().max(120).optional(),
  selectedChips: z.record(z.string(), z.array(z.string())).optional(),
  stream: z.boolean().optional(),
});

function readStringField(record: Record<string, unknown> | null | undefined, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = record?.[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
}

function readHexField(record: Record<string, unknown> | null | undefined, ...keys: string[]): string | null {
  const value = readStringField(record, ...keys);
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
}

const curatedMap = new Map<string, string>(CURATED_SCHOOL_PHOTOS.map((photo) => [photo.src, photo.label]));

async function loadPhotoAttachment(
  src: string,
  schoolId: string,
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
): Promise<AgentVisualAttachment | null> {
  const curatedLabel = curatedMap.get(src);
  if (curatedLabel) {
    try {
      const fullPath = path.join(process.cwd(), "public", src.replace(/^\/+/, ""));
      const bytes = await fs.readFile(fullPath);
      return {
        kind: "photo",
        label: curatedLabel,
        src,
        mimeType: "image/jpeg",
        base64: Buffer.from(bytes).toString("base64"),
      };
    } catch {
      return null;
    }
  }

  const match = src.match(/^\/api\/graphic-designer\/photos\/([0-9a-f-]{36})$/i);
  if (!match) return null;
  const assetId = match[1];

  const { data: asset } = await supabase
    .from("school_assets")
    .select("id,storage_path,media_type,metadata")
    .eq("id", assetId)
    .eq("school_id", schoolId)
    .eq("purpose", "graphic_design_reference")
    .maybeSingle();
  if (!asset) return null;

  let { data: blob, error } = await supabase.storage.from("school-assets").download(asset.storage_path);
  if ((error || !blob) && isSupabaseAdminConfigured()) {
    const adminDownload = await createSupabaseAdminClient().storage.from("school-assets").download(asset.storage_path);
    blob = adminDownload.data;
    error = adminDownload.error;
  }
  if (error || !blob) return null;

  const bytes = Buffer.from(await blob.arrayBuffer());
  const meta = (asset.metadata && typeof asset.metadata === "object" && !Array.isArray(asset.metadata)
    ? asset.metadata
    : {}) as Record<string, unknown>;
  const label = typeof meta.label === "string" && meta.label.trim() ? meta.label.trim() : "Uploaded school photo";

  return {
    kind: "photo",
    label,
    src,
    mimeType: asset.media_type,
    base64: bytes.toString("base64"),
  };
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid design project" }, { status: 400 });
  }
  const projectId = parsedId.data;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let bodyJson: unknown;
  try {
    bodyJson = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsedBody = requestSchema.safeParse(bodyJson);
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Invalid agent request payload" }, { status: 400 });
  }

  const { data: project } = await supabase
    .from("graphic_design_projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();
  if (!project) {
    return NextResponse.json({ error: "Design project not found" }, { status: 404 });
  }

  const { data: membership } = await supabase
    .from("school_members")
    .select("role")
    .eq("school_id", project.school_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!canUpdateSchool((membership?.role ?? null) as SchoolRole | null)) {
    return NextResponse.json({ error: "Only a school manager can run the designer agent" }, { status: 403 });
  }

  type LiveSchoolRecord = {
    name?: string | null;
    description?: string | null;
    logo_url?: string | null;
    brand_profile?: Record<string, unknown> | null;
    contact_information?: Record<string, unknown> | null;
    education_profile?: Record<string, unknown> | null;
  };

  let { data: liveSchool } = await supabase
    .from("schools")
    .select("name,description,logo_url,brand_profile,contact_information,education_profile")
    .eq("id", project.school_id)
    .maybeSingle<LiveSchoolRecord>();

  if (!liveSchool && isSupabaseAdminConfigured()) {
    const { data: adminSchool } = await createSupabaseAdminClient()
      .from("schools")
      .select("name,description,logo_url,brand_profile,contact_information,education_profile")
      .eq("id", project.school_id)
      .maybeSingle<LiveSchoolRecord>();
    liveSchool = adminSchool;
  }

  const {
    prompt,
    history,
    document,
    attachedPhotoSources,
    canvasSnapshotBase64,
    selectedClarificationMessageId,
    selectedChips,
  } = parsedBody.data;
  const visualAttachments: AgentVisualAttachment[] = [];

  if (canvasSnapshotBase64) {
    const snapMatch = canvasSnapshotBase64.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (snapMatch) {
      visualAttachments.push({
        kind: "canvas_preview",
        label: "Current canvas preview",
        mimeType: snapMatch[1],
        base64: snapMatch[2],
      });
    }
  }

  const canvasPhotoSources = document.elements
    .filter((el): el is CanvasImageElement => el.type === "image" && !el.hidden)
    .map((el) => el.src);
  const candidatePhotoSources = [...new Set([...attachedPhotoSources, ...canvasPhotoSources])].slice(0, 4);

  const [loadedPhotos, { data: uploadedReferences }, pastProjectsRes] = await Promise.all([
    Promise.all(candidatePhotoSources.map((src) => loadPhotoAttachment(src, project.school_id, supabase))),
    supabase
      .from("school_assets")
      .select("id,metadata")
      .eq("school_id", project.school_id)
      .eq("purpose", "graphic_design_reference")
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("graphic_design_projects")
      .select("id,title,deliverable,brief,copy_text,canvas_state,design_plan,updated_at")
      .eq("school_id", project.school_id)
      .neq("id", projectId)
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .limit(8),
  ]);

  let pastProjectRows = pastProjectsRes.data;
  if ((!pastProjectRows || pastProjectRows.length === 0) && isSupabaseAdminConfigured()) {
    const { data: adminPastRows } = await createSupabaseAdminClient()
      .from("graphic_design_projects")
      .select("id,title,deliverable,brief,copy_text,canvas_state,design_plan,updated_at")
      .eq("school_id", project.school_id)
      .neq("id", projectId)
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .limit(8);
    if (adminPastRows && adminPastRows.length > 0) {
      pastProjectRows = adminPastRows;
    }
  }

  for (const attachment of loadedPhotos) {
    if (attachment) visualAttachments.push(attachment);
  }

  const availablePhotos = (uploadedReferences ?? []).map((row) => {
    const meta = (row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? row.metadata
      : {}) as Record<string, unknown>;
    const label = typeof meta.label === "string" && meta.label.trim() ? meta.label.trim() : "Uploaded school photo";
    return {
      src: `/api/graphic-designer/photos/${row.id}`,
      alt: label,
      source: "uploaded" as const,
    };
  });

  const pastCampaignMemory = buildPastCampaignMemory(
    (pastProjectRows ?? []) as Array<{
      id: string;
      title: string;
      deliverable: string;
      brief: string;
      copy_text?: string | null;
      canvas_state?: unknown;
      design_plan?: unknown;
      updated_at?: string | null;
    }>,
  );
  const existingPersistedConversation = readAgentConversationFromPlan(project.design_plan);
  const effectiveHistory =
    history.length >= existingPersistedConversation.length
      ? history
      : existingPersistedConversation.slice(-10).map((msg) => ({ role: msg.role, text: msg.text }));

  const dna = project.school_dna_snapshot as SchoolDesignDNA;
  const brandProfile = (liveSchool?.brand_profile ?? null) as Record<string, unknown> | null;
  const contactInfo = (liveSchool?.contact_information ?? null) as Record<string, unknown> | null;
  const eduProfile = (liveSchool?.education_profile ?? null) as Record<string, unknown> | null;
  const logoStoragePath = liveSchool?.logo_url || dna.logoStoragePath;
  const logoUrl = logoStoragePath
    ? (/^https?:\/\//i.test(logoStoragePath) ? logoStoragePath : `/api/schools/${project.school_id}/logo`)
    : null;
  const schoolName = (typeof liveSchool?.name === "string" && liveSchool.name.trim()) ? liveSchool.name.trim() : dna.schoolName;

  const templateContext = {
    schoolName,
    schoolDescription:
      (typeof liveSchool?.description === "string" && liveSchool.description.trim())
        ? liveSchool.description.trim()
        : dna.claims.description,
    title: project.title,
    deliverableLabel: project.deliverable.replaceAll("_", " "),
    copyText: project.copy_text,
    brief: project.brief,
    communicationTone: readStringField(brandProfile, "communicationTone") ?? dna.audience.communicationTone,
    targetParentDemographic: readStringField(brandProfile, "targetParentDemographic") ?? dna.audience.targetParentDemographic,
    contentPreferences: readStringField(brandProfile, "contentPreferences") ?? dna.audience.contentPreferences,
    philosophy: readStringField(eduProfile, "philosophy") ?? dna.education.philosophy,
    curriculum: readStringField(eduProfile, "curriculum") ?? dna.education.curriculum,
    ageGroups: readStringField(eduProfile, "ageGroups") ?? dna.education.ageGroups,
    facilities: readStringField(eduProfile, "facilities") ?? dna.education.facilities,
    extracurriculars: readStringField(eduProfile, "extracurriculars") ?? dna.education.extracurriculars,
    location: readStringField(contactInfo, "location", "address", "campusLocation") ?? dna.claims.location,
    contactPhone: readStringField(contactInfo, "phone", "contactPhone", "telephone", "tel", "phoneNumber"),
    contactEmail: readStringField(contactInfo, "email", "contactEmail", "emailAddress"),
    websiteUrl: readStringField(contactInfo, "website", "websiteUrl", "url", "web"),
    uniqueSellingPoints: readStringField(eduProfile, "uniqueSellingPoints") ?? dna.claims.uniqueSellingPoints,
    admissionsInformation: readStringField(eduProfile, "admissionsInformation") ?? dna.claims.admissionsInformation,
    primaryColour: readHexField(brandProfile, "primaryColour") ?? dna.visualStyle.primaryColour,
    secondaryColour: readHexField(brandProfile, "secondaryColour") ?? dna.visualStyle.secondaryColour,
    typography: readStringField(brandProfile, "typography") ?? dna.visualStyle.typography,
    logoUrl,
    photoUrl: attachedPhotoSources[0] ?? availablePhotos[0]?.src ?? null,
  };

  const generateAndStoreImage = async ({
    prompt: imagePrompt,
    label,
    aspectRatio,
    highResolution,
    sourceImage,
  }: {
    prompt: string;
    label: string;
    aspectRatio: "1:1" | "3:4" | "4:3" | "9:16" | "16:9";
    highResolution?: boolean;
    sourceImage?: { data: string; mimeType: string };
  }) => {
    const generated = await generateGeminiImageAsset({
      prompt: imagePrompt,
      aspectRatio,
      highResolution,
      sourceImage,
    });
    const saved = await persistGraphicReferenceBytes({
      projectId,
      schoolId: project.school_id,
      userId: user.id,
      bytes: generated.bytes,
      mediaType: generated.mediaType,
      label,
      width: generated.width,
      height: generated.height,
      extraMetadata: {
        source: "gemini_agent",
        aspectRatio,
        prompt: imagePrompt.slice(0, 400),
      },
      supabaseClient: supabase,
    });
    return { ...saved, type: "image" as const };
  };

  const persistTurnState = async (result: RunAgentTurnResult) => {
    try {
      const baseConversation: PersistedAgentMessage[] = existingPersistedConversation.length > 0
        ? existingPersistedConversation.map((msg) =>
            selectedClarificationMessageId && msg.id === selectedClarificationMessageId && selectedChips
              ? { ...msg, selectedChips }
              : msg,
          )
        : history.map((msg, idx) => ({
            id: `restored-${idx + 1}`,
            role: msg.role,
            text: msg.text,
          }));

      const nowIso = new Date().toISOString();
      const updatedConversation: PersistedAgentMessage[] = [
        ...baseConversation,
        {
          id: `user-${crypto.randomUUID()}`,
          role: "user",
          text: prompt,
          createdAt: nowIso,
        },
        {
          id: `assistant-${crypto.randomUUID()}`,
          role: "assistant",
          text: result.reply,
          ...(result.appliedTools.length ? { appliedTools: result.appliedTools } : {}),
          ...(result.thoughtSteps.length ? { thoughtSteps: result.thoughtSteps } : {}),
          ...(result.clarifyingPrompt ? { clarifyingPrompt: result.clarifyingPrompt } : {}),
          createdAt: nowIso,
        },
      ];

      const nextPlan = mergeDesignPlanWithConversation(
        project.design_plan,
        updatedConversation,
        extractLearnedFactsFromPrompt(prompt),
      );

      if (isSupabaseAdminConfigured()) {
        const admin = createSupabaseAdminClient();
        const { error: planSaveError } = await admin
          .from("graphic_design_projects")
          .update({
            design_plan: nextPlan,
            updated_at: nowIso,
          })
          .eq("id", projectId)
          .eq("school_id", project.school_id);
        if (planSaveError) {
          console.error("Graphic designer plan persistence failed", {
            projectId,
            error: planSaveError.message,
          });
        }
      }

      if (result.documentChanged) {
        const { error: canvasSaveError } = await supabase.rpc("save_graphic_design_canvas", {
          target_project_id: projectId,
          state: result.document,
        });
        if (canvasSaveError) {
          console.error("Graphic designer canvas persistence failed", {
            projectId,
            error: canvasSaveError.message,
          });
        }
      }
    } catch (persistError) {
      console.error("Graphic designer turn persistence warning", {
        projectId,
        error: persistError instanceof Error ? persistError.message : "unknown",
      });
    }
  };

  const wantsStream =
    parsedBody.data.stream === true ||
    (request.headers.get("accept") ?? "").includes("application/x-ndjson");

  if (wantsStream) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let isClosed = false;
        let currentStageLabel = "Inspecting School DNA & past campaigns…";
        const abortController = new AbortController();
        const onRequestAbort = () => abortController.abort();
        request.signal.addEventListener("abort", onRequestAbort, { once: true });

        const writeEvent = (event: AgentProgressEvent) => {
          if (isClosed) return;
          if (event.type === "tool") {
            currentStageLabel = event.label;
          }
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          } catch {
            isClosed = true;
          }
        };

        writeEvent({ type: "tool", label: currentStageLabel });
        const keepaliveTimer = setInterval(() => {
          writeEvent({ type: "tool", label: currentStageLabel });
        }, 4000);

        try {
          const result = await runGraphicDesignerAgentTurn(
            {
              prompt,
              history: effectiveHistory,
              document,
              templateContext,
              availablePhotos,
              visualAttachments,
              pastCampaignMemory,
            },
            {
              signal: abortController.signal,
              onProgress: (event) => {
                writeEvent(event);
              },
              generateAndStoreImage,
            },
          );
          await persistTurnState(result);
          writeEvent({ type: "result", payload: result });
        } catch (error) {
          if (error instanceof GeminiAgentError || error instanceof PhotoUploadError) {
            writeEvent({
              type: "error",
              error: error.message,
              code: error instanceof GeminiAgentError ? error.code : undefined,
            });
          } else {
            console.error("Graphic designer agent stream error", {
              projectId,
              name: error instanceof Error ? error.name : "unknown",
              error: error instanceof Error ? error.message.slice(0, 240) : "unknown",
            });
            writeEvent({ type: "error", error: "The Graphic Designer agent could not finish this request." });
          }
        } finally {
          clearInterval(keepaliveTimer);
          request.signal.removeEventListener("abort", onRequestAbort);
          if (!isClosed) {
            isClosed = true;
            try {
              controller.close();
            } catch {
              // Ignore double close
            }
          }
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  }

  try {
    const result = await runGraphicDesignerAgentTurn(
      {
        prompt,
        history: effectiveHistory,
        document,
        templateContext,
        availablePhotos,
        visualAttachments,
        pastCampaignMemory,
      },
      {
        signal: request.signal,
        generateAndStoreImage,
      },
    );
    await persistTurnState(result);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof GeminiAgentError || error instanceof PhotoUploadError) {
      return NextResponse.json(
        { error: error.message, code: error instanceof GeminiAgentError ? error.code : undefined },
        { status: error.status },
      );
    }
    console.error("Graphic designer agent route error", {
      projectId,
      name: error instanceof Error ? error.name : "unknown",
      error: error instanceof Error ? error.message.slice(0, 240) : "unknown",
    });
    return NextResponse.json({ error: "The Graphic Designer agent could not finish this request." }, { status: 500 });
  }
}
