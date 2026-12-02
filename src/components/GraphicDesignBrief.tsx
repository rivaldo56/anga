import { GRAPHIC_DESIGN_TEMPLATES, type ConceptGraphicPrefill } from "@/lib/graphic-designer/templates";

type SchoolOption = { id: string; name: string };

type GraphicDesignBriefProps = {
  schools: SchoolOption[];
  action: (formData: FormData) => void | Promise<void>;
  error?: string;
  initial?: ConceptGraphicPrefill;
  defaultCreationMode?: "builtin" | "provider";
};

export function GraphicDesignBrief({
  schools,
  action,
  error,
  initial,
  defaultCreationMode = "builtin",
}: GraphicDesignBriefProps) {
  const disabled = schools.length === 0;

  return <form action={action} className="form">
    {error ? <p className="alert" role="alert">{error}</p> : null}
    {disabled ? <p className="alert" role="alert">Create a school and complete its School DNA before starting a design draft.</p> : null}
    <label>School<select name="schoolId" required disabled={disabled} defaultValue={initial?.schoolId ?? ""}><option value="" disabled>Select a school</option>{schools.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}</select></label>
    <div className="form-grid">
      <label>Project title<input name="title" required minLength={2} maxLength={120} placeholder="2027 admissions campaign" defaultValue={initial?.title} /></label>
      <label>Format<select name="deliverable" defaultValue={initial?.deliverable ?? "instagram_square"} required>{GRAPHIC_DESIGN_TEMPLATES.map((template) => <option key={template.id} value={template.id}>{template.label} ({template.width} × {template.height})</option>)}</select></label>
      <label>Creation mode<select name="generationMode" defaultValue={defaultCreationMode} required><option value="builtin">Built-in template · free</option><option value="provider">Gemini Designer Agent · reflective AI studio</option></select></label>
    </div>
    <label>Design brief<textarea name="brief" required minLength={10} maxLength={4000} placeholder="e.g. Create a Grade 6 Science Museum Trip poster, or We are hiring teachers this term." defaultValue={initial?.brief} /></label>
    <label>Exact copy <span className="field-help">Optional. Add only wording that must appear in the final graphic.</span><textarea name="copyText" maxLength={2000} placeholder="Applications are now open" defaultValue={initial?.copyText} /></label>
    <button className="button" type="submit" disabled={disabled}>Save design draft</button>
    <p className="field-help">Submitting opens the live canvas studio immediately, using a frozen snapshot of the school’s brand DNA.</p>
  </form>;
}
