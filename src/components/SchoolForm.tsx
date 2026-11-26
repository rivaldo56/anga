"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { createSchool, updateSchool } from "@/app/actions/schools";

const brandAnswers = {
  description: "Anga Academy is a future-focused learning community where children build strong academic foundations through curiosity, creativity and practical problem-solving.",
  philosophy: "We believe every learner grows when knowledge connects to real life. Teaching is inquiry-led, inclusive and project-based, with teachers guiding learners to ask thoughtful questions, collaborate and apply what they learn.",
  facilities: "Bright classrooms, a science and discovery lab, a digital learning studio, library and reading corners, creative arts spaces, safe outdoor play areas and a school garden for hands-on learning.",
  extracurriculars: "Coding and robotics, football, athletics, music, drama, visual arts, debate, environmental club, chess and community service.",
  uniqueSellingPoints: "Small, supportive learning groups; practical STEAM experiences; clear parent communication; strong learner wellbeing; locally grounded teaching with a global outlook; and a portfolio that shows each child’s growth.",
  admissionsInformation: "Admissions are open for families seeking a warm, modern and values-led education. The process includes a school visit, a family conversation and an age-appropriate learner assessment. Placement depends on available spaces.",
  communicationTone: "Warm, optimistic, clear and trustworthy. Curious rather than corporate, confident without exaggeration, and always respectful of learners and families.",
  targetParentDemographic: "Parents and guardians who value strong academics, creativity, character, digital literacy and personal attention, particularly families looking for a modern school with transparent communication and practical learning.",
  contentPreferences: "Authentic classroom moments, learner projects, teacher insights, parent guidance, school events, short educational explainers and admissions information. Use real evidence, simple language and consent-approved media; avoid generic stock imagery and exaggerated claims.",
} as const;

const textAreas = [
  ["description", "School description"], ["philosophy", "Educational philosophy"], ["facilities", "Facilities"], ["extracurriculars", "Extracurricular activities"],
  ["uniqueSellingPoints", "Unique selling points"], ["admissionsInformation", "Admissions information"], ["communicationTone", "Brand personality and tone"],
  ["targetParentDemographic", "Target parent audience"], ["contentPreferences", "Content preferences"],
] as const;

const fonts = [
  ["Inter", "Inter, Arial, sans-serif"], ["Poppins", 'Poppins, "Trebuchet MS", sans-serif'], ["Montserrat", 'Montserrat, "Arial Black", sans-serif'],
  ["Nunito Sans", '"Nunito Sans", Verdana, sans-serif'], ["Merriweather", "Merriweather, Georgia, serif"], ["Playfair Display", '"Playfair Display", "Times New Roman", serif'],
  ["Source Sans 3", '"Source Sans 3", Tahoma, sans-serif'], ["Atkinson Hyperlegible", '"Atkinson Hyperlegible", Verdana, sans-serif'],
] as const;

function componentToHex(value: number) { return Math.round(value).toString(16).padStart(2, "0"); }
function colourDistance(a: number[], b: number[]) { return Math.sqrt(a.reduce((sum, value, index) => sum + (value - b[index]) ** 2, 0)); }

function extractLogoColours(file: File): Promise<[string, string]> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas"); canvas.width = 96; canvas.height = 96;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return reject(new Error("Canvas unavailable"));
      context.drawImage(image, 0, 0, 96, 96);
      const pixels = context.getImageData(0, 0, 96, 96).data;
      const buckets = new Map<string, { colour: number[]; count: number }>();
      for (let index = 0; index < pixels.length; index += 16) {
        if (pixels[index + 3] < 120) continue;
        const colour = [pixels[index], pixels[index + 1], pixels[index + 2]];
        if (Math.max(...colour) > 245 && Math.min(...colour) > 235) continue;
        const key = colour.map((value) => Math.round(value / 32) * 32).join(",");
        const current = buckets.get(key); buckets.set(key, { colour, count: (current?.count ?? 0) + 1 });
      }
      const ranked = [...buckets.values()].sort((a, b) => b.count - a.count);
      const primary = ranked[0]?.colour ?? [13, 59, 46];
      const secondary = ranked.find(({ colour }) => colourDistance(colour, primary) > 100)?.colour ?? [242, 181, 68];
      const toHex = (colour: number[]) => `#${colour.map(componentToHex).join("")}`;
      resolve([toHex(primary), toHex(secondary)]); URL.revokeObjectURL(image.src);
    };
    image.onerror = reject; image.src = URL.createObjectURL(file);
  });
}

export type SchoolFormInitial = Partial<Record<keyof typeof brandAnswers | "name" | "slug" | "location" | "contactEmail" | "contactPhone" | "websiteUrl" | "curriculum" | "ageGroups" | "primaryColour" | "secondaryColour" | "typography" | "logoPreviewUrl", string>>;

export function SchoolForm({ error, schoolId, initial = {} }: { error?: string; schoolId?: string; initial?: SchoolFormInitial }) {
  const [primary, setPrimary] = useState(initial.primaryColour || "#0d3b2e");
  const [secondary, setSecondary] = useState(initial.secondaryColour || "#f2b544");
  const [font, setFont] = useState(initial.typography || "Poppins");
  const [preview, setPreview] = useState<string | undefined>(initial.logoPreviewUrl);
  const previousPreview = useRef<string | undefined>(undefined);
  async function onLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    if (previousPreview.current) URL.revokeObjectURL(previousPreview.current);
    const nextPreview = URL.createObjectURL(file); previousPreview.current = nextPreview; setPreview(nextPreview);
    try { const [first, second] = await extractLogoColours(file); setPrimary(first); setSecondary(second); } catch { /* Colours remain editable. */ }
  }
  const fontStack = fonts.find(([name]) => name === font)?.[1];
  const action = schoolId ? updateSchool.bind(null, schoolId) : createSchool;
  return <form className="form" action={action}>{error && <p className="alert" role="alert">{error}</p>}
    <section className="card"><h2>Identity</h2><div className="form-grid">
      <label>School name<input name="name" required minLength={2} defaultValue={initial.name || "Anga Academy"} /></label>
      <label>URL slug<input name="slug" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" defaultValue={initial.slug || "anga-academy"} /></label>
      <label className="logo-upload">{schoolId ? "Replace logo" : "Upload logo"} <span className="field-help">PNG, JPEG or WebP, up to 5 MB. Suggested colours are extracted automatically.</span><input name="logoFile" type="file" accept="image/png,image/jpeg,image/webp" onChange={onLogo} />{preview && <span className="logo-preview" role="img" aria-label="Selected school logo preview" style={{ backgroundImage: `url("${preview}")` }} />}</label>
      <label>Typography preference<select name="typography" value={font} onChange={(event) => setFont(event.target.value)}>{fonts.map(([name, stack]) => <option key={name} value={name} style={{ fontFamily: stack }}>{name} — The quick brown fox</option>)}</select><span className="font-preview" style={{ fontFamily: fontStack }}>Anga Academy — Learn. Explore. Rise.</span></label>
      <label>Primary colour<span className="colour-field"><input name="primaryColour" type="color" value={primary} onChange={(event) => setPrimary(event.target.value)} /><output>{primary.toUpperCase()}</output></span></label>
      <label>Secondary colour<span className="colour-field"><input name="secondaryColour" type="color" value={secondary} onChange={(event) => setSecondary(event.target.value)} /><output>{secondary.toUpperCase()}</output></span></label>
    </div></section>
    <section className="card"><h2>Contact and education</h2><div className="form-grid"><label>Location<input name="location" placeholder="e.g. Nairobi, Kenya" defaultValue={initial.location} /></label><label>Contact email<input name="contactEmail" type="email" defaultValue={initial.contactEmail} /></label><label>Contact phone<input name="contactPhone" defaultValue={initial.contactPhone} /></label><label>Website<input name="websiteUrl" type="url" defaultValue={initial.websiteUrl} /></label><label>Curriculum<input name="curriculum" defaultValue={initial.curriculum || "Kenya CBC enriched with project-based STEAM learning"} /></label><label>Classes and age groups<input name="ageGroups" defaultValue={initial.ageGroups || "Early years and primary learners, approximately ages 3–13"} /></label></div></section>
    <section className="card"><h2>Brand DNA</h2><p className="muted">These answers are editable. Keep only claims the school can verify.</p><div className="form-grid">{textAreas.map(([name, label]) => <label key={name}>{label}<textarea name={name} defaultValue={initial[name] || brandAnswers[name]} required={name === "communicationTone" || name === "targetParentDemographic"} /></label>)}</div></section>
    <p className="field-help">Do not upload identifiable children’s images or personal information without documented permission.</p><button className="button" type="submit">{schoolId ? "Save School DNA" : "Create school"}</button>
  </form>;
}
