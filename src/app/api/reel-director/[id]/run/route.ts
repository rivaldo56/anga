import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ArtifactStore } from "@/lib/reel-director/artifact-store";
import { createLocalStageHandlers } from "@/lib/reel-director/local-stages";
import { OpenMediaWorker } from "@/lib/reel-director/workers/open-media";
import { OpenVisualQualityJudge } from "@/lib/reel-director/visual-quality";
import { ReelPipeline } from "@/lib/reel-director/pipeline";
import { ManifestProjectStore } from "@/lib/reel-director/project-store";
import { getResumePoint } from "@/lib/reel-director/state-machine";

export const runtime = "nodejs";

export async function POST(_request: Request, context: RouteContext<"/api/reel-director/[id]/run">) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ success: false, error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  try {
    const mediaWorker = process.env.OPEN_MEDIA_WORKER_URL ? new OpenMediaWorker({ baseUrl: process.env.OPEN_MEDIA_WORKER_URL, token: process.env.OPEN_MEDIA_WORKER_TOKEN }) : undefined;
    const visualJudge = process.env.OPEN_MEDIA_WORKER_URL ? new OpenVisualQualityJudge({ baseUrl: process.env.OPEN_MEDIA_WORKER_URL, token: process.env.OPEN_MEDIA_WORKER_TOKEN }) : undefined;
    const project = await new ReelPipeline(new ManifestProjectStore(), new ArtifactStore(), createLocalStageHandlers({ mediaWorker, visualJudge })).runNext(user.id, id);
    const nextStage = getResumePoint(project);
    return Response.json({ success: true, data: { status: project.status, nextStage, nextStageStatus: nextStage ? project.productionStages[nextStage].status : null } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const busy = message.includes("already running");
    const missing = message.includes("not found");
    console.error("Reel pipeline request failed", { projectId: id, error: message || "unknown" });
    return Response.json({ success: false, error: busy ? "This project is already processing" : missing ? "Project not found" : "The pipeline could not continue" }, { status: busy ? 409 : missing ? 404 : 500 });
  }
}
