import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteSchoolButton } from "@/components/DeleteSchoolButton";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function SchoolPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("schools").select("*").eq("id", id).single();
  if (!data) notFound();
  const brand = data.brand_profile as Record<string, string>;
  const contact = data.contact_information as Record<string, string>;
  const education = data.education_profile as Record<string, string>;
  const logoUrl = data.logo_url ? (await supabase.storage.from("school-assets").createSignedUrl(data.logo_url, 3600)).data?.signedUrl : null;
  return <>
    {error && <p className="alert" role="alert">{error}</p>}
    {logoUrl && <span className="school-logo" role="img" aria-label={`${data.name} logo`} style={{ backgroundImage: `url(${logoUrl})` }} />}
    <p className="eyebrow">School Brand DNA</p><h1 style={{ fontFamily: brand.typography }}>{data.name}</h1>
    <p className="muted">{data.description || "No description added yet."}</p>
    <div className="actions"><Link className="button" href={`/schools/${id}/edit`}>Edit School DNA</Link><DeleteSchoolButton schoolId={id} schoolName={data.name} /></div>
    <div className="grid">
      <section className="card"><h2>Identity</h2><p>{brand.communicationTone || "Tone not added"}</p><div className="swatches"><span className="swatch" style={{ background: brand.primaryColour }} /><span className="swatch" style={{ background: brand.secondaryColour }} /></div></section>
      <section className="card"><h2>Audience</h2><p>{brand.targetParentDemographic || "Audience not added"}</p><p>{brand.contentPreferences}</p></section>
      <section className="card"><h2>Education</h2><p>{education.philosophy || "Philosophy not added"}</p><p>{education.curriculum}</p></section>
      <section className="card"><h2>Contact</h2><p>{contact.location || "Location not added"}</p><p>{contact.email}</p></section>
    </div>
  </>;
}
