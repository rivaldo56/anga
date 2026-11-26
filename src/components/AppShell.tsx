import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { getAdminAccess } from "@/lib/authz/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const baseLinks = [
  ["/", "Overview"],
  ["/schools", "Schools"],
  ["/calendar", "Calendar"],
  ["/research", "Trend Radar"],
  ["/studio", "Creative Studio"],
  ["/graphic-designer", "Graphic Designer"],
  ["/reel-director", "Reel Director"],
  ["/analytics", "Analytics"],
] as const;

export async function AppShell({ children }: { children: React.ReactNode }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const access = user ? await getAdminAccess(supabase, user.id) : { isAdmin: false };
  const links = access.isAdmin ? [...baseLinks, ["/admin", "Admin"] as const] : baseLinks;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">ANGA<span style={{ color: "#62c69d" }}>°</span></div>
        <nav className="nav" aria-label="Main navigation">
          {links.map(([href, label]) => (
            <Link key={href} href={href} prefetch={false}>{label}</Link>
          ))}
        </nav>
        <form action={signOut} style={{ marginTop: 30 }}>
          <button className="button secondary" type="submit">Sign out</button>
        </form>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
