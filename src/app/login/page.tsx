import { signIn, signUp } from "@/app/actions/auth";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const params = await searchParams;
  return <main className="main" style={{ margin: "8vh auto", maxWidth: 520 }}>
    <p className="eyebrow">Anga · SchoolMedia AI</p><h1>Tell every school story well.</h1>
    <p className="muted">Sign in to manage schools, brand identities and marketing operations.</p>
    <section className="card" style={{ marginTop: 24 }}>
      {params.error && <p className="alert" role="alert">{params.error}</p>}{params.message && <p>{params.message}</p>}
      <form className="form" action={signIn}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" minLength={8} required /></label>
        <button className="button" type="submit">Sign in</button>
      </form>
      <details style={{ marginTop: 20 }}><summary>Create an invited account</summary>
        <form className="form" action={signUp} style={{ marginTop: 16 }}>
          <label>Full name<input name="fullName" required /></label><label>Email<input name="email" type="email" required /></label>
          <label>Password<input name="password" type="password" minLength={8} required /></label><button className="button secondary" type="submit">Create account</button>
          <p className="field-help">New accounts start with viewer access. An authorised agency administrator must grant operator access.</p>
        </form>
      </details>
    </section>
  </main>;
}
