import type { ProductionReviews, StageReview } from "@/lib/reel-director/review";

function ReviewContent({ review }: { review: StageReview }) {
  return <div className="review-content"><p>{review.summary}</p>{review.facts?.length ? <dl className="review-facts">{review.facts.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value || "Not recorded"}</dd></div>)}</dl> : null}{review.sections.map((section) => <section key={section.heading}><h4>{section.heading}</h4>{section.body ? <p className="review-body">{section.body}</p> : null}{section.bullets?.length ? <ul>{section.bullets.map((item) => <li key={item}>{item}</li>)}</ul> : null}</section>)}</div>;
}

export function StageReviewDetails({ review }: { review?: StageReview }) {
  if (!review) return null;
  return <details className="stage-review"><summary>Review output</summary><ReviewContent review={review} /></details>;
}

export function ProductionReview({ projectId, mode, reviews, mediaVersion = "current" }: { projectId: string; mode: "approval" | "final" | "progress"; reviews: ProductionReviews; mediaVersion?: string }) {
  const featured = mode === "approval" ? ["script", "creative_brief", "storyboard"] as const : [];
  if (mode === "approval") return <section className="card production-review review-attention"><p className="eyebrow">Human checkpoint</p><h2>Review before approval</h2><p className="muted">Confirm the narration, creative direction and every planned scene before production continues.</p><div className="review-grid">{featured.map((stage) => reviews[stage] ? <article key={stage}><h3>{stage.replaceAll("_", " ")}</h3><ReviewContent review={reviews[stage]!} /></article> : null)}</div></section>;
  if (mode === "final") return <section className="card production-review"><p className="eyebrow">Final checkpoint</p><h2>Review final Reel</h2><p className="muted">Watch the complete result before downloading it. If it needs another pass, regenerate it below.</p><video key={mediaVersion} className="reel-preview" controls playsInline preload="metadata" aria-label="Final Reel preview" src={`/api/reel-director/${projectId}/preview?asset=final&v=${encodeURIComponent(mediaVersion)}`}>Your browser does not support video preview.</video></section>;
  return <section className="card production-review"><h2>Review production work</h2><p className="muted">Open any completed stage below to inspect its output.</p></section>;
}
