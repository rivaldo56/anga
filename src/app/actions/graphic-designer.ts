"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createHash } from "node:crypto";
import { z } from "zod";
import { createSchoolDesignDNA } from "@/lib/graphic-designer/school-dna";
import { createGraphicDesignProvider } from "@/lib/graphic-designer/muapi";
import { extractDesignPlan } from "@/lib/graphic-designer/plan";
import { imageDimensions, validateGraphicAssetUrl } from "@/lib/graphic-designer/image";
import { createBuiltInDesignPlan } from "@/lib/graphic-designer/local-plan";
import { canvasDocumentSchema, type CanvasDocument } from "@/lib/graphic-designer/canvas";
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
    const { data: projectId, error } = await supabase.rpc("create_graphic_design_project", { project_input: {
      school_id: input.schoolId, title: input.title, deliverable: input.deliverable, brief: input.brief,
      copy_text: input.copyText, generation_mode: input.generationMode, school_dna_snapshot: createSchoolDesignDNA(school),
    } });
    if (error || typeof projectId !== "string") {
      console.error("Graphic design draft creation failed", { code: error?.code ?? "invalid_response" });
      fail(error?.code === "PGRST202" ? "Graphic Designer setup is pending the database migration" : "The design draft could not be saved");
    }
    redirect(`/graphic-designer/${projectId}`);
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
  const projectId = projectIdSchema.parse(formData.get("projectId"));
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
    if (!process.env.MU_API_KEY || !process.env.MU_API_BASE_URL) projectMessage(projectId, "error", "The optional AI provider is not configured. Choose the built-in free mode in a new project.");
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
    console.error("Graphic design planning failed", { projectId, error: error instanceof Error ? error.message : "unknown" });
    projectMessage(projectId, "error", "Planning could not start. Check the server configuration and try again.");
  }
}

export async function refreshGraphicDesignPlan(formData: FormData) {
  const projectId = projectIdSchema.parse(formData.get("projectId"));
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
  const projectId = projectIdSchema.parse(formData.get("projectId"));
  const { supabase, user, project } = await managerProjectContext(projectId);
  if (project.status !== "planned") projectMessage(projectId, "error", "This plan is not ready for approval");
  if (project.plan_provider === "builtin") {
    const { error } = await supabase.rpc("approve_builtin_graphic_design_project", { target_project_id: projectId });
    if (error) projectMessage(projectId, "error", "The built-in design could not be approved");
    revalidatePath(`/graphic-designer/${projectId}`);
    projectMessage(projectId, "notice", "The built-in design is ready to edit and export without provider charges.");
  }
  if (!project.provider_plan_job_id) projectMessage(projectId, "error", "This provider plan is missing its job reference");
  const { data: localJobId, error: jobError } = await supabase.rpc("approve_and_request_graphic_design_job", { target_project_id: projectId });
  if (jobError || typeof localJobId !== "string") projectMessage(projectId, "error", "The generation job could not be created");
  try {
    await startQueuedGraphicDesignJob(projectId, user.id, project.provider_plan_job_id, localJobId);
    projectMessage(projectId, "notice", "Generation started. Refresh to see provider progress.");
  } catch (error) {
    console.error("Graphic design generation start failed", { projectId, error: error instanceof Error ? error.name : "unknown" });
    projectMessage(projectId, "error", "The approval outcome is uncertain. Refresh generation status before trying another paid action.");
  }
}

export async function retryGraphicDesignJobStart(formData: FormData) {
  const projectId = projectIdSchema.parse(formData.get("projectId"));
  const { supabase, user, project } = await managerProjectContext(projectId);
  const { data: job } = await supabase.from("graphic_design_jobs").select("id").eq("project_id", projectId).eq("status", "queued").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!job || !project.provider_plan_job_id) projectMessage(projectId, "error", "No queued generation job was found");
  try {
    await startQueuedGraphicDesignJob(projectId, user.id, project.provider_plan_job_id, job.id);
    projectMessage(projectId, "notice", "Generation started.");
  } catch (error) {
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

const referencePhotoExtensions: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export async function uploadGraphicCanvasPhoto(
  projectIdInput: string,
  formData: FormData,
): Promise<{ id: string; src: string; alt: string }> {
  const projectId = projectIdSchema.parse(projectIdInput);
  const { supabase, user, project } = await managerProjectContext(projectId);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > 5 * 1024 * 1024) {
    throw new Error("Upload a PNG, JPEG, or WebP photo under 5 MB");
  }
  const extension = referencePhotoExtensions[file.type];
  if (!extension) {
    throw new Error("Use a PNG, JPEG, or WebP image file");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const dimensions = imageDimensions(bytes, file.type);
  const safeName = file.name.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 80) || `campus-photo.${extension}`;
  const label = safeName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || "School photo";
  const storagePath = `${project.school_id}/designs/references/${projectId}/${crypto.randomUUID()}.${extension}`;

  const { error: uploadError } = await supabase.storage
    .from("school-assets")
    .upload(storagePath, bytes, { contentType: file.type, upsert: false });
  if (uploadError) {
    throw new Error("The photo could not be uploaded");
  }

  const { data: schoolAsset, error: assetError } = await supabase
    .from("school_assets")
    .insert({
      school_id: project.school_id,
      storage_path: storagePath,
      media_type: file.type,
      purpose: "graphic_design_reference",
      uploaded_by: user.id,
      metadata: {
        projectId,
        originalName: safeName,
        label,
        bytes: bytes.byteLength,
        width: dimensions.width,
        height: dimensions.height,
      },
    })
    .select("id")
    .single();

  if (assetError || !schoolAsset) {
    await supabase.storage.from("school-assets").remove([storagePath]);
    throw new Error("The photo record could not be saved");
  }

  revalidatePath(`/graphic-designer/${projectId}`);
  return {
    id: schoolAsset.id,
    src: `/api/graphic-designer/photos/${schoolAsset.id}`,
    alt: label,
  };
}

export async function saveBuiltInGraphicExport(projectIdInput: string, formData: FormData) {
  const projectId = projectIdSchema.parse(projectIdInput);
  const { supabase, user, project } = await managerProjectContext(projectId);
  if (project.plan_provider !== "builtin" || !["review", "completed"].includes(project.status)) throw new Error("This project is not ready for a built-in export");
  const file = formData.get("file");
  if (!(file instanceof File) || file.type !== "image/png" || file.size < 1 || file.size > 5 * 1024 * 1024) throw new Error("The PNG export is invalid");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const dimensions = imageDimensions(bytes, file.type);
  const template = GRAPHIC_DESIGN_TEMPLATES.find((item) => item.id === project.deliverable);
  if (!template || dimensions.width !== template.width || dimensions.height !== template.height) throw new Error("The PNG dimensions do not match the selected template");
  const { data: job } = await supabase.from("graphic_design_jobs").select("id").eq("project_id", projectId).eq("provider", "builtin").eq("status", "completed").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!job) throw new Error("The built-in export job is missing");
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
  const projectId = projectIdSchema.parse(formData.get("projectId"));
  const assetId = z.uuid().parse(formData.get("assetId"));
  const { supabase } = await managerProjectContext(projectId);
  const { error } = await supabase.rpc("approve_graphic_design_asset", { target_project_id: projectId, target_asset_id: assetId });
  if (error) projectMessage(projectId, "error", "The selected graphic could not be approved");
  revalidatePath(`/graphic-designer/${projectId}`);
  projectMessage(projectId, "notice", "The graphic is approved and ready to download.");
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
  const projectId = projectIdSchema.parse(formData.get("projectId"));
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
