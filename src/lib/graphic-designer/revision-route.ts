import "server-only";
import { createGraphicDesignProvider } from "./muapi";
import { canManageGraphicDesign, revisionInputSchema, revisionPayload, type RevisionKind } from "./http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SchoolRole } from "@/lib/authz/schools";

const completeProjectStates = ["review", "completed", "failed"];

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text || text.length > 10_000) throw new Error("invalid_input");
  try { return JSON.parse(text); } catch { throw new Error("invalid_input"); }
}

export async function requestGraphicAssetRevision(request: Request, projectId: string, kind: RevisionKind): Promise<Response> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ success: false, error: "Authentication required" }, { status: 401 });

  const parsed = revisionInputSchema.safeParse(await readBody(request).catch(() => null));
  if (!parsed.success) return Response.json({ success: false, error: "Invalid revision request" }, { status: 400 });

  const { data: project } = await supabase.from("graphic_design_projects")
    .select("id,school_id,status,provider_session_id")
    .eq("id", projectId).maybeSingle();
  if (!project) return Response.json({ success: false, error: "Design project not found" }, { status: 404 });

  const { data: membership } = await supabase.from("school_members").select("role")
    .eq("school_id", project.school_id).eq("user_id", user.id).maybeSingle();
  if (!canManageGraphicDesign((membership?.role as SchoolRole | undefined) ?? null)) {
    return Response.json({ success: false, error: "Manager access required" }, { status: 403 });
  }
  if (!completeProjectStates.includes(project.status)) {
    return Response.json({ success: false, error: "This design is not at a revision checkpoint" }, { status: 409 });
  }

  const { data: source } = await supabase.from("graphic_design_assets")
    .select("id,provider_asset_id,metadata")
    .eq("id", parsed.data.sourceAssetId).eq("project_id", projectId).maybeSingle();
  if (!source) return Response.json({ success: false, error: "Source design not found" }, { status: 404 });
  if (!project.provider_session_id || !source.provider_asset_id) {
    return Response.json({ success: false, error: "This design cannot be revised by the configured provider" }, { status: 409 });
  }

  const instructions = parsed.data.instructions
    ?? "Regenerate this design as a new variation while preserving its approved copy and School DNA.";
  const metadata = source.metadata && typeof source.metadata === "object" && !Array.isArray(source.metadata)
    ? source.metadata as Record<string, unknown>
    : {};
  const payload = revisionPayload({ sourceAssetId: source.id, sourceVersion: metadata.version, instructions });
  const { data: localJobId, error: queueError } = await supabase.rpc("request_graphic_design_job", {
    target_project_id: projectId,
    job_kind: kind,
    payload,
  });
  if (queueError || typeof localJobId !== "string") {
    return Response.json({ success: false, error: "The revision could not be queued" }, { status: 409 });
  }

  let locallyStarted = false;
  try {
    const provider = createGraphicDesignProvider();
    const remote = await provider.requestEdit(project.provider_session_id, {
      instructions,
      assetLabels: [source.provider_asset_id],
    });
    const admin = createSupabaseAdminClient();
    const { error: startError } = await admin.rpc("start_graphic_design_job", {
      target_job_id: localJobId,
      remote_job_id: remote.jobId,
      provider_name: provider.name,
      model_name: "provider_auto",
      actor_user_id: user.id,
    });
    if (startError) throw startError;
    locallyStarted = true;
    await provider.startApprovedJob(remote.jobId);
    return Response.json({ success: true, data: { jobId: localJobId, kind, parentAssetId: source.id, version: payload.version } }, { status: 202 });
  } catch (error) {
    console.error("Graphic design revision start failed", { projectId, jobId: localJobId, kind, error: error instanceof Error ? error.name : "unknown" });
    if (locallyStarted) {
      return Response.json({ success: true, data: { jobId: localJobId, kind, approvalStatus: "uncertain" } }, { status: 202 });
    }
    try {
      await createSupabaseAdminClient().rpc("fail_graphic_design_job", {
        target_job_id: localJobId,
        safe_error_code: "provider_revision_start_failed",
        actor_user_id: user.id,
      });
    } catch { /* The queued job remains visible for manual recovery. */ }
    return Response.json({ success: false, error: "The revision provider could not be started" }, { status: 502 });
  }
}
