import { z } from "zod";
import { canUpdateSchool, type SchoolRole } from "@/lib/authz/schools";
import { detectImageMediaType, imageDimensions, type SupportedGraphicImageType } from "@/lib/graphic-designer/image";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const referencePhotoExtensions: Record<SupportedGraphicImageType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export class PhotoUploadError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "PhotoUploadError";
  }
}

export async function persistGraphicReferenceBytes(input: {
  projectId: string;
  schoolId: string;
  userId: string;
  bytes: Uint8Array;
  mediaType: SupportedGraphicImageType;
  label: string;
  originalName?: string;
  width: number;
  height: number;
  extraMetadata?: Record<string, unknown>;
  supabaseClient?: Awaited<ReturnType<typeof createSupabaseServerClient>>;
}): Promise<{ id: string; src: string; alt: string }> {
  const extension = referencePhotoExtensions[input.mediaType];
  const safeName =
    (input.originalName ?? `${input.label}.${extension}`)
      .replace(/[^a-z0-9._-]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || `campus-photo.${extension}`;
  const cleanLabel = input.label.trim().slice(0, 80) || "School photo";
  const storagePath = `${input.schoolId}/designs/references/${input.projectId}/${crypto.randomUUID()}.${extension}`;

  const storageClient = isSupabaseAdminConfigured()
    ? createSupabaseAdminClient()
    : (input.supabaseClient ?? (await createSupabaseServerClient()));

  const { error: uploadError } = await storageClient.storage
    .from("school-assets")
    .upload(storagePath, input.bytes, { contentType: input.mediaType, upsert: false });
  if (uploadError) {
    console.error("Graphic reference photo upload failed", {
      projectId: input.projectId,
      message: uploadError.message,
    });
    throw new PhotoUploadError("The photo could not be uploaded to storage", 500);
  }

  const { data: schoolAsset, error: assetError } = await storageClient
    .from("school_assets")
    .insert({
      school_id: input.schoolId,
      storage_path: storagePath,
      media_type: input.mediaType,
      purpose: "graphic_design_reference",
      uploaded_by: input.userId,
      metadata: {
        projectId: input.projectId,
        originalName: safeName,
        label: cleanLabel,
        bytes: input.bytes.byteLength,
        width: input.width,
        height: input.height,
        ...(input.extraMetadata ?? {}),
      },
    })
    .select("id")
    .single();

  if (assetError || !schoolAsset) {
    await storageClient.storage.from("school-assets").remove([storagePath]);
    console.error("Graphic reference photo record failed", {
      projectId: input.projectId,
      code: assetError?.code,
      message: assetError?.message,
    });
    throw new PhotoUploadError("The photo record could not be saved", 500);
  }

  return {
    id: schoolAsset.id,
    src: `/api/graphic-designer/photos/${schoolAsset.id}`,
    alt: cleanLabel,
  };
}

export async function storeGraphicReferencePhoto(
  projectIdInput: string,
  formData: FormData,
): Promise<{ id: string; src: string; alt: string }> {
  const parsedProjectId = z.uuid().safeParse(projectIdInput);
  if (!parsedProjectId.success) {
    throw new PhotoUploadError("Invalid design project", 400);
  }
  const projectId = parsedProjectId.data;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new PhotoUploadError("Sign in to upload photos", 401);
  }

  const { data: project } = await supabase
    .from("graphic_design_projects")
    .select("id,school_id")
    .eq("id", projectId)
    .maybeSingle();
  if (!project) {
    throw new PhotoUploadError("Design project not found", 404);
  }

  const { data: membership } = await supabase
    .from("school_members")
    .select("role")
    .eq("school_id", project.school_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!canUpdateSchool((membership?.role ?? null) as SchoolRole | null)) {
    throw new PhotoUploadError("Only a school manager can upload photos", 403);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw new PhotoUploadError("Select a photo file to upload", 400);
  }
  if (file.size < 1) {
    throw new PhotoUploadError("The selected file is empty", 400);
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new PhotoUploadError("Upload a PNG, JPEG, or WebP photo under 5 MB", 400);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mediaType = detectImageMediaType(bytes);
  if (!mediaType) {
    throw new PhotoUploadError("Use a valid PNG, JPEG, or WebP image file", 400);
  }

  let dimensions: { width: number; height: number };
  try {
    dimensions = imageDimensions(bytes, mediaType);
  } catch {
    throw new PhotoUploadError("The image header could not be read. Try another PNG, JPEG, or WebP file.", 400);
  }

  const extension = referencePhotoExtensions[mediaType];
  const safeName =
    file.name
      .replace(/[^a-z0-9._-]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || `campus-photo.${extension}`;
  const label = safeName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || "School photo";

  return persistGraphicReferenceBytes({
    projectId,
    schoolId: project.school_id,
    userId: user.id,
    bytes,
    mediaType,
    label,
    originalName: safeName,
    width: dimensions.width,
    height: dimensions.height,
    supabaseClient: supabase,
  });
}
