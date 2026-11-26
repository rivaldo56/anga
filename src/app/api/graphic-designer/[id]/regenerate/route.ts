import { requestGraphicAssetRevision } from "@/lib/graphic-designer/revision-route";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return requestGraphicAssetRevision(request, id, "regenerate");
}
