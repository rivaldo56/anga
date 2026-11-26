import { TrendReferenceForm } from "@/components/TrendReferenceForm";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function NewReferencePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [{ error }, supabase] = await Promise.all([searchParams, createSupabaseServerClient()]);
  const { data: schools } = await supabase.from("schools").select("id,name").eq("status", "active").order("name");
  return <><p className="eyebrow">Manual research</p><h1>Save a content reference</h1><p className="muted">No scraping: provide only metadata visible to you or returned by an approved API.</p><TrendReferenceForm schools={schools ?? []} error={error} /></>;
}
