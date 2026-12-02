import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import {
  approveGraphicDesignAsset,
  approveGraphicDesignPlan,
  refreshGraphicDesignGeneration,
  refreshGraphicDesignPlan,
  requestGraphicDesignPlan,
  retryGraphicDesignJobStart,
  saveBuiltInGraphicExport,
  saveGraphicDesignCanvas,
  uploadGraphicCanvasPhoto,
} from "@/app/actions/graphic-designer";
import { GraphicCanvas } from "@/components/GraphicCanvas";
import { GraphicDesignAdvancedTools } from "@/components/GraphicDesignAdvancedTools";
import { GraphicAssetReview } from "@/components/GraphicAssetReview";
import type { SchoolDesignDNA } from "@/lib/domain/graphic-design";
import { readAgentConversationFromPlan } from "@/lib/graphic-designer/agent-memory";
import { canvasDocumentSchema, createSchoolCanvasDocument, reconcileCanvasLogo } from "@/lib/graphic-designer/canvas";
import { graphicDesignCapabilities } from "@/lib/graphic-designer/capabilities";
import type { GraphicDesignPlan } from "@/lib/graphic-designer/plan";
import { GRAPHIC_DESIGN_TEMPLATES } from "@/lib/graphic-designer/templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { canUpdateSchool, type SchoolRole } from "@/lib/authz/schools";

function readStringField(record: Record<string, unknown> | null | undefined, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = record?.[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
}

function readHexField(record: Record<string, unknown> | null | undefined, ...keys: string[]): string | null {
  const value = readStringField(record, ...keys);
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
}

export default async function GraphicDesignProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string; autostart?: string }> }) {
  const { id } = await params;
  const message = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [{ data: project }, { data: queuedJob }, { data: assets }] = await Promise.all([
    supabase
      .from("graphic_design_projects")
      .select("*,schools(name,description,logo_url,brand_profile,contact_information,education_profile)")
      .eq("id", id)
      .single(),
    supabase.from("graphic_design_jobs").select("id,status").eq("project_id", id).eq("status", "queued").limit(1).maybeSingle(),
    supabase.from("graphic_design_assets").select("id,storage_path,media_type,width,height,created_at,metadata").eq("project_id", id).order("created_at", { ascending: false }),
  ]);
  if (!project) notFound();
  const [{ data: membership }, { data: uploadedReferences }] = await Promise.all([
    supabase.from("school_members").select("role").eq("school_id", project.school_id).single(),
    supabase
      .from("school_assets")
      .select("id,metadata")
      .eq("school_id", project.school_id)
      .eq("purpose", "graphic_design_reference")
      .order("created_at", { ascending: false })
      .limit(24),
  ]);
  const canManage = canUpdateSchool((membership?.role ?? null) as SchoolRole | null);
  const dna = project.school_dna_snapshot as SchoolDesignDNA;
  const schoolRow = project.schools as unknown as {
    name?: string | null;
    description?: string | null;
    logo_url?: string | null;
    brand_profile?: Record<string, unknown> | null;
    contact_information?: Record<string, unknown> | null;
    education_profile?: Record<string, unknown> | null;
  } | null;
  const brandProfile = schoolRow?.brand_profile ?? null;
  const contactInfo = schoolRow?.contact_information ?? null;
  const eduProfile = schoolRow?.education_profile ?? null;
  const plan = project.design_plan as GraphicDesignPlan | null;
  const liveSchoolName = (typeof schoolRow?.name === "string" && schoolRow.name.trim()) ? schoolRow.name.trim() : dna.schoolName;
  const livePrimaryColour = readHexField(brandProfile, "primaryColour") ?? dna.visualStyle.primaryColour;
  const liveSecondaryColour = readHexField(brandProfile, "secondaryColour") ?? dna.visualStyle.secondaryColour;
  const liveTypography = readStringField(brandProfile, "typography") ?? dna.visualStyle.typography;
  const liveCommunicationTone = readStringField(brandProfile, "communicationTone") ?? dna.audience.communicationTone;
  const liveParentDemographic = readStringField(brandProfile, "targetParentDemographic") ?? dna.audience.targetParentDemographic;
  const colours = [livePrimaryColour, liveSecondaryColour].filter((value): value is string => Boolean(value));
  const previews = await Promise.all((assets ?? []).map(async (asset) => ({
    ...asset,
    url: (await supabase.storage.from("school-assets").createSignedUrl(asset.storage_path, 3600)).data?.signedUrl,
  })));
  const template = GRAPHIC_DESIGN_TEMPLATES.find((item) => item.id === project.deliverable) ?? GRAPHIC_DESIGN_TEMPLATES[0];
  const logoStoragePath = schoolRow?.logo_url || dna.logoStoragePath;
  const logoUrl = logoStoragePath
    ? (/^https?:\/\//i.test(logoStoragePath) ? logoStoragePath : `/api/schools/${project.school_id}/logo`)
    : null;
  const uploadedPhotos = (uploadedReferences ?? []).map((row) => {
    const meta = (row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata) ? row.metadata : {}) as Record<string, unknown>;
    const label = typeof meta.label === "string" && meta.label.trim() ? meta.label.trim() : "Uploaded school photo";
    return {
      id: `ref-${row.id}`,
      src: `/api/graphic-designer/photos/${row.id}`,
      alt: label,
      type: "image" as const,
    };
  });
  const savedCanvas = canvasDocumentSchema.safeParse(project.canvas_state);
  const templateContext = {
    schoolName: liveSchoolName,
    title: project.title,
    copyText: project.copy_text,
    brief: project.brief,
    curriculum: readStringField(eduProfile, "curriculum") ?? dna.education.curriculum,
    ageGroups: readStringField(eduProfile, "ageGroups") ?? dna.education.ageGroups,
    facilities: readStringField(eduProfile, "facilities") ?? dna.education.facilities,
    extracurriculars: readStringField(eduProfile, "extracurriculars") ?? dna.education.extracurriculars,
    location: readStringField(contactInfo, "location", "address", "campusLocation") ?? dna.claims.location,
    contactPhone: readStringField(contactInfo, "phone", "contactPhone", "telephone", "tel", "phoneNumber"),
    contactEmail: readStringField(contactInfo, "email", "contactEmail", "emailAddress"),
    websiteUrl: readStringField(contactInfo, "website", "websiteUrl", "url", "web"),
    uniqueSellingPoints: readStringField(eduProfile, "uniqueSellingPoints") ?? dna.claims.uniqueSellingPoints,
    admissionsInformation: readStringField(eduProfile, "admissionsInformation") ?? dna.claims.admissionsInformation,
    primaryColour: livePrimaryColour,
    secondaryColour: liveSecondaryColour,
    typography: liveTypography,
    logoUrl,
    photoUrl: uploadedPhotos[0]?.src ?? null,
  };
  const canvas = savedCanvas.success
    ? reconcileCanvasLogo(savedCanvas.data, logoUrl, liveSchoolName)
    : createSchoolCanvasDocument({
        ...templateContext,
        width: template.width,
        height: template.height,
      });
  const saveCanvas = saveGraphicDesignCanvas.bind(null, id);
  const saveExport = saveBuiltInGraphicExport.bind(null, id);
  const uploadPhoto = uploadGraphicCanvasPhoto.bind(null, id);
  const canvasAssets = [
    ...(logoUrl ? [{ id: "school-logo-asset", src: logoUrl, alt: `${liveSchoolName} logo`, type: "logo" as const }] : []),
    ...uploadedPhotos,
    ...previews.filter((asset) => asset.url).map((asset) => ({ id: asset.id, src: asset.url!, alt: `Generated graphic ${asset.width} by ${asset.height}`, type: "image" as const })),
  ];
  const inStudio = canManage && ["review", "completed"].includes(project.status);
  const initialAgentMessages = readAgentConversationFromPlan(project.design_plan);

  if (inStudio) {
    return <>
      {message.error ? <p className="alert" role="alert">{message.error}</p> : null}
      {message.notice ? <p className="success">{message.notice}</p> : null}
      <GraphicCanvas
        projectId={id}
        initialDocument={canvas}
        initialAgentMessages={initialAgentMessages}
        templateContext={templateContext}
        assets={canvasAssets}
        saveAction={saveCanvas}
        exportAction={project.plan_provider === "builtin" || project.plan_provider === "gemini" ? saveExport : undefined}
        uploadPhotoAction={uploadPhoto}
        uploadPhotoEndpoint={`/api/graphic-designer/${id}/photos`}
        agentEndpoint={`/api/graphic-designer/${id}/agent`}
        studioShell={true}
        autostartAgent={message.autostart === "1" && initialAgentMessages.length === 0}
        studioMeta={{
          title: project.title,
          schoolName: liveSchoolName,
          deliverableLabel: project.deliverable.replaceAll("_", " "),
          status: project.status,
          brief: project.brief,
          copyText: project.copy_text,
          communicationTone: liveCommunicationTone,
          targetParentDemographic: liveParentDemographic,
          curriculum: templateContext.curriculum,
          typography: liveTypography,
          contactPhone: templateContext.contactPhone,
          contactEmail: templateContext.contactEmail,
          websiteUrl: templateContext.websiteUrl,
          location: templateContext.location,
          facilities: templateContext.facilities,
          backHref: "/graphic-designer",
        }}
      />
      {previews.length ? <section className="production-review"><p className="eyebrow">Saved exports</p><h2>Generated graphics</h2><div className="review-grid">{previews.map((asset) => <article key={asset.id}>{asset.url ? <Image unoptimized className="graphic-preview" src={asset.url} width={asset.width} height={asset.height} alt={`Generated school graphic, ${asset.width} by ${asset.height}`} /> : <p className="alert">Preview unavailable</p>}<p className="muted">{asset.width} × {asset.height}</p><GraphicAssetReview projectId={id} assetId={asset.id} approveAction={approveGraphicDesignAsset} /></article>)}</div></section> : null}
    </>;
  }

  return <>
    <p className="eyebrow">Graphic Designer · {project.status}</p><h1>{project.title}</h1>
    <p className="muted">{schoolRow?.name} · {project.deliverable.replaceAll("_", " ")}</p>
    {message.error ? <p className="alert" role="alert">{message.error}</p> : null}{message.notice ? <p className="success">{message.notice}</p> : null}
    <div className="actions"><Link className="button secondary" href="/graphic-designer">Back to projects</Link></div>
    <div className="analysis-layout">
      <section className="card"><h2>Brief</h2><p>{project.brief}</p>{project.copy_text ? <><h3>Exact copy</h3><p>{project.copy_text}</p></> : null}<p className="field-help">The built-in template path costs no provider credits. Optional provider work starts only after you approve a visible estimate.</p></section>
      <section className="card"><h2>Frozen School DNA</h2><p><strong>{dna.schoolName}</strong></p><p>{dna.audience.communicationTone ?? "No communication tone recorded"}</p><p className="muted">{dna.audience.targetParentDemographic ?? "No audience recorded"}</p><div className="swatches">{colours.map((colour) => <span className="swatch" title={colour} key={colour} style={{ background: colour }} />)}</div><dl className="detail-grid"><dt>Typography</dt><dd>{dna.visualStyle.typography ?? "Not recorded"}</dd><dt>Curriculum</dt><dd>{dna.education.curriculum ?? "Not recorded"}</dd><dt>Snapshot</dt><dd>{new Date(dna.sourceUpdatedAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}</dd></dl></section>
    </div>
    <section className="card production-review">
      <p className="eyebrow">Approval gate</p><h2>{plan ? plan.title : project.status === "planning" ? "Plan is being prepared" : "Prepare a design plan"}</h2>
      {!isSupabaseAdminConfigured() ? <p className="alert">Server-side Supabase administration is not configured yet. Add <code>SUPABASE_SERVICE_ROLE_KEY</code> to <code>.env.local</code> and restart the server to prepare plans and store exports.</p> : null}
      {plan ? <><p><strong>Estimated provider credits:</strong> {plan.totalCredits}</p><div className="review-grid">{plan.nodes.map((node) => <article key={node.id}><h3>{node.label ?? node.tool.replaceAll("_", " ")}</h3><p className="muted">{node.estimatedCredits} credits</p></article>)}</div>{plan.notes.length ? <ul>{plan.notes.map((note) => <li key={note}>{note}</li>)}</ul> : null}</> : <p className="muted">The provider will propose the exact deliverables and estimated credits. Nothing generates until you approve it.</p>}
      <div className="action-row">
        {canManage && project.status === "draft" ? <form action={requestGraphicDesignPlan}><input type="hidden" name="projectId" value={id} /><button className="button" type="submit">Prepare plan</button></form> : null}
        {canManage && project.status === "planning" ? <form action={refreshGraphicDesignPlan}><input type="hidden" name="projectId" value={id} /><button className="button secondary" type="submit">Check plan</button></form> : null}
        {canManage && project.status === "planned" ? <form action={approveGraphicDesignPlan}><input type="hidden" name="projectId" value={id} /><button className="button" type="submit">{project.plan_provider === "gemini" ? "Approve Gemini design plan" : plan?.totalCredits === 0 ? "Approve free built-in plan" : "Approve plan and provider credits"}</button></form> : null}
        {canManage && project.status === "generating" && queuedJob ? <form action={retryGraphicDesignJobStart}><input type="hidden" name="projectId" value={id} /><button className="button" type="submit">Retry start</button></form> : null}
        {canManage && project.status === "generating" && !queuedJob ? <form action={refreshGraphicDesignGeneration}><input type="hidden" name="projectId" value={id} /><button className="button secondary" type="submit">Refresh generation</button></form> : null}
      </div>
    </section>
    {previews.length ? <section className="production-review"><p className="eyebrow">Saved outputs</p><h2>Generated graphics</h2><div className="review-grid">{previews.map((asset) => <article key={asset.id}>{asset.url ? <Image unoptimized className="graphic-preview" src={asset.url} width={asset.width} height={asset.height} alt={`Generated school graphic, ${asset.width} by ${asset.height}`} /> : <p className="alert">Preview unavailable</p>}<p className="muted">{asset.width} × {asset.height}</p>{canManage ? <GraphicAssetReview projectId={id} assetId={asset.id} approveAction={approveGraphicDesignAsset} /> : <a className="button secondary" href={`/api/graphic-designer/assets/${asset.id}/download`}>Download</a>}</article>)}</div></section> : null}
    <section className="production-review"><p className="eyebrow">Optional provider tools</p><h2>Advanced operations</h2><p className="muted">These stay unavailable until a compatible provider and explicit cost estimates are configured.</p><GraphicDesignAdvancedTools capabilities={graphicDesignCapabilities()} /></section>
  </>;
}
