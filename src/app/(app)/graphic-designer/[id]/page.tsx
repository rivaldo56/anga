import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { approveGraphicDesignAsset, approveGraphicDesignPlan, refreshGraphicDesignGeneration, refreshGraphicDesignPlan, requestGraphicDesignPlan, retryGraphicDesignJobStart, saveBuiltInGraphicExport, saveGraphicDesignCanvas } from "@/app/actions/graphic-designer";
import { GraphicCanvas } from "@/components/GraphicCanvas";
import { GraphicDesignAdvancedTools } from "@/components/GraphicDesignAdvancedTools";
import { GraphicAssetReview } from "@/components/GraphicAssetReview";
import type { SchoolDesignDNA } from "@/lib/domain/graphic-design";
import { canvasDocumentSchema, createSchoolCanvasDocument } from "@/lib/graphic-designer/canvas";
import { graphicDesignCapabilities } from "@/lib/graphic-designer/capabilities";
import type { GraphicDesignPlan } from "@/lib/graphic-designer/plan";
import { GRAPHIC_DESIGN_TEMPLATES } from "@/lib/graphic-designer/templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { canUpdateSchool, type SchoolRole } from "@/lib/authz/schools";

export default async function GraphicDesignProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }> }) {
  const { id } = await params;
  const message = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [{ data: project }, { data: queuedJob }, { data: assets }] = await Promise.all([
    supabase.from("graphic_design_projects").select("*,schools(name)").eq("id", id).single(),
    supabase.from("graphic_design_jobs").select("id,status").eq("project_id", id).eq("status", "queued").limit(1).maybeSingle(),
    supabase.from("graphic_design_assets").select("id,storage_path,media_type,width,height,created_at,metadata").eq("project_id", id).order("created_at", { ascending: false }),
  ]);
  if (!project) notFound();
  const { data: membership } = await supabase.from("school_members").select("role").eq("school_id", project.school_id).single();
  const canManage = canUpdateSchool((membership?.role ?? null) as SchoolRole | null);
  const dna = project.school_dna_snapshot as SchoolDesignDNA;
  const plan = project.design_plan as GraphicDesignPlan | null;
  const colours = [dna.visualStyle.primaryColour, dna.visualStyle.secondaryColour].filter((value): value is string => Boolean(value));
  const previews = await Promise.all((assets ?? []).map(async (asset) => ({
    ...asset,
    url: (await supabase.storage.from("school-assets").createSignedUrl(asset.storage_path, 3600)).data?.signedUrl,
  })));
  const template = GRAPHIC_DESIGN_TEMPLATES.find((item) => item.id === project.deliverable) ?? GRAPHIC_DESIGN_TEMPLATES[0];
  const logoUrl = dna.logoStoragePath ? (await supabase.storage.from("school-assets").createSignedUrl(dna.logoStoragePath, 3600)).data?.signedUrl : null;
  const savedCanvas = canvasDocumentSchema.safeParse(project.canvas_state);
  const canvas = savedCanvas.success ? savedCanvas.data : createSchoolCanvasDocument({
    width: template.width, height: template.height, schoolName: dna.schoolName, title: project.title, copyText: project.copy_text,
    primaryColour: dna.visualStyle.primaryColour, secondaryColour: dna.visualStyle.secondaryColour, typography: dna.visualStyle.typography, logoUrl,
  });
  const saveCanvas = saveGraphicDesignCanvas.bind(null, id);
  const saveExport = saveBuiltInGraphicExport.bind(null, id);
  return <>
    <p className="eyebrow">Graphic Designer · {project.status}</p><h1>{project.title}</h1>
    <p className="muted">{(project.schools as unknown as { name: string })?.name} · {project.deliverable.replaceAll("_", " ")}</p>
    {message.error ? <p className="alert" role="alert">{message.error}</p> : null}{message.notice ? <p className="success">{message.notice}</p> : null}
    <div className="actions"><Link className="button secondary" href="/graphic-designer">Back to projects</Link></div>
    <div className="analysis-layout">
      <section className="card"><h2>Brief</h2><p>{project.brief}</p>{project.copy_text ? <><h3>Exact copy</h3><p>{project.copy_text}</p></> : null}<p className="field-help">The built-in template path costs no provider credits. Optional provider work starts only after you approve a visible estimate.</p></section>
      <section className="card"><h2>Frozen School DNA</h2><p><strong>{dna.schoolName}</strong></p><p>{dna.audience.communicationTone ?? "No communication tone recorded"}</p><p className="muted">{dna.audience.targetParentDemographic ?? "No audience recorded"}</p><div className="swatches">{colours.map((colour) => <span className="swatch" title={colour} key={colour} style={{ background: colour }} />)}</div><dl className="detail-grid"><dt>Typography</dt><dd>{dna.visualStyle.typography ?? "Not recorded"}</dd><dt>Curriculum</dt><dd>{dna.education.curriculum ?? "Not recorded"}</dd><dt>Snapshot</dt><dd>{new Date(dna.sourceUpdatedAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}</dd></dl></section>
    </div>
    <section className="card production-review">
      <p className="eyebrow">Approval gate</p><h2>{plan ? plan.title : project.status === "planning" ? "Plan is being prepared" : "Prepare a design plan"}</h2>
      {plan ? <><p><strong>Estimated provider credits:</strong> {plan.totalCredits}</p><div className="review-grid">{plan.nodes.map((node) => <article key={node.id}><h3>{node.label ?? node.tool.replaceAll("_", " ")}</h3><p className="muted">{node.estimatedCredits} credits</p></article>)}</div>{plan.notes.length ? <ul>{plan.notes.map((note) => <li key={note}>{note}</li>)}</ul> : null}</> : <p className="muted">The provider will propose the exact deliverables and estimated credits. Nothing generates until you approve it.</p>}
      <div className="action-row">
        {canManage && project.status === "draft" ? <form action={requestGraphicDesignPlan}><input type="hidden" name="projectId" value={id} /><button className="button" type="submit">Prepare plan</button></form> : null}
        {canManage && project.status === "planning" ? <form action={refreshGraphicDesignPlan}><input type="hidden" name="projectId" value={id} /><button className="button secondary" type="submit">Check plan</button></form> : null}
        {canManage && project.status === "planned" ? <form action={approveGraphicDesignPlan}><input type="hidden" name="projectId" value={id} /><button className="button" type="submit">{plan?.totalCredits === 0 ? "Approve free built-in plan" : "Approve plan and provider credits"}</button></form> : null}
        {canManage && project.status === "generating" && queuedJob ? <form action={retryGraphicDesignJobStart}><input type="hidden" name="projectId" value={id} /><button className="button" type="submit">Retry start</button></form> : null}
        {canManage && project.status === "generating" && !queuedJob ? <form action={refreshGraphicDesignGeneration}><input type="hidden" name="projectId" value={id} /><button className="button secondary" type="submit">Refresh generation</button></form> : null}
      </div>
    </section>
    {canManage && ["review", "completed"].includes(project.status) ? <GraphicCanvas projectId={id} initialDocument={canvas} assets={previews.filter((asset) => asset.url).map((asset) => ({ id: asset.id, src: asset.url!, alt: `Generated graphic ${asset.width} by ${asset.height}` }))} saveAction={saveCanvas} exportAction={project.plan_provider === "builtin" ? saveExport : undefined} /> : null}
    {previews.length ? <section className="production-review"><p className="eyebrow">Saved outputs</p><h2>Generated graphics</h2><div className="review-grid">{previews.map((asset) => <article key={asset.id}>{asset.url ? <Image unoptimized className="graphic-preview" src={asset.url} width={asset.width} height={asset.height} alt={`Generated school graphic, ${asset.width} by ${asset.height}`} /> : <p className="alert">Preview unavailable</p>}<p className="muted">{asset.width} × {asset.height}</p>{canManage ? <GraphicAssetReview projectId={id} assetId={asset.id} approveAction={approveGraphicDesignAsset} /> : <a className="button secondary" href={`/api/graphic-designer/assets/${asset.id}/download`}>Download</a>}</article>)}</div></section> : null}
    <section className="production-review"><p className="eyebrow">Optional provider tools</p><h2>Advanced operations</h2><p className="muted">These stay unavailable until a compatible provider and explicit cost estimates are configured.</p><GraphicDesignAdvancedTools capabilities={graphicDesignCapabilities()} /></section>
  </>;
}
