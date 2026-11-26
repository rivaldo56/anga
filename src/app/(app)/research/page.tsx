import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ResearchPage() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("trend_references").select("id,title,platform,category,publication_date,created_at,schools(name),trend_analyses(status,opportunity_score,created_at)").order("created_at", { ascending: false }).order("created_at", { referencedTable: "trend_analyses", ascending: false }).limit(1, { referencedTable: "trend_analyses" });
  return <><header className="header"><div><p className="eyebrow">Content intelligence</p><h1>Trend Radar</h1><p className="muted">Verified source metadata, explicit AI interpretation, and reusable creative mechanics.</p></div><Link className="button" href="/research/new">Add reference</Link></header>
    {error ? <p className="alert">Research could not be loaded. Apply the Phase 2 migration if it is not installed.</p> : data?.length ? <div className="school-list">{data.map((item) => { const analyses = item.trend_analyses as Array<{status:string;opportunity_score:number|null}>; const latest = analyses?.[0]; return <Link key={item.id} className="card school-row" href={`/research/${item.id}`}><div><strong>{item.title}</strong><div className="muted">{item.platform} · {item.category} · {(item.schools as unknown as {name:string})?.name}</div></div><div><span className="status-pill">{latest?.status ?? "Not analysed"}</span>{latest?.opportunity_score != null && <strong className="score">{latest.opportunity_score}</strong>}</div></Link>; })}</div> : <section className="card"><h2>No references yet</h2><p className="muted">Save a public educational content URL with manually verified metadata.</p><Link className="button" href="/research/new">Add first reference</Link></section>}
  </>;
}
