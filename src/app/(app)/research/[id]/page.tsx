import { notFound } from "next/navigation";
import { analyzeTrendReference, generateConcepts } from "@/app/actions/research";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ReferencePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ id }, query, supabase] = await Promise.all([params, searchParams, createSupabaseServerClient()]);
  const { data: reference } = await supabase.from("trend_references").select("*,schools(id,name)").eq("id", id).single();
  if (!reference) notFound();
  const { data: analyses } = await supabase.from("trend_analyses").select("*").eq("trend_reference_id", id).order("created_at", { ascending: false });
  const completed = analyses?.find((item) => item.status === "completed");
  const runAnalysis = analyzeTrendReference.bind(null, id);
  const runConcepts = completed ? generateConcepts.bind(null, completed.id) : null;
  const interpretation = completed?.ai_interpretation as Record<string, unknown> | undefined;
  const evidence = completed?.observed_evidence as Record<string, unknown> | undefined;
  return <><p className="eyebrow">{reference.platform} · {reference.category}</p><h1>{reference.title}</h1><p className="muted">{reference.description || "No source description recorded."}</p>{query.error && <p className="alert">{query.error}</p>}
    <section className="card"><h2>Source evidence</h2><dl className="detail-grid"><dt>School</dt><dd>{(reference.schools as {name:string}).name}</dd><dt>URL</dt><dd><a href={reference.source_url} target="_blank" rel="noreferrer">Open original source</a></dd><dt>Published</dt><dd>{reference.publication_date ?? "Unknown"}</dd><dt>Metrics</dt><dd>{Object.keys(reference.engagement_metrics ?? {}).length ? JSON.stringify(reference.engagement_metrics) : "Not available"}</dd></dl></section>
    {!completed && <section className="card" style={{marginTop:16}}><h2>Virality analysis</h2><p className="muted">The score is a creative opportunity heuristic, not a view prediction.</p><form action={runAnalysis}><button className="button" type="submit">Run AI analysis</button></form>{analyses?.[0]?.status === "failed" && <p className="alert">The previous run failed: {analyses[0].error_code}</p>}</section>}
    {completed && <><section className="analysis-layout" style={{marginTop:16}}><article className="card"><p className="eyebrow">Observed evidence</p><h2>What the source tells us</h2><pre className="report">{JSON.stringify(evidence, null, 2)}</pre></article><article className="card"><p className="eyebrow">AI interpretation</p><h2>Why it may work</h2><div className="score-large">{completed.opportunity_score}<small>/100</small></div><p>{String(interpretation?.hook ?? "")}</p><pre className="report">{JSON.stringify(interpretation, null, 2)}</pre></article></section>
      <section className="card" style={{marginTop:16}}><h2>Generate three original concepts</h2><p className="muted">The provider is instructed to learn mechanics without copying protected expression.</p><form className="form" action={runConcepts!}><input type="hidden" name="schoolId" value={reference.school_id}/><div className="form-grid"><label>Target audience<input name="targetAudience" required defaultValue="Parents and learners" /></label><label>Category<input name="category" required defaultValue={reference.category}/></label><label>Educational objective<input name="educationalObjective" required /></label><label>Platform<select name="platform" defaultValue="instagram"><option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="tiktok">TikTok</option><option value="youtube">YouTube</option><option value="linkedin">LinkedIn</option></select></label><label>Format<select name="contentFormat" defaultValue="short_video"><option value="short_video">Short video</option><option value="infographic">Infographic</option><option value="story">Story</option><option value="promotion">Promotion</option></select></label></div><button className="button" type="submit">Generate 3 concepts</button></form></section></>}
  </>;
}
