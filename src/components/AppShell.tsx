import Link from "next/link";
import { signOut } from "@/app/actions/auth";

const links = [["/", "Overview"], ["/schools", "Schools"], ["/calendar", "Calendar"], ["/research", "Trend Radar"], ["/studio", "Creative Studio"], ["/graphic-designer", "Graphic Designer"], ["/reel-director", "Reel Director"], ["/analytics", "Analytics"]] as const;
export function AppShell({ children }: { children: React.ReactNode }) {
  return <div className="shell"><aside className="sidebar"><div className="brand">ANGA<span style={{ color: "#62c69d" }}>°</span></div>
    <nav className="nav" aria-label="Main navigation">{links.map(([href,label]) => <Link key={href} href={href}>{label}</Link>)}</nav>
    <form action={signOut} style={{ marginTop: 30 }}><button className="button secondary" type="submit">Sign out</button></form>
  </aside><main className="main">{children}</main></div>;
}
