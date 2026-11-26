import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminAccess } from "@/lib/authz/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type AuditEventRow = {
  id: number | string;
  school_id: string | null;
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  schools?: { name?: string } | null;
  profiles?: { email?: string; full_name?: string } | null;
};

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; schoolId?: string }>;
}) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const access = await getAdminAccess(supabase, user.id);
  if (!access.isAdmin) {
    return (
      <section className="card">
        <p className="eyebrow">Restricted area</p>
        <h1>Administrator access required</h1>
        <p className="muted">Audit logs are available on the admin page to authorised administrators only.</p>
        <div className="actions">
          <Link className="button secondary" href="/">Return to overview</Link>
        </div>
      </section>
    );
  }

  const filters = await searchParams;
  const actionFilter = filters.action?.trim() ?? "";
  const schoolFilter = filters.schoolId?.trim() ?? "";

  const reader = access.isGlobalOperator && isSupabaseAdminConfigured() ? createSupabaseAdminClient() : supabase;

  let schoolsQuery = reader.from("schools").select("id,name").order("name");
  if (!access.isGlobalOperator) {
    schoolsQuery = schoolsQuery.in("id", access.adminSchoolIds);
  }

  let eventsQuery = reader
    .from("audit_events")
    .select("id,school_id,actor_id,action,entity_type,entity_id,metadata,created_at,schools(name),profiles(email,full_name)")
    .order("created_at", { ascending: false })
    .limit(100);

  if (!access.isGlobalOperator) {
    eventsQuery = eventsQuery.in("school_id", access.adminSchoolIds);
  }
  if (actionFilter) {
    eventsQuery = eventsQuery.eq("action", actionFilter);
  }
  if (schoolFilter) {
    eventsQuery = eventsQuery.eq("school_id", schoolFilter);
  }

  const [{ data: schools }, { data: rawEvents, error }] = await Promise.all([schoolsQuery, eventsQuery]);
  const events = (rawEvents ?? []) as AuditEventRow[];
  const distinctActions = Array.from(new Set(events.map((event) => event.action))).sort();

  return (
    <>
      <header className="header">
        <div>
          <p className="eyebrow">Administration · Audit trail</p>
          <h1>Audit logs</h1>
          <p className="muted">
            {access.isGlobalOperator
              ? "Showing up to 100 most recent user activity and system change events across the workspace."
              : "Showing up to 100 most recent audit events for schools you administer."}
          </p>
        </div>
        <Link className="button secondary" href="/admin">Back to Admin</Link>
      </header>

      <section className="card" style={{ marginBottom: 18 }}>
        <form className="form-grid" method="get" action="/admin/audit-logs">
          <label>
            Filter by school
            <select name="schoolId" defaultValue={schoolFilter}>
              <option value="">All schools</option>
              {(schools ?? []).map((school) => (
                <option key={school.id} value={school.id}>{school.name}</option>
              ))}
            </select>
          </label>
          <label>
            Filter by action
            <input name="action" list="audit-action-options" placeholder="e.g. school.created" defaultValue={actionFilter} />
            <datalist id="audit-action-options">
              {distinctActions.map((action) => <option key={action} value={action} />)}
            </datalist>
          </label>
          <div className="action-row" style={{ gridColumn: "1 / -1" }}>
            <button className="button" type="submit">Apply filters</button>
            {(actionFilter || schoolFilter) ? <Link className="button secondary" href="/admin/audit-logs">Clear</Link> : null}
          </div>
        </form>
      </section>

      {error ? (
        <p className="alert" role="alert">Audit logs could not be loaded. Check your database permissions and try again.</p>
      ) : events.length ? (
        <section className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="audit-table-wrap">
            <table className="audit-table">
              <thead>
                <tr>
                  <th>Time (EAT)</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>School</th>
                  <th>Entity</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => {
                  const actorName = event.profiles?.full_name?.trim() || event.profiles?.email || event.actor_id;
                  const actorEmail = event.profiles?.email;
                  const hasMetadata = event.metadata && Object.keys(event.metadata).length > 0;
                  return (
                    <tr key={String(event.id)}>
                      <td className="audit-nowrap">
                        {new Date(event.created_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}
                      </td>
                      <td>
                        <span className="status-pill" style={{ textTransform: "none" }}>{event.action}</span>
                      </td>
                      <td>
                        <div><strong>{actorName}</strong></div>
                        {actorEmail && actorEmail !== actorName ? <div className="muted" style={{ fontSize: ".8rem" }}>{actorEmail}</div> : null}
                      </td>
                      <td>{event.schools?.name ?? (event.school_id ? event.school_id : "System")}</td>
                      <td>
                        <div>{event.entity_type.replaceAll("_", " ")}</div>
                        <div className="muted" style={{ fontSize: ".78rem", fontFamily: "ui-monospace, monospace" }}>{event.entity_id}</div>
                      </td>
                      <td>
                        {hasMetadata ? (
                          <details className="stage-review">
                            <summary>Metadata</summary>
                            <pre className="report" style={{ marginTop: 8 }}>{JSON.stringify(event.metadata, null, 2)}</pre>
                          </details>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="card">
          <h2>No audit events found</h2>
          <p className="muted">No records match the current filters.</p>
        </section>
      )}
    </>
  );
}
