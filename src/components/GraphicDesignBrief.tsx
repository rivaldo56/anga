import { GRAPHIC_DESIGN_TEMPLATES, type ConceptGraphicPrefill } from "@/lib/graphic-designer/templates";

type SchoolOption = { id: string; name: string };

type GraphicDesignBriefProps = {
  schools: SchoolOption[];
  action: (formData: FormData) => void | Promise<void>;
  error?: string;
  initial?: ConceptGraphicPrefill;
};

export function GraphicDesignBrief({ schools, action, error, initial }: GraphicDesignBriefProps) {
  const disabled = schools.length === 0;

  return <form action={action} className="form">
    {error ? <p className="alert" role="alert">{error}</p> : null}
    {disabled ? <p className="alert" role="alert">Create a school and complete its School DNA before starting a design draft.</p> : null}
    <label>School<select name="schoolId" required disabled={disabled} defaultValue={initial?.schoolId ?? ""}><option value="" disabled>Select a school</option>{schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}</select></label>
    <div className="form-grid">
      <label>Project title<input name="title" required minLength={2} maxLength={120} placeholder="2027 admissions campaign" defaultValue={initial?.title} /></label>
      <label>Format<select name="deliverable" defaultValue={initial?.deliverable ?? "instagram_square"} required>{GRAPHIC_DESIGN_TEMPLATES.map((template) => <option key={template.id} value={template.id}>{template.label} ({template.width} × {template.height})</option>)}</select></label>
      <label>Creation mode<select name="generationMode" defaultValue="builtin" required><option value="builtin">Built-in template · free</option><option value="provider">AI model provider · approval and usage charges may apply</option></select></label>
    </div>
    <label>Design brief<textarea name="brief" required minLength={10} maxLength={4000} placeholder="Create a warm admissions announcement for parents of early-years learners." defaultValue={initial?.brief} /></label>
    <label>Exact copy <span className="field-help">Optional. Add only wording that must appear in the final graphic.</span><textarea name="copyText" maxLength={2000} placeholder="Applications are now open" defaultValue={initial?.copyText} /></label>
    <button className="button" type="submit" disabled={disabled}>Save design draft</button>
    <p className="field-help">Saving creates a draft with a frozen copy of the school’s current DNA. The built-in path stays inside Anga and costs no provider credits.</p>
  </form>;
}
