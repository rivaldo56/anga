import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  const [{ count }, { data: activity }] = await Promise.all([
    supabase.from("schools").select("id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("audit_events").select("id, action, created_at, metadata").order("created_at", { ascending: false }).limit(5),
  ]);
  return <><header className="header"><div><p className="eyebrow">Agency overview</p><h1>Your school stories, in motion.</h1><p className="muted">A truthful view of current operations. Empty modules stay empty until real work exists.</p></div><Link className="button" href="/schools/new">Add school</Link></header>
    <section className="grid" aria-label="Key metrics"><article className="card"><span className="muted">Active schools</span><div className="metric">{count ?? 0}</div></article><article className="card"><span className="muted">Awaiting approval</span><div className="metric">0</div><small className="muted">Available in Phase 4</small></article><article className="card"><span className="muted">Scheduled content</span><div className="metric">0</div><small className="muted">Available in Phase 4</small></article></section>
    <section className="card" style={{ marginTop: 18 }}><h2>Recent activity</h2>{activity?.length ? <ul>{activity.map(item => <li key={item.id}>{item.action} · {new Date(item.created_at).toLocaleDateString("en-KE")}</li>)}</ul> : <p className="muted">No activity yet. Create your first school to begin.</p>}</section></>;
}
