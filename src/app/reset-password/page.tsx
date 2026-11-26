import Link from "next/link";
import { redirect } from "next/navigation";
import { updatePassword } from "@/app/actions/auth";
import { PasswordInput } from "@/components/PasswordInput";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?error=Open+the+reset+link+from+your+email+first");
  const params = await searchParams;

  return (
    <main className="main" style={{ margin: "8vh auto", maxWidth: 520 }}>
      <p className="eyebrow">Anga · SchoolMedia AI</p>
      <h1>Choose a new password</h1>
      <p className="muted">Enter a new password of at least 8 characters for your account.</p>
      <section className="card" style={{ marginTop: 24 }}>
        {params.error && <p className="alert" role="alert">{params.error}</p>}
        <form className="form" action={updatePassword}>
          <label>New password<PasswordInput name="password" autoComplete="new-password" minLength={8} required /></label>
          <label>Confirm new password<PasswordInput name="confirmPassword" autoComplete="new-password" minLength={8} required /></label>
          <div className="action-row">
            <button className="button" type="submit">Update password</button>
            <Link className="button secondary" href="/">Cancel</Link>
          </div>
        </form>
      </section>
    </main>
  );
}
