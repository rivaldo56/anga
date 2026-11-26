import { notFound } from "next/navigation";
import { SchoolForm, type SchoolFormInitial } from "@/components/SchoolForm";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EditSchoolPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("schools").select("*").eq("id", id).single();
  if (!data) notFound();
  const brand = data.brand_profile as Record<string, string>;
  const contact = data.contact_information as Record<string, string>;
  const education = data.education_profile as Record<string, string>;
  const logoPreviewUrl = data.logo_url
    ? (/^https?:\/\//i.test(data.logo_url) ? data.logo_url : `/api/schools/${id}/logo`)
    : undefined;
  const initial: SchoolFormInitial = {
    name: data.name, slug: data.slug, description: data.description, primaryColour: brand.primaryColour, secondaryColour: brand.secondaryColour,
    typography: brand.typography, communicationTone: brand.communicationTone, targetParentDemographic: brand.targetParentDemographic,
    contentPreferences: brand.contentPreferences, location: contact.location, contactEmail: contact.email, contactPhone: contact.phone,
    websiteUrl: contact.website, curriculum: education.curriculum, philosophy: education.philosophy, ageGroups: education.ageGroups,
    facilities: education.facilities, extracurriculars: education.extracurriculars, uniqueSellingPoints: education.uniqueSellingPoints,
    admissionsInformation: education.admissionsInformation, logoPreviewUrl,
  };
  return <><p className="eyebrow">School Brand DNA</p><h1>Edit {data.name}</h1><p className="muted">Changes update the current school profile and create an audit event.</p><SchoolForm schoolId={id} initial={initial} error={error} /></>;
}
