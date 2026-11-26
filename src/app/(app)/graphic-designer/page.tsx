import Link from "next/link";
import { z } from "zod";
import { createGraphicDesignProject } from "@/app/actions/graphic-designer";
import { GraphicDesignBrief } from "@/components/GraphicDesignBrief";
import { createConceptGraphicPrefill, type ConceptGraphicPrefill } from "@/lib/graphic-designer/templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function GraphicDesignerPage({ searchParams }: { searchParams: Promise<{ error?: string; conceptId?: string }> }) {
  const supabase = await createSupabaseServerClient();
  const [{ data: schools }, projectsResult, { error, conceptId }] = await Promise.all([
    supabase.from("schools").select("id,name").order("name"),
    supabase.from("graphic_design_projects").select("id,title,deliverable,status,created_at,schools(name)").is("archived_at", null).order("created_at", { ascending: false }),
    searchParams,
  ]);
  let initial: ConceptGraphicPrefill | undefined;
  let prefillError: string | undefined;
  const parsedConceptId = z.uuid().safeParse(conceptId);
  if (conceptId && !parsedConceptId.success) prefillError = "That Creative Studio concept link is invalid.";
  if (parsedConceptId.success) {
    const { data: idea } = await supabase.from("content_ideas").select("school_id,concept_json").eq("id", parsedConceptId.data).maybeSingle();
    try {
      if (!idea) throw new Error("Concept unavailable");
      initial = createConceptGraphicPrefill(
        { schoolId: idea.school_id, concept: idea.concept_json },
        (schools ?? []).map((school) => school.id),
      );
    } catch {
      prefillError = "That concept is unavailable or belongs to another school.";
    }
  }
  return <>
    <header className="header"><div><p className="eyebrow">School DNA Graphic Designer</p><h1>Build on-brand school graphics</h1><p className="muted">Start from verified School DNA. Anga’s built-in templates and PNG export are free; optional model providers require a visible plan and approval.</p></div></header>
    <div className="analysis-layout">
      <section className="card"><h2>New design project</h2><GraphicDesignBrief schools={schools ?? []} action={createGraphicDesignProject} error={error ?? prefillError} initial={initial} /></section>
      <section><h2>Design projects</h2>{projectsResult.error ? <div className="card"><p className="alert">Graphic Designer setup is pending the database migration.</p></div> : projectsResult.data?.length ? <div className="school-list">{projectsResult.data.map((project) => <Link className="card school-row" href={`/graphic-designer/${project.id}`} key={project.id}><div><strong>{project.title}</strong><p className="muted">{(project.schools as unknown as { name: string })?.name} · {project.deliverable.replaceAll("_", " ")}</p></div><span className="status-pill">{project.status}</span></Link>)}</div> : <div className="card"><p className="muted">No design projects yet.</p></div>}</section>
    </div>
  </>;
}
