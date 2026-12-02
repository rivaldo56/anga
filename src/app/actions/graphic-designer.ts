"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { SchoolDesignDNA } from "@/lib/domain/graphic-design";
import { createSchoolDesignDNA } from "@/lib/graphic-designer/school-dna";
import { createGraphicDesignProvider } from "@/lib/graphic-designer/muapi";
import { extractDesignPlan } from "@/lib/graphic-designer/plan";
import { imageDimensions, validateGraphicAssetUrl } from "@/lib/graphic-designer/image";
import { createBuiltInDesignPlan } from "@/lib/graphic-designer/local-plan";
import {
  createGeminiDesignPlan,
  GeminiAgentError,
  isGeminiConfigured,
  type GeminiDesignPlan,
} from "@/lib/graphic-designer/gemini-agent";
import { storeGraphicReferencePhoto } from "@/lib/graphic-designer/photo-upload";
import { canvasDocumentSchema, createSchoolCanvasDocument, type CanvasDocument } from "@/lib/graphic-designer/canvas";
import { GRAPHIC_DESIGN_TEMPLATES } from "@/lib/graphic-designer/templates";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { canUpdateSchool, type SchoolRole } from "@/lib/authz/schools";

const projectInputSchema = z.object({
  schoolId: z.uuid(),
  title: z.string().trim().min(2).max(120),
  deliverable: z.enum(["instagram_square", "instagram_portrait", "story", "landscape_banner", "a4_flyer"]),
  generationMode: z.enum(["builtin", "provider"]),
  brief: z.string().trim().min(10).max(4000),
  copyText: z.string().trim().max(2000),
});

function fail(message: string): never {
  redirect(`/graphic-designer?error=${encodeURIComponent(message)}`);
}

function isNextRedirectError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "digest" in error);
}

function parseProjectIdOrFail(rawProjectId: FormDataEntryValue | null): string {
  const parsed = projectIdSchema.safeParse(rawProjectId);
  if (!parsed.success) fail("The design project reference is invalid");
  return parsed.data;
}

function buildStarterCanvasForSchool(
  school: {
    id: string;
    logo_url?: string | null;
    contact_information?: Record<string, unknown> | null;
    education_profile?: Record<string, unknown> | null;
  },
  dna: SchoolDesignDNA,
  input: z.infer<typeof projectInputSchema>,
  photoUrl: string | null,
) {
  const contactInfo = (school.contact_information ?? null) as Record<string, unknown> | null;
  const eduProfile = (school.education_profile ?? null) as Record<string, unknown> | null;
  const readStr = (obj: Record<string, unknown> | null, ...keys: string[]) => {
    for (const key of keys) {
      const value = obj?.[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
    return null;
  };
  const logoStoragePath = school.logo_url || dna.logoStoragePath;
  const logoUrl = logoStoragePath
    ? (/^https?:\/\//i.test(logoStoragePath) ? logoStoragePath : `/api/schools/${school.id}/logo`)
    : null;
  const template = GRAPHIC_DESIGN_TEMPLATES.find((item) => item.id === input.deliverable) ?? GRAPHIC_DESIGN_TEMPLATES[0];
  return createSchoolCanvasDocument({
    schoolName: dna.schoolName,
    title: input.title,
    copyText: input.copyText,
    brief: input.brief,
    curriculum: readStr(eduProfile, "curriculum") ?? dna.education.curriculum,
    ageGroups: readStr(eduProfile, "ageGroups") ?? dna.education.ageGroups,
    facilities: readStr(eduProfile, "facilities") ?? dna.education.facilities,
    extracurriculars: readStr(eduProfile, "extracurriculars") ?? dna.education.extracurriculars,
    location: readStr(contactInfo, "location", "address", "campusLocation") ?? dna.claims.location,
    contactPhone: readStr(contactInfo, "phone", "contactPhone", "telephone", "tel", "phoneNumber"),
    contactEmail: readStr(contactInfo, "email", "contactEmail", "emailAddress"),
    websiteUrl: readStr(contactInfo, "website", "websiteUrl", "url", "web"),
    uniqueSellingPoints: readStr(eduProfile, "uniqueSellingPoints") ?? dna.claims.uniqueSellingPoints,
    admissionsInformation: readStr(eduProfile, "admissionsInformation") ?? dna.claims.admissionsInformation,
    primaryColour: dna.visualStyle.primaryColour,
    secondaryColour: dna.visualStyle.secondaryColour,
    typography: dna.visualStyle.typography,
    logoUrl,
    photoUrl,
    width: template.width,
    height: template.height,
  });
}

export async function createGraphicDesignProject(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  try {
    const input = projectInputSchema.parse({
      schoolId: formData.get("schoolId"), title: formData.get("title"), deliverable: formData.get("deliverable"),
      brief: formData.get("brief"), copyText: formData.get("copyText") ?? "", generationMode: formData.get("generationMode"),
    });
    const { data: school, error: schoolError } = await supabase.from("schools")
      .select("id,name,description,logo_url,updated_at,brand_profile,contact_information,education_profile")
      .eq("id", input.schoolId).single();
    if (schoolError || !school) fail("You are not authorised to use that school");
    const schoolDna = createSchoolDesignDNA(school);
    const { data: projectId, error } = await supabase.rpc("create_graphic_design_project", { project_input: {
      school_id: input.schoolId, title: input.title, deliverable: input.deliverable, brief: input.brief,
      copy_text: input.copyText, generation_mode: input.generationMode, school_dna_snapshot: schoolDna,
    } });
    if (error || typeof projectId !== "string") {
      console.error("Graphic design draft creation failed", { code: error?.code ?? "invalid_response" });
      fail(error?.code === "PGRST202" ? "Graphic Designer setup is pending the database migration" : "The design draft could not be saved");
    }

    let enteredStudio = false;
    if (isSupabaseAdminConfigured()) {
      const admin = createSupabaseAdminClient();
      if (input.generationMode === "builtin") {
        const builtinPlan = createBuiltInDesignPlan({ title: input.title, deliverable: input.deliverable, copyText: input.copyText });
        const { error: planErr } = await admin.rpc("propose_builtin_graphic_design_plan", {
          target_project_id: projectId,
          plan: builtinPlan,
          actor_user_id: user.id,
        });
        if (!planErr) {
          const { error: approveErr } = await supabase.rpc("approve_builtin_graphic_design_project", {
            target_project_id: projectId,
          });
          if (!approveErr) enteredStudio = true;
        }
      } else {
        const starterPlan = {
          title: `${input.title} · Studio session`,
          totalCredits: 0,
          nodes: [
            {
              id: "brief_assessment",
              tool: "gemini_agent",
              label: "Reflective brief assessment & studio design",
              dependsOn: [],
              estimatedCredits: 0,
            },
          ],
          notes: ["Opened live Gemini Graphic Designer studio immediately on submission."],
        };
        const { error: startErr } = await admin.rpc("start_graphic_design_plan", {
          target_project_id: projectId,
          remote_session_id: `gemini-session-${projectId}`,
          remote_job_id: `gemini-plan-${crypto.randomUUID()}`,
          actor_user_id: user.id,
        });
        if (!startErr) {
          const { error: proposeErr } = await admin.rpc("propose_graphic_design_plan", {
            target_project_id: projectId,
            plan: starterPlan,
            provider_name: "gemini",
            model_name: "gemini-4-hydrogen",
            actor_user_id: user.id,
          });
          if (!proposeErr) {
            const { data: localJobId, error: jobErr } = await supabase.rpc("approve_and_request_graphic_design_job", {
              target_project_id: projectId,
            });
            if (!jobErr && typeof localJobId === "string") {
              const { error: completeErr } = await admin.rpc("complete_graphic_design_job", {
                target_job_id: localJobId,
                result: { credits: 0, mode: "gemini_agent", provider: "gemini" },
                actor_user_id: user.id,
              });
              if (!completeErr) enteredStudio = true;
            }
          }
        }
      }

      if (enteredStudio) {
        const { data: uploadedRef } = await supabase
          .from("school_assets")
          .select("id")
          .eq("school_id", input.schoolId)
          .eq("purpose", "graphic_design_reference")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        const starterDoc = buildStarterCanvasForSchool(
          school as {
            id: string;
            logo_url?: string | null;
            contact_information?: Record<string, unknown> | null;
            education_profile?: Record<string, unknown> | null;
          },
          schoolDna,
          input,
          uploadedRef?.id ? `/api/graphic-designer/photos/${uploadedRef.id}` : null,
        );
        await supabase.rpc("save_graphic_design_canvas", { target_project_id: projectId, state: starterDoc });
      }
    }

    redirect(
      input.generationMode === "provider" && enteredStudio
        ? `/graphic-designer/${projectId}?autostart=1`
        : `/graphic-designer/${projectId}`,
    );
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Graphic design draft validation failed", { error: error instanceof Error ? error.message : "unknown" });
    fail("Check the school, title and brief, then try again");
  }
}

const projectIdSchema = z.uuid();

async function projectContext(projectId: string) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: project } = await supabase.from("graphic_design_projects").select("*").eq("id", projectId).single();
  if (!project) redirect("/graphic-designer?error=Design+project+not+found");
  const { data: membership } = await supabase.from("school_members").select("role").eq("school_id", project.school_id).eq("user_id", user.id).single();
  return { supabase, user, project, canManage: canUpdateSchool((membership?.role ?? null) as SchoolRole | null) };
}

function projectMessage(projectId: string, kind: "error" | "notice", message: string): never {
  redirect(`/graphic-designer/${projectId}?${kind}=${encodeURIComponent(message)}`);
}

async function managerProjectContext(projectId: string) {
  const context = await projectContext(projectId);
  if (!context.canManage) projectMessage(projectId, "error", "Only a school manager can change or generate designs");
  return context;
}

export async function requestGraphicDesignPlan(formData: FormData) {
  const projectId = parseProjectIdOrFail(formData.get("projectId"));
  const { user, project } = await managerProjectContext(projectId);
  if (project.status !== "draft") projectMessage(projectId, "error", "This project is not ready for a new plan");
  if (!isSupabaseAdminConfigured()) {
    projectMessage(projectId, "error", "Server-side Supabase administration is not configured. Add SUPABASE_SERVICE_ROLE_KEY to .env.local and restart the server.");
  }
  try {
    if (project.generation_mode === "builtin") {
      const plan = createBuiltInDesignPlan({ title: project.title, deliverable: project.deliverable, copyText: project.copy_text });
      const { error } = await createSupabaseAdminClient().rpc("propose_builtin_graphic_design_plan", {
        target_project_id: projectId, plan, actor_user_id: user.id,
      });
      if (error) throw error;
      revalidatePath(`/graphic-designer/${projectId}`);
      projectMessage(projectId, "notice", "The free built-in plan is ready. It uses Anga templates and browser export without provider charges.");
    }
    if (isGeminiConfigured()) {
      const plan = await createGeminiDesignPlan({
        title: project.title,
        deliverable: project.deliverable,
        brief: project.brief,
        copyText: project.copy_text,
        schoolDnaSnapshot: project.school_dna_snapshot as SchoolDesignDNA,
      });
      const admin = createSupabaseAdminClient();
      const { error: startError } = await admin.rpc("start_graphic_design_plan", {
        target_project_id: projectId,
        remote_session_id: `gemini-session-${projectId}`,
        remote_job_id: `gemini-plan-${crypto.randomUUID()}`,
        actor_user_id: user.id,
      });
      if (startError) throw startError;
      const { error: proposeError } = await admin.rpc("propose_graphic_design_plan", {
        target_project_id: projectId,
        plan,
        provider_name: "gemini",
        model_name: "gemini-4-hydrogen",
        actor_user_id: user.id,
      });
      if (proposeError) throw proposeError;
      revalidatePath(`/graphic-designer/${projectId}`);
      projectMessage(projectId, "notice", "Your Gemini creative plan is ready to review and approve.");
    }
    if (!process.env.MU_API_KEY || !process.env.MU_API_BASE_URL) {
      projectMessage(projectId, "error", "GEMINI_API_KEY is not configured. Add it to .env.local or choose the built-in free mode in a new project.");
    }
    const provider = createGraphicDesignProvider();
    const session = await provider.createSession({ name: project.title });
    const remote = await provider.proposePlan(session.id, { brief: project.brief, deliverable: project.deliverable, copyText: project.copy_text, schoolDnaSnapshot: project.school_dna_snapshot as Record<string, unknown> });
    const { error } = await createSupabaseAdminClient().rpc("start_graphic_design_plan", {
      target_project_id: projectId, remote_session_id: session.id, remote_job_id: remote.jobId, actor_user_id: user.id,
    });
    if (error) throw error;
    revalidatePath(`/graphic-designer/${projectId}`);
    projectMessage(projectId, "notice", "The provider is preparing a plan. Check again shortly.");
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    if (error instanceof GeminiAgentError) {
      projectMessage(projectId, "error", error.message);
    }
    console.error("Graphic design planning failed", { projectId, error: error instanceof Error ? error.message : "unknown" });
    projectMessage(projectId, "error", "Planning could not start. Check the server configuration and try again.");
  }
}

export async function refreshGraphicDesignPlan(formData: FormData) {
  const projectId = parseProjectIdOrFail(formData.get("projectId"));
  const { user, project } = await managerProjectContext(projectId);
  if (project.status !== "planning" || !project.provider_plan_job_id) projectMessage(projectId, "error", "No plan is currently being prepared");
  try {
    const provider = createGraphicDesignProvider();
    const page = await provider.getJobEvents(project.provider_plan_job_id);
    const providerError = page.events.findLast((event) => event.type === "error");
    if (providerError) {
      await createSupabaseAdminClient().rpc("fail_graphic_design_plan", { target_project_id: projectId, safe_error_code: "provider_plan_failed", actor_user_id: user.id });
      projectMessage(projectId, "error", "The provider could not prepare this plan. You can try again.");
    }
    if (!page.events.some((event) => event.type === "plan_propose")) projectMessage(projectId, "notice", "The plan is still being prepared.");
    const plan = extractDesignPlan(page.events);
    const { error } = await createSupabaseAdminClient().rpc("propose_graphic_design_plan", {
      target_project_id: projectId, plan, provider_name: provider.name, model_name: "provider_auto", actor_user_id: user.id,
    });
    if (error) throw error;
    revalidatePath(`/graphic-designer/${projectId}`);
    projectMessage(projectId, "notice", "The plan is ready for review. No credits have been spent yet.");
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Graphic design plan refresh failed", { projectId, error: error instanceof Error ? error.name : "unknown" });
    projectMessage(projectId, "error", "The plan could not be refreshed safely");
  }
}

async function startQueuedGraphicDesignJob(projectId: string, userId: string, remoteJobId: string, localJobId: string) {
  const provider = createGraphicDesignProvider();
  const { error } = await createSupabaseAdminClient().rpc("start_graphic_design_job", {
    target_job_id: localJobId, remote_job_id: remoteJobId, provider_name: provider.name, model_name: "provider_auto", actor_user_id: userId,
  });
  if (error) throw error;
  await provider.startApprovedJob(remoteJobId);
  revalidatePath(`/graphic-designer/${projectId}`);
}

export async function approveGraphicDesignPlan(formData: FormData) {
  const projectId = parseProjectIdOrFail(formData.get("projectId"));
  const { supabase, user, project } = await managerProjectContext(projectId);
  if (project.status !== "planned") projectMessage(projectId, "error", "This plan is not ready for approval");
  try {
    if (project.plan_provider === "builtin") {
      const { error } = await supabase.rpc("approve_builtin_graphic_design_project", { target_project_id: projectId });
      if (error) projectMessage(projectId, "error", "The built-in design could not be approved");
      revalidatePath(`/graphic-designer/${projectId}`);
      projectMessage(projectId, "notice", "The built-in design is ready to edit and export without provider charges.");
    }
    if (project.plan_provider === "gemini") {
      if (!isSupabaseAdminConfigured()) {
        projectMessage(projectId, "error", "Server-side Supabase administration is not configured. Add SUPABASE_SERVICE_ROLE_KEY to .env.local and restart the server.");
      }
      const { data: localJobId, error: jobError } = await supabase.rpc("approve_and_request_graphic_design_job", { target_project_id: projectId });
      if (jobError || typeof localJobId !== "string") projectMessage(projectId, "error", "The Gemini design workspace could not be initialized");
      const { error: completeError } = await createSupabaseAdminClient().rpc("complete_graphic_design_job", {
        target_job_id: localJobId,
        result: { credits: 0, mode: "gemini_agent", provider: "gemini" },
        actor_user_id: user.id,
      });
      if (completeError) projectMessage(projectId, "error", "The Gemini design project could not move to studio review");

      const plan = (project.design_plan ?? null) as GeminiDesignPlan | null;
      if (plan?.creativeDirection) {
        const [{ data: schoolRow }, { data: uploadedRef }] = await Promise.all([
          supabase
            .from("schools")
            .select("logo_url,contact_information,education_profile")
            .eq("id", project.school_id)
            .maybeSingle(),
          supabase
            .from("school_assets")
            .select("id")
            .eq("school_id", project.school_id)
            .eq("purpose", "graphic_design_reference")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        const dna = project.school_dna_snapshot as SchoolDesignDNA;
        const contactInfo = (schoolRow?.contact_information ?? null) as Record<string, unknown> | null;
        const eduProfile = (schoolRow?.education_profile ?? null) as Record<string, unknown> | null;
        const readStr = (obj: Record<string, unknown> | null, ...keys: string[]) => {
          for (const key of keys) {
            const value = obj?.[key];
            if (typeof value === "string" && value.trim()) return value.trim();
          }
          return null;
        };
        const logoStoragePath = schoolRow?.logo_url || dna.logoStoragePath;
        const logoUrl = logoStoragePath
          ? (/^https?:\/\//i.test(logoStoragePath) ? logoStoragePath : `/api/schools/${project.school_id}/logo`)
          : null;
        const template = GRAPHIC_DESIGN_TEMPLATES.find((item) => item.id === project.deliverable) ?? GRAPHIC_DESIGN_TEMPLATES[0];
        const initialDoc = createSchoolCanvasDocument({
          schoolName: dna.schoolName,
          title: plan.creativeDirection.headline || project.title,
          copyText: [plan.creativeDirection.headline, plan.creativeDirection.subcopy, plan.creativeDirection.cta].filter(Boolean).join("\n"),
          brief: plan.creativeDirection.subcopy || project.brief,
          curriculum: readStr(eduProfile, "curriculum") ?? dna.education.curriculum,
          ageGroups: readStr(eduProfile, "ageGroups") ?? dna.education.ageGroups,
          facilities: readStr(eduProfile, "facilities") ?? dna.education.facilities,
          extracurriculars: readStr(eduProfile, "extracurriculars") ?? dna.education.extracurriculars,
          location: readStr(contactInfo, "location", "address", "campusLocation") ?? dna.claims.location,
          contactPhone: readStr(contactInfo, "phone", "contactPhone", "telephone", "tel", "phoneNumber"),
          contactEmail: readStr(contactInfo, "email", "contactEmail", "emailAddress"),
          websiteUrl: readStr(contactInfo, "website", "websiteUrl", "url", "web"),
          uniqueSellingPoints: readStr(eduProfile, "uniqueSellingPoints") ?? dna.claims.uniqueSellingPoints,
          admissionsInformation: readStr(eduProfile, "admissionsInformation") ?? dna.claims.admissionsInformation,
          primaryColour: dna.visualStyle.primaryColour,
          secondaryColour: dna.visualStyle.secondaryColour,
          typography: dna.visualStyle.typography,
          logoUrl,
          photoUrl: uploadedRef?.id ? `/api/graphic-designer/photos/${uploadedRef.id}` : null,
          width: template.width,
          height: template.height,
          templateStyle: plan.creativeDirection.templateStyle,
        });
        await supabase.rpc("save_graphic_design_canvas", { target_project_id: projectId, state: initialDoc });
      }
      revalidatePath(`/graphic-designer/${projectId}`);
      projectMessage(projectId, "notice", "Gemini creative plan approved. Chat with the Graphic Designer agent or refine layers on the canvas.");
    }
    if (!project.provider_plan_job_id) projectMessage(projectId, "error", "This provider plan is missing its job reference");
    const { data: localJobId, error: jobError } = await supabase.rpc("approve_and_request_graphic_design_job", { target_project_id: projectId });
    if (jobError || typeof localJobId !== "string") projectMessage(projectId, "error", "The generation job could not be created");
    try {
      await startQueuedGraphicDesignJob(projectId, user.id, project.provider_plan_job_id, localJobId);
      projectMessage(projectId, "notice", "Generation started. Refresh to see provider progress.");
    } catch (error) {
      if (isNextRedirectError(error)) throw error;
      console.error("Graphic design generation start failed", { projectId, error: error instanceof Error ? error.name : "unknown" });
      projectMessage(projectId, "error", "The approval outcome is uncertain. Refresh generation status before trying another paid action.");
    }
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    console.error("Graphic design plan approval failed", { projectId, error: error instanceof Error ? error.message : "unknown" });
    projectMessage(projectId, "error", "The design plan could not be approved safely");
  }
}

export async function retryGraphicDesignJobStart(formData: FormData) {
  const projectId = parseProjectIdOrFail(formData.get("projectId"));
  const { supabase, user, project } = await managerProjectContext(projectId);
  const { data: job } = await supabase.from("graphic_design_jobs").select("id").eq("project_id", projectId).eq("status", "queued").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!job || !project.provider_plan_job_id) projectMessage(projectId, "error", "No queued generation job was found");
  try {
    await startQueuedGraphicDesignJob(projectId, user.id, project.provider_plan_job_id, job.id);
    projectMessage(projectId, "notice", "Generation started.");
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    console.error("Graphic design retry failed", { projectId, error: error instanceof Error ? error.name : "unknown" });
    projectMessage(projectId, "error", "Generation still could not start");
  }
}

export async function saveGraphicDesignCanvas(projectIdInput: string, stateInput: CanvasDocument) {
  const projectId = projectIdSchema.parse(projectIdInput);
  const { supabase } = await managerProjectContext(projectId);
  const state = canvasDocumentSchema.parse(stateInput);
  const { error } = await supabase.rpc("save_graphic_design_canvas", { target_project_id: projectId, state });
  if (error) throw new Error("The composition could not be saved");
  revalidatePath(`/graphic-designer/${projectId}`);
}

export async function uploadGraphicCanvasPhoto(
  projectIdInput: string,
  formData: FormData,
): Promise<{ id: string; src: string; alt: string }> {
  const uploaded = await storeGraphicReferencePhoto(projectIdInput, formData);
  revalidatePath(`/graphic-designer/${projectIdInput}`);
  return uploaded;
}

export async function saveBuiltInGraphicExport(projectIdInput: string, formData: FormData) {
  const projectId = projectIdSchema.parse(projectIdInput);
  const { supabase, user, project } = await managerProjectContext(projectId);
  if (!["builtin", "gemini"].includes(project.plan_provider ?? "") || !["review", "completed"].includes(project.status)) throw new Error("This project is not ready for a canvas export");
  const file = formData.get("file");
  if (!(file instanceof File) || file.type !== "image/png" || file.size < 1 || file.size > 5 * 1024 * 1024) throw new Error("The PNG export is invalid");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const dimensions = imageDimensions(bytes, file.type);
  const template = GRAPHIC_DESIGN_TEMPLATES.find((item) => item.id === project.deliverable);
  if (!template || dimensions.width !== template.width || dimensions.height !== template.height) throw new Error("The PNG dimensions do not match the selected template");
  const { data: job } = await supabase.from("graphic_design_jobs").select("id").eq("project_id", projectId).eq("status", "completed").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!job) throw new Error("The export job is missing");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (!isSupabaseAdminConfigured()) throw new Error("Server-side Supabase administration is not configured. Add SUPABASE_SERVICE_ROLE_KEY to .env.local to save PNG exports.");
  const admin = createSupabaseAdminClient();
  const { data: existing, error: existingError } = await admin.from("graphic_design_assets").select("id").eq("project_id", projectId).eq("sha256", sha256).limit(1).maybeSingle();
  if (existingError) throw new Error("The PNG could not be checked for duplicates");
  if (existing) {
    revalidatePath(`/graphic-designer/${projectId}`);
    return;
  }
  const storagePath = `${project.school_id}/designs/outputs/${projectId}/${crypto.randomUUID()}.png`;
  const { error: uploadError } = await admin.storage.from("school-assets").upload(storagePath, bytes, { contentType: file.type, upsert: false });
  if (uploadError) throw new Error("The PNG could not be stored");
  const { data: schoolAsset, error: assetError } = await admin.from("school_assets").insert({
    school_id: project.school_id, storage_path: storagePath, media_type: file.type, purpose: "graphic_design", uploaded_by: user.id,
    metadata: { projectId, providerAssetId: `builtin-${sha256}`, version: 1 },
  }).select("id").single();
  if (assetError || !schoolAsset) {
    await admin.storage.from("school-assets").remove([storagePath]);
    throw new Error("The PNG record could not be saved");
  }
  const { error: designAssetError } = await admin.rpc("record_graphic_design_asset", {
    target_job_id: job.id, target_school_asset_id: schoolAsset.id, target_storage_path: storagePath,
    asset_input: { provider_asset_id: `builtin-${sha256}`, media_type: file.type, ...dimensions, byte_size: bytes.byteLength, sha256, metadata: { version: 1, sourceTool: "browser_canvas" } },
    actor_user_id: user.id,
  });
  if (designAssetError) {
    await Promise.all([admin.from("school_assets").delete().eq("id", schoolAsset.id), admin.storage.from("school-assets").remove([storagePath])]);
    throw new Error("The PNG design record could not be saved");
  }
  revalidatePath(`/graphic-designer/${projectId}`);
}

export async function approveGraphicDesignAsset(formData: FormData) {
  const projectId = parseProjectIdOrFail(formData.get("projectId"));
  const parsedAssetId = z.uuid().safeParse(formData.get("assetId"));
  if (!parsedAssetId.success) projectMessage(projectId, "error", "The selected graphic asset is invalid");
  try {
    const { supabase } = await managerProjectContext(projectId);
    const { error } = await supabase.rpc("approve_graphic_design_asset", { target_project_id: projectId, target_asset_id: parsedAssetId.data });
    if (error) projectMessage(projectId, "error", "The selected graphic could not be approved");
    revalidatePath(`/graphic-designer/${projectId}`);
    projectMessage(projectId, "notice", "The graphic is approved and ready to download.");
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    console.error("Graphic design asset approval failed", { projectId, error: error instanceof Error ? error.message : "unknown" });
    projectMessage(projectId, "error", "The selected graphic could not be approved safely");
  }
}

async function importGraphicAsset(input: { url: string; label: string; sourceTool?: string | null }, project: Record<string, unknown>, jobId: string, userId: string, lineage: Record<string, unknown>) {
  const allowedHosts = (process.env.MU_API_ASSET_HOSTS ?? "").split(",").map((host) => host.trim().toLowerCase()).filter(Boolean);
  const url = validateGraphicAssetUrl(input.url, allowedHosts);
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(60_000) });
  const mediaType = response.headers.get("content-type")?.split(";", 1)[0]?.toLowerCase() ?? "";
  const declaredSize = Number(response.headers.get("content-length") ?? 0);
  if (!response.ok || (declaredSize && declaredSize > 5 * 1024 * 1024)) throw new Error("Provider asset download failed");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength < 1 || bytes.byteLength > 5 * 1024 * 1024) throw new Error("Provider asset size is invalid");
  const dimensions = imageDimensions(bytes, mediaType);
  const extension = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[mediaType];
  if (!extension) throw new Error("Provider asset type is invalid");
  const schoolId = z.uuid().parse(project.school_id);
  const projectId = z.uuid().parse(project.id);
  const storagePath = `${schoolId}/designs/outputs/${projectId}/${crypto.randomUUID()}.${extension}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const admin = createSupabaseAdminClient();
  const { error: uploadError } = await admin.storage.from("school-assets").upload(storagePath, bytes, { contentType: mediaType, upsert: false });
  if (uploadError) throw uploadError;
  const { data: schoolAsset, error: assetError } = await admin.from("school_assets").insert({
    school_id: schoolId, storage_path: storagePath, media_type: mediaType, purpose: "graphic_design", uploaded_by: userId,
    metadata: { providerAssetId: input.label, sourceTool: input.sourceTool ?? null, projectId, ...lineage },
  }).select("id").single();
  if (assetError || !schoolAsset) {
    await admin.storage.from("school-assets").remove([storagePath]);
    throw assetError ?? new Error("Asset record failed");
  }
  const { error: designAssetError } = await admin.rpc("record_graphic_design_asset", {
    target_job_id: jobId, target_school_asset_id: schoolAsset.id, target_storage_path: storagePath,
    asset_input: { provider_asset_id: input.label, media_type: mediaType, ...dimensions, byte_size: bytes.byteLength, sha256, metadata: { sourceTool: input.sourceTool ?? null, ...lineage } },
    actor_user_id: userId,
  });
  if (designAssetError) {
    await Promise.all([admin.from("school_assets").delete().eq("id", schoolAsset.id), admin.storage.from("school-assets").remove([storagePath])]);
    throw designAssetError;
  }
}

export async function refreshGraphicDesignGeneration(formData: FormData) {
  const projectId = parseProjectIdOrFail(formData.get("projectId"));
  const { supabase, user, project } = await managerProjectContext(projectId);
  const { data: job } = await supabase.from("graphic_design_jobs").select("id,status,provider_job_id,request_payload").eq("project_id", projectId).in("status", ["queued", "running"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!job?.provider_job_id) projectMessage(projectId, "error", "No active provider job was found");
  try {
    const provider = createGraphicDesignProvider();
    const status = await provider.getJobStatus(job.provider_job_id);
    if (["failed", "error", "cancelled"].includes(status.status.toLowerCase())) {
      await createSupabaseAdminClient().rpc("fail_graphic_design_job", { target_job_id: job.id, safe_error_code: "provider_generation_failed", actor_user_id: user.id });
      projectMessage(projectId, "error", "The provider could not complete this design");
    }
    if (!["completed", "complete", "done", "succeeded"].includes(status.status.toLowerCase())) projectMessage(projectId, "notice", `Generation is ${status.status.toLowerCase()}.`);
    const remoteAssets = (await provider.listAssets(z.string().min(1).parse(project.provider_session_id))).filter((asset) => asset.kind === "image" && asset.sourceTool !== "upload");
    if (!remoteAssets.length) throw new Error("Provider completed without image assets");
    const { data: existing } = await supabase.from("graphic_design_assets").select("provider_asset_id").eq("project_id", projectId);
    const known = new Set((existing ?? []).map((asset) => asset.provider_asset_id));
    const requestPayload = job.request_payload && typeof job.request_payload === "object" && !Array.isArray(job.request_payload) ? job.request_payload as Record<string, unknown> : {};
    const lineage = { parentAssetId: requestPayload.parent_asset_id ?? null, version: requestPayload.version ?? 1 };
    for (const asset of remoteAssets.filter((item) => !known.has(item.label))) await importGraphicAsset(asset, project, job.id, user.id, lineage);
    const { error } = await createSupabaseAdminClient().rpc("complete_graphic_design_job", { target_job_id: job.id, result: { asset_count: remoteAssets.length }, actor_user_id: user.id });
    if (error) throw error;
    revalidatePath(`/graphic-designer/${projectId}`);
    projectMessage(projectId, "notice", "Generation completed and the graphics were saved to Anga.");
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Graphic design generation refresh failed", { projectId, error: error instanceof Error ? error.message : "unknown" });
    projectMessage(projectId, "error", "Generation status could not be refreshed safely");
  }
}
