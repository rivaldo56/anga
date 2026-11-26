import { z } from "zod";
import { resolveByteRange } from "@/lib/media-range";
import type { SchoolRole } from "@/lib/authz/schools";

const uuid = z.uuid();

export const revisionInputSchema = z.object({
  sourceAssetId: uuid,
  instructions: z.string().trim().min(3).max(2_000).optional(),
}).strict();

export type RevisionKind = "refine" | "regenerate";

export function canManageGraphicDesign(role: SchoolRole | null): boolean {
  return role === "operator" || role === "school_admin";
}

export function revisionPayload(input: {
  sourceAssetId: string;
  sourceVersion?: unknown;
  instructions: string;
}) {
  const sourceVersion = Number.isSafeInteger(input.sourceVersion) && Number(input.sourceVersion) > 0
    ? Number(input.sourceVersion)
    : 1;
  return {
    parent_asset_id: uuid.parse(input.sourceAssetId),
    version: sourceVersion + 1,
    instructions: input.instructions,
  };
}

export function graphicAssetResponse(request: Request, bytes: Uint8Array, mediaType: string, fileName: string): Response {
  const safeName = fileName.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "anga-design";
  const headers = {
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "Content-Disposition": `attachment; filename="${safeName}"`,
    "Content-Type": mediaType,
  };
  const rangeHeader = request.headers.get("range");
  if (!rangeHeader) return new Response(Uint8Array.from(bytes).buffer, { headers: { ...headers, "Content-Length": String(bytes.byteLength) } });
  const range = resolveByteRange(rangeHeader, bytes.byteLength);
  if (!range) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${bytes.byteLength}` } });
  return new Response(Uint8Array.from(bytes.slice(range.start, range.end + 1)).buffer, {
    status: 206,
    headers: {
      ...headers,
      "Content-Length": String(range.length),
      "Content-Range": `bytes ${range.start}-${range.end}/${bytes.byteLength}`,
    },
  });
}
