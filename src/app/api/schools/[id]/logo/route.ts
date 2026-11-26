import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const mimeByExtension: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const allowedMimeTypes = new Set(Object.values(mimeByExtension));

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Authentication required", { status: 401 });

  const { id: rawId } = await context.params;
  const parsedId = z.uuid().safeParse(rawId);
  if (!parsedId.success) return new Response("School logo not found", { status: 404 });

  // RLS limits visibility to members of the school.
  const { data: school } = await supabase
    .from("schools")
    .select("id,logo_url")
    .eq("id", parsedId.data)
    .maybeSingle();

  const logoPath = school?.logo_url;
  if (!logoPath || /^https?:\/\//i.test(logoPath) || /(^|\/)\.\.?(\/|$)/.test(logoPath)) {
    return new Response("School logo not found", { status: 404 });
  }

  const [{ data: blob, error }, { data: asset }] = await Promise.all([
    supabase.storage.from("school-assets").download(logoPath),
    supabase
      .from("school_assets")
      .select("media_type")
      .eq("school_id", parsedId.data)
      .eq("storage_path", logoPath)
      .maybeSingle(),
  ]);

  if (error || !blob) return new Response("School logo not found", { status: 404 });

  const ext = logoPath.split(".").pop()?.toLowerCase() ?? "";
  const mediaType = asset?.media_type && allowedMimeTypes.has(asset.media_type)
    ? asset.media_type
    : mimeByExtension[ext];

  if (!mediaType) return new Response("School logo format invalid", { status: 404 });

  const bytes = new Uint8Array(await blob.arrayBuffer());
  return new Response(Uint8Array.from(bytes).buffer, {
    headers: {
      "Content-Type": mediaType,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
