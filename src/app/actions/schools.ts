"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z, ZodError } from "zod";
import { parseSchoolForm } from "@/lib/domain/school";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schoolIdSchema = z.uuid();
const logoTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

function schoolPayload(input: ReturnType<typeof parseSchoolForm>) {
  return {
    name: input.name, slug: input.slug, description: input.description, logo_url: input.logoUrl || null,
    brand_profile: { primaryColour: input.primaryColour, secondaryColour: input.secondaryColour, typography: input.typography, communicationTone: input.communicationTone, targetParentDemographic: input.targetParentDemographic, contentPreferences: input.contentPreferences },
    contact_information: { location: input.location, email: input.contactEmail, phone: input.contactPhone, website: input.websiteUrl },
    education_profile: { curriculum: input.curriculum, philosophy: input.philosophy, ageGroups: input.ageGroups, facilities: input.facilities, extracurriculars: input.extracurriculars, uniqueSellingPoints: input.uniqueSellingPoints, admissionsInformation: input.admissionsInformation },
  };
}

function parseLogo(formData: FormData, errorPath: string) {
  const value = formData.get("logoFile");
  if (!(value instanceof File) || value.size === 0) return null;
  if (!logoTypes.has(value.type) || value.size > 5 * 1024 * 1024) redirect(`${errorPath}?error=Use+a+PNG%2C+JPEG+or+WebP+logo+under+5+MB`);
  return value;
}

function friendlySchoolError(code?: string) {
  if (code === "23505") return "That school slug is already in use";
  if (code === "42501") return "Your account is not authorised to manage this school";
  if (code === "22023") return "Some School DNA fields are invalid";
  return "The school could not be saved";
}

async function uploadLogo(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, schoolId: string, userId: string, logo: File) {
  const extension = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[logo.type];
  const storagePath = `${schoolId}/brand/logo-${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from("school-assets").upload(storagePath, await logo.arrayBuffer(), { contentType: logo.type, upsert: false });
  if (uploadError) throw new Error(`Logo upload failed: ${uploadError.message}`);
  const { error: assetError } = await supabase.from("school_assets").insert({ school_id: schoolId, storage_path: storagePath, media_type: logo.type, purpose: "logo", uploaded_by: userId, metadata: { originalName: logo.name, bytes: logo.size } });
  if (assetError) {
    await supabase.storage.from("school-assets").remove([storagePath]);
    throw new Error(`Logo record failed: ${assetError.message}`);
  }
  const { error: schoolError } = await supabase.from("schools").update({ logo_url: storagePath }).eq("id", schoolId);
  if (schoolError) {
    await Promise.all([supabase.storage.from("school-assets").remove([storagePath]), supabase.from("school_assets").delete().eq("storage_path", storagePath)]);
    throw new Error(`Logo link failed: ${schoolError.message}`);
  }
  return storagePath;
}

function isNextRedirectError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "digest" in error);
}

export async function createSchool(formData: FormData) {
  const logo = parseLogo(formData, "/schools/new");
  let input: ReturnType<typeof parseSchoolForm>;
  try { input = parseSchoolForm(formData); } catch (error) {
    const message = error instanceof ZodError ? error.issues[0]?.message : "Invalid school information";
    redirect(`/schools/new?error=${encodeURIComponent(message ?? "Invalid school information")}`);
  }
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");
    const { data, error } = await supabase.rpc("create_school_with_owner", { school_input: schoolPayload(input) });
    if (error || !data) redirect(`/schools/new?error=${encodeURIComponent(friendlySchoolError(error?.code))}`);
    if (logo) {
      try { await uploadLogo(supabase, data, user.id, logo); }
      catch (uploadError) {
        console.error("School logo upload failed", uploadError);
        revalidatePath("/schools");
        redirect(`/schools/${data}?error=${encodeURIComponent("School created, but the logo could not be saved. Apply the latest database migration and replace it from Edit School DNA.")}`);
      }
    }
    revalidatePath("/"); revalidatePath("/schools"); redirect(`/schools/${data}`);
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    console.error("School creation failed", { error: error instanceof Error ? error.message : "unknown" });
    redirect(`/schools/new?error=${encodeURIComponent("The school could not be saved safely")}`);
  }
}

export async function updateSchool(schoolId: string, formData: FormData) {
  if (!schoolIdSchema.safeParse(schoolId).success) redirect("/schools?error=Invalid+school");
  const logo = parseLogo(formData, `/schools/${schoolId}/edit`);
  let input: ReturnType<typeof parseSchoolForm>;
  try { input = parseSchoolForm(formData); } catch (error) {
    const message = error instanceof ZodError ? error.issues[0]?.message : "Invalid school information";
    redirect(`/schools/${schoolId}/edit?error=${encodeURIComponent(message ?? "Invalid school information")}`);
  }
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");
    const { data: current } = await supabase.from("schools").select("logo_url").eq("id", schoolId).single();
    const { error } = await supabase.rpc("update_school_dna", { target_school_id: schoolId, school_input: schoolPayload(input) });
    if (error) redirect(`/schools/${schoolId}/edit?error=${encodeURIComponent(friendlySchoolError(error.code))}`);
    if (logo) {
      try {
        const nextPath = await uploadLogo(supabase, schoolId, user.id, logo);
        if (current?.logo_url && current.logo_url !== nextPath) {
          const { error: removeError } = await supabase.storage.from("school-assets").remove([current.logo_url]);
          if (!removeError) await supabase.from("school_assets").delete().eq("school_id", schoolId).eq("storage_path", current.logo_url);
        }
      } catch (uploadError) {
        console.error("School logo replacement failed", uploadError);
        redirect(`/schools/${schoolId}/edit?error=${encodeURIComponent("School DNA was saved, but the replacement logo failed. Apply the latest database migration and try again.")}`);
      }
    }
    revalidatePath("/schools"); revalidatePath(`/schools/${schoolId}`); redirect(`/schools/${schoolId}`);
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    console.error("School update failed", { schoolId, error: error instanceof Error ? error.message : "unknown" });
    redirect(`/schools/${schoolId}/edit?error=${encodeURIComponent("The school changes could not be saved safely")}`);
  }
}

export async function deleteSchool(schoolId: string) {
  if (!schoolIdSchema.safeParse(schoolId).success) redirect("/schools?error=Invalid+school");
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");
    const { data: assets, error: listError } = await supabase.from("school_assets").select("storage_path").eq("school_id", schoolId);
    if (listError) redirect(`/schools/${schoolId}?error=${encodeURIComponent("Could not inspect the school assets, so nothing was deleted.")}`);
    const paths = (assets ?? []).map((asset) => asset.storage_path);
    if (paths.length) {
      const { error: storageError } = await supabase.storage.from("school-assets").remove(paths);
      if (storageError) redirect(`/schools/${schoolId}?error=${encodeURIComponent("Could not remove the stored school assets, so the school was not deleted.")}`);
    }
    const { error } = await supabase.rpc("delete_school", { target_school_id: schoolId });
    if (error) redirect(`/schools/${schoolId}?error=${encodeURIComponent(friendlySchoolError(error.code))}`);
    revalidatePath("/"); revalidatePath("/schools"); redirect("/schools");
  } catch (error) {
    if (isNextRedirectError(error)) throw error;
    console.error("School deletion failed", { schoolId, error: error instanceof Error ? error.message : "unknown" });
    redirect(`/schools/${schoolId}?error=${encodeURIComponent("The school could not be deleted safely")}`);
  }
}
