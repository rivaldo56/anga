"use client";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <main className="main"><section className="card"><h1>Something went wrong</h1><p className="muted">The request could not be completed. Your data was not reported as saved.</p><button className="button" onClick={reset}>Try again</button></section></main>; }
