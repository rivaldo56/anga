import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ManifestProjectStore } from "@/lib/reel-director/project-store";
import { getResumePoint, resetFromStage } from "@/lib/reel-director/state-machine";

export const runtime = "nodejs";

export async function POST(_request: Request, context: RouteContext<"/api/reel-director/[id]/regenerate">) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ success: false, error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  const projects = new ManifestProjectStore();
  try {
    const project = await projects.withLock(user.id, id, async () => {
      const current = await projects.get(user.id, id);
      if (!current) throw new Error("Project not found");
      const isFinalRebuild = current.status === "completed" && Boolean(current.outputPath);
      const isStoryboardRevision = current.status === "awaiting_approval" && current.productionStages.user_approval.status === "awaiting_approval";
      const isFailedRebuild = current.status === "failed";
      if (!isFinalRebuild && !isStoryboardRevision && !isFailedRebuild) throw new Error("This Reel is not at a revision checkpoint");
      const reset = resetFromStage(current, isFinalRebuild || isFailedRebuild ? "research" : "creative_brief");
      await projects.save(reset);
      return reset;
    });
    const nextStage = getResumePoint(project);
    return Response.json({ success: true, data: { status: project.status, nextStage, nextStageStatus: nextStage ? project.productionStages[nextStage].status : null } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error("Reel regeneration failed", { projectId: id, error: message || "unknown" });
    return Response.json({ success: false, error: message.includes("not found") ? "Project not found" : message.includes("already processing") ? "This project is already processing" : "The Reel could not be revised from this checkpoint" }, { status: message.includes("not found") ? 404 : 409 });
  }
}
