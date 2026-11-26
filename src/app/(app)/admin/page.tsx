import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/authz/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AdminPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const access = await getAdminAccess(supabase, user.id);
  if (!access.isAdmin) {
    return (
      <section className="card">
        <p className="eyebrow">Restricted area</p>
        <h1>Administrator access required</h1>
        <p className="muted">Only agency operators and school administrators can open the admin workspace.</p>
        <div className="actions">
          <Link className="button secondary" href="/">Return to overview</Link>
        </div>
      </section>
    );
  }

  const reader = access.isGlobalOperator && isSupabaseAdminConfigured() ? createSupabaseAdminClient() : supabase;
  let countQuery = reader.from("audit_events").select("id", { count: "exact", head: true });
  if (!access.isGlobalOperator) {
    countQuery = countQuery.in("school_id", access.adminSchoolIds);
  }
  const { count } = await countQuery;

  return (
    <>
      <header className="header">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>Admin workspace</h1>
          <p className="muted">Restricted controls for agency operators and school administrators.</p>
        </div>
      </header>

      <section className="grid" aria-label="Admin tools">
        <article className="card">
          <span className="muted">Audit trail</span>
          <div className="metric">{count ?? 0}</div>
          <p className="muted" style={{ marginTop: 10 }}>
            Track recent user activity, school DNA updates, research runs, and graphic design changes.
          </p>
          <div className="actions" style={{ marginBottom: 0 }}>
            <Link className="button" href="/admin/audit-logs">Open Audit logs</Link>
          </div>
        </article>
      </section>
    </>
  );
}
