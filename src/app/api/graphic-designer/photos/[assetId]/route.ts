import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const allowedMimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function GET(_request: Request, context: { params: Promise<{ assetId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Authentication required", { status: 401 });

  const { assetId: rawAssetId } = await context.params;
  const parsedId = z.uuid().safeParse(rawAssetId);
  if (!parsedId.success) return new Response("Photo not found", { status: 404 });

  // RLS limits visibility to members of the asset's school.
  const { data: asset } = await supabase
    .from("school_assets")
    .select("id,storage_path,media_type")
    .eq("id", parsedId.data)
    .eq("purpose", "graphic_design_reference")
    .maybeSingle();

  if (!asset || !allowedMimeTypes.has(asset.media_type)) {
    return new Response("Photo not found", { status: 404 });
  }

  let { data: blob, error } = await supabase.storage.from("school-assets").download(asset.storage_path);
  if ((error || !blob) && isSupabaseAdminConfigured()) {
    const adminDownload = await createSupabaseAdminClient().storage.from("school-assets").download(asset.storage_path);
    blob = adminDownload.data;
    error = adminDownload.error;
  }
  if (error || !blob) return new Response("Photo not found", { status: 404 });

  const bytes = new Uint8Array(await blob.arrayBuffer());
  return new Response(Uint8Array.from(bytes).buffer, {
    headers: {
      "Content-Type": asset.media_type,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
