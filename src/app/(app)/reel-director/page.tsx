import Link from "next/link";
import { createReelProject } from "@/app/actions/reel-director";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ManifestProjectStore } from "@/lib/reel-director/project-store";

export default async function ReelDirectorPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const projects = user ? await new ManifestProjectStore().list(user.id) : [];
  const { error } = await searchParams;
  return <>
    <header className="header"><div><p className="eyebrow">AI Reel Director</p><h1>Production control room</h1><p className="muted">Create a resumable Reel production. No GPU work or paid API call starts from this screen.</p></div></header>
    {error ? <p className="alert">{error}</p> : null}
    <div className="analysis-layout">
      <section className="card"><h2>New production</h2><form action={createReelProject} className="form">
        <label>Project title<input name="title" required minLength={2} maxLength={160} placeholder="Rain in 45 seconds" /></label>
        <label>Topic<textarea name="topic" required minLength={2} maxLength={1000} placeholder="Explain how rain forms using a child-friendly visual story" /></label>
        <label>Target audience<input name="targetAudience" required minLength={2} maxLength={1000} placeholder="Parents of primary school learners" /></label>
        <fieldset className="style-picker"><legend>Visual style</legend><p className="muted">Choose the motion language the director will use throughout the Reel.</p><div className="style-options">
          <label className="style-option style-cinematic"><input type="radio" name="visualStyle" value="cinematic" /><span className="style-preview" aria-hidden="true">◉</span><strong>Cinematic</strong><small>Depth, light and dramatic movement</small></label>
          <label className="style-option style-whiteboard"><input type="radio" name="visualStyle" value="whiteboard" /><span className="style-preview" aria-hidden="true">↝</span><strong>Whiteboard</strong><small>Drawn diagrams and marker reveals</small></label>
          <label className="style-option style-minimal"><input type="radio" name="visualStyle" value="minimal" /><span className="style-preview" aria-hidden="true">●</span><strong>Minimal</strong><small>Clean shapes and focused motion</small></label>
          <label className="style-option style-illustrated"><input type="radio" name="visualStyle" value="illustrated" defaultChecked /><span className="style-preview" aria-hidden="true">☁</span><strong>Illustrated</strong><small>Playful characters and rich colour</small></label>
        </div></fieldset>
        <div className="form-grid">
          <label>Platform<select name="targetPlatform" defaultValue="instagram"><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="youtube">YouTube</option><option value="facebook">Facebook</option></select></label>
          <label>Aspect ratio<select name="aspectRatio" defaultValue="9:16"><option>9:16</option><option>1:1</option><option>16:9</option></select></label>
          <label>Duration (seconds)<input name="targetDuration" type="number" min="5" max="180" defaultValue="45" required /></label>
          <label>GPU budget (minutes)<input name="computeBudgetGpuMinutes" type="number" min="1" max="10000" defaultValue="30" required /></label>
          <label>Production mode<select name="productionMode" defaultValue="approval"><option value="approval">Approval gates</option><option value="autonomous">Autonomous within limits</option></select></label>
        </div>
        <button className="button" type="submit">Direct my Reel</button>
      </form></section>
      <section><h2>Projects</h2><div className="school-list">{projects.length ? projects.map((project) => <Link className="card school-row" href={`/reel-director/${project.projectId}`} key={project.projectId}><div><strong>{project.title}</strong><p className="muted">{project.targetDuration}s · {project.aspectRatio} · {project.productionMode}</p></div><span className="status-pill">{project.status.replaceAll("_", " ")}</span></Link>) : <div className="card"><p className="muted">No Reel productions yet. Creating one writes a real local manifest and stops before research or compute begins.</p></div>}</div></section>
    </div>
  </>;
}
