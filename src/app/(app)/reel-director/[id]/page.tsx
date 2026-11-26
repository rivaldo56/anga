import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ManifestProjectStore } from "@/lib/reel-director/project-store";
import { getResumePoint } from "@/lib/reel-director/state-machine";
import { PRODUCTION_STAGE_ORDER } from "@/lib/reel-director/manifest";
import { StageProgress } from "@/components/StageProgress";
import { PipelineControls } from "@/components/PipelineControls";
import { ProductionReview, StageReviewDetails } from "@/components/ProductionReview";
import { ArtifactStore } from "@/lib/reel-director/artifact-store";
import { loadProductionReviews } from "@/lib/reel-director/review";
import { AGENT_GUIDES, STAGE_AGENT } from "@/lib/reel-director/agent-guides";

export default async function ReelProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();
  const project = await new ManifestProjectStore().get(user.id, id);
  if (!project) notFound();
  const resumePoint = getResumePoint(project);
  const reviews = await loadProductionReviews(project, new ArtifactStore());
  const reviewMode = project.outputPath ? "final" : project.status === "awaiting_approval" ? "approval" : "progress";
  return <>
    <header className="header"><div><p className="eyebrow">AI Reel Director · {project.targetPlatform}</p><h1>{project.title}</h1><p className="muted">Next stage: {resumePoint?.replaceAll("_", " ") ?? "complete"}. Manifest updates are atomic and completed stages are preserved on resume.</p></div><span className="status-pill">{project.status.replaceAll("_", " ")}</span></header>
    <div className="grid"><div className="card"><span className="muted">Target</span><div className="metric">{project.targetDuration}s</div><small>{project.aspectRatio}</small></div><div className="card"><span className="muted">GPU budget</span><div className="metric">{project.computeBudget.maxGpuMinutes}</div><small>minutes maximum</small></div><div className="card"><span className="muted">Shots</span><div className="metric">{project.shots.length}</div><small>{project.shots.length ? "planned scenes" : "none generated yet"}</small></div></div>
    <ProductionReview projectId={project.projectId} mode={reviewMode} reviews={reviews} mediaVersion={project.updatedAt} />
    <PipelineControls projectId={project.projectId} projectStatus={project.status} nextStage={resumePoint} nextStageStatus={resumePoint ? project.productionStages[resumePoint].status : null} outputReady={Boolean(project.outputPath)} />
    <section style={{ marginTop: 24 }}><h2>Production stages</h2><p className="muted">Each completed stage keeps its review evidence. Open a stage to inspect what it produced.</p><div className="stage-list">{PRODUCTION_STAGE_ORDER.map((stage) => { const state = project.productionStages[stage]; return <div className={`card stage-row ${state.status === "running" ? "stage-row-active" : ""}`} key={stage}><div className="stage-copy"><strong>{stage.replaceAll("_", " ")}</strong><StageProgress stage={stage} status={state.status} startedAt={state.startedAt} estimatedSeconds={state.estimatedSeconds} skipReason={state.skipReason} /><StageReviewDetails review={reviews[stage]} />{state.errorCode ? <p className="alert">{state.errorCode}</p> : null}</div><span className={`status-pill status-${state.status}`}>{state.status.replaceAll("_", " ")}</span></div>; })}</div></section>
    <section className="card" style={{ marginTop: 24 }}><h2>How the agents work</h2><p>These are enforced production roles inside one resumable orchestrator. Each role owns specific stages, rules and evidence. The orchestrator controls order, retries, budgets and approval; roles do not publish or act independently.</p><div className="review-grid">{Object.entries(AGENT_GUIDES).map(([agentId, guide]) => { const stages = Object.entries(STAGE_AGENT).filter(([, owner]) => owner === agentId).map(([stage]) => stage.replaceAll("_", " ")); return <article key={agentId}><h3>{guide.role}</h3><p className="muted">{stages.join(", ")}</p><p>{guide.nonNegotiables[0]}</p></article>; })}</div></section>
    <section className="card" style={{ marginTop: 24 }}><h2>Production route</h2><p>Wikimedia research feeds strategy, scripting and storyboard approval. Wan 2.2 generates each approved scene first, and LTX retries a scene when Wan cannot complete it. Qwen3-VL inspects the generated footage for relevance and visible defects. Piper produces narration, and FFmpeg assembles only model-generated clips, clean captions and audio into the final Reel.</p></section>
  </>;
}
