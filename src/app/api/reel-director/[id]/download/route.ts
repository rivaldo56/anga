import { readFile } from "node:fs/promises";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ArtifactStore } from "@/lib/reel-director/artifact-store";
import { ManifestProjectStore } from "@/lib/reel-director/project-store";

export const runtime = "nodejs";

export async function GET(_request: Request, context: RouteContext<"/api/reel-director/[id]/download">) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Authentication required", { status: 401 });
  const { id } = await context.params;
  const project = await new ManifestProjectStore().get(user.id, id);
  if (!project?.outputPath || project.status !== "completed") return new Response("Final Reel not found", { status: 404 });
  const file = await readFile(new ArtifactStore().resolve(user.id, id, project.outputPath));
  const safeTitle = project.title.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "").slice(0, 80) || "anga-reel";
  return new Response(file, { headers: { "Content-Type": "video/mp4", "Content-Length": String(file.byteLength), "Content-Disposition": `attachment; filename="${safeTitle}.mp4"`, "Cache-Control": "private, no-store" } });
}
