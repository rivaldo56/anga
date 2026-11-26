import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ManifestProjectStore } from "@/lib/reel-director/project-store";
import { approveStage, getResumePoint } from "@/lib/reel-director/state-machine";

export const runtime = "nodejs";

export async function POST(_request: Request, context: RouteContext<"/api/reel-director/[id]/approve">) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ success: false, error: "Authentication required" }, { status: 401 });
  const { id } = await context.params;
  const projects = new ManifestProjectStore();
  try {
    const project = await projects.withLock(user.id, id, async () => {
      const current = await projects.get(user.id, id);
      if (!current) throw new Error("Project not found");
      const approved = approveStage(current, "user_approval");
      await projects.save(approved);
      return approved;
    });
    const nextStage = getResumePoint(project);
    return Response.json({ success: true, data: { status: project.status, nextStage, nextStageStatus: nextStage ? project.productionStages[nextStage].status : null } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error("Reel approval failed", { projectId: id, error: message || "unknown" });
    return Response.json({ success: false, error: message.includes("not found") ? "Project not found" : "Approval could not be recorded" }, { status: message.includes("not found") ? 404 : 409 });
  }
}
