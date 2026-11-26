import { readFile } from "node:fs/promises";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ArtifactStore } from "@/lib/reel-director/artifact-store";
import { ManifestProjectStore } from "@/lib/reel-director/project-store";
import { resolveByteRange } from "@/lib/media-range";

export const runtime = "nodejs";

export async function GET(request: Request, context: RouteContext<"/api/reel-director/[id]/preview">) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Authentication required", { status: 401 });
  const { id } = await context.params;
  const project = await new ManifestProjectStore().get(user.id, id);
  if (!project) return new Response("Project not found", { status: 404 });
  const kind = new URL(request.url).searchParams.get("asset");
  const voicePath = project.productionStages.voiceover.artifactPaths.find((item) => item.endsWith(".wav"));
  const artifactPath = kind === "voiceover" ? voicePath : kind === "final" ? project.outputPath : null;
  if (!artifactPath) return new Response("Preview not found", { status: 404 });
  const file = await readFile(new ArtifactStore().resolve(user.id, id, artifactPath));
  const contentType = kind === "voiceover" ? "audio/wav" : "video/mp4";
  const commonHeaders = { "Content-Type": contentType, "Content-Disposition": "inline", "Cache-Control": "private, no-store", "Accept-Ranges": "bytes" };
  const rangeHeader = request.headers.get("range");
  if (!rangeHeader) return new Response(file, { headers: { ...commonHeaders, "Content-Length": String(file.byteLength) } });
  const range = resolveByteRange(rangeHeader, file.byteLength);
  if (!range) return new Response(null, { status: 416, headers: { ...commonHeaders, "Content-Range": `bytes */${file.byteLength}` } });
  return new Response(file.subarray(range.start, range.end + 1), {
    status: 206,
    headers: { ...commonHeaders, "Content-Length": String(range.length), "Content-Range": `bytes ${range.start}-${range.end}/${file.byteLength}` },
  });
}
