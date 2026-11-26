import { z } from "zod";
import { graphicAssetResponse } from "@/lib/graphic-designer/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const extensions: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export async function GET(request: Request, context: { params: Promise<{ assetId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Authentication required", { status: 401 });
  const { assetId: rawAssetId } = await context.params;
  const parsedId = z.uuid().safeParse(rawAssetId);
  if (!parsedId.success) return new Response("Design asset not found", { status: 404 });

  // RLS makes this query return no row unless the user belongs to the asset's school.
  const { data: asset } = await supabase.from("graphic_design_assets")
    .select("id,storage_path,media_type,byte_size")
    .eq("id", parsedId.data).maybeSingle();
  if (!asset || !extensions[asset.media_type]) return new Response("Design asset not found", { status: 404 });

  const { data: blob, error } = await supabase.storage.from("school-assets").download(asset.storage_path);
  if (error || !blob) return new Response("Design asset not found", { status: 404 });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.byteLength !== Number(asset.byte_size)) return new Response("Stored design asset is invalid", { status: 409 });
  return graphicAssetResponse(request, bytes, asset.media_type, `anga-design-${asset.id}.${extensions[asset.media_type]}`);
}
