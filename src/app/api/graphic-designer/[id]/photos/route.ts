import { NextResponse } from "next/server";
import { PhotoUploadError, storeGraphicReferencePhoto } from "@/lib/graphic-designer/photo-upload";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload payload" }, { status: 400 });
  }

  try {
    const uploaded = await storeGraphicReferencePhoto(id, formData);
    return NextResponse.json(uploaded, { status: 201 });
  } catch (error) {
    if (error instanceof PhotoUploadError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Unexpected photo upload failure", {
      projectId: id,
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ error: "The photo could not be uploaded" }, { status: 500 });
  }
}
