import { describe, expect, it } from "vitest";
import { contentConceptSchema } from "@/lib/domain/content-concept";
import {
  CURATED_SCHOOL_PHOTOS,
  GRAPHIC_DESIGN_CATEGORIES,
  GRAPHIC_DESIGN_STYLES,
  GRAPHIC_DESIGN_TEMPLATES,
  createConceptGraphicPrefill,
} from "./templates";

const concept = contentConceptSchema.parse({
  title: "Science that starts with wonder",
  description: "A parent-facing introduction to inquiry-led science lessons.",
  targetAudience: "Parents of primary learners",
  creativeHook: "What if every question opened a new world?",
  learningObjective: "Show how inquiry-led learning builds curiosity.",
  narrativeStructure: "Question, classroom discovery, parent invitation.",
  visualDirection: "Bright classroom photography with simple science motifs.",
  suggestedDurationSeconds: 30,
  schoolBrandingOpportunity: "Use the school science club and brand colours.",
  callToAction: "Book a school tour.",
  productionComplexity: "low",
  inspirationPattern: "Question-led opening.",
  originalityNotes: "Original copy and imagery for this school.",
});

describe("graphic design templates", () => {
  it("defines five formats, eight categories, curated photos, and at least 5 styles per occasion", () => {
    expect(GRAPHIC_DESIGN_TEMPLATES.map(({ id, width, height, requiredFields }) => ({ id, width, height, requiredFields }))).toEqual([
      { id: "instagram_square", width: 1080, height: 1080, requiredFields: ["title", "brief"] },
      { id: "instagram_portrait", width: 1080, height: 1350, requiredFields: ["title", "brief"] },
      { id: "story", width: 1080, height: 1920, requiredFields: ["title", "brief"] },
      { id: "landscape_banner", width: 1200, height: 628, requiredFields: ["title", "brief"] },
      { id: "a4_flyer", width: 2480, height: 3508, requiredFields: ["title", "brief"] },
    ]);
    expect(GRAPHIC_DESIGN_STYLES).toHaveLength(35);
    expect(GRAPHIC_DESIGN_CATEGORIES).toHaveLength(8);
    expect(GRAPHIC_DESIGN_CATEGORIES.map((category) => category.id)).toEqual([
      "all",
      "admissions",
      "prospectus",
      "features",
      "events",
      "fun_day",
      "hiring",
      "announcements",
    ]);
    for (const category of GRAPHIC_DESIGN_CATEGORIES) {
      if (category.id === "all") continue;
      const stylesInOccasion = GRAPHIC_DESIGN_STYLES.filter((style) => style.category === category.id);
      expect(stylesInOccasion.length, `Expected >= 5 templates for ${category.id}`).toBeGreaterThanOrEqual(5);
    }
    expect(CURATED_SCHOOL_PHOTOS).toHaveLength(5);
    expect(CURATED_SCHOOL_PHOTOS.every((photo) => photo.src.startsWith("/templates/"))).toBe(true);
  });

  it("maps a concept into editable bounded fields for the same school", () => {
    const schoolId = crypto.randomUUID();
    const prefill = createConceptGraphicPrefill({ schoolId, concept }, [schoolId]);

    expect(prefill).toMatchObject({
      schoolId,
      title: "Science that starts with wonder",
      deliverable: "instagram_square",
      copyText: "What if every question opened a new world?\nBook a school tour.",
    });
    expect(prefill.brief).toContain("Parents of primary learners");
    expect(prefill.brief).toContain("Bright classroom photography");
    expect(prefill.title.length).toBeLessThanOrEqual(120);
    expect(prefill.brief.length).toBeLessThanOrEqual(4000);
    expect(prefill.copyText.length).toBeLessThanOrEqual(2000);
  });

  it("rejects a concept handoff when its school is not available", () => {
    expect(() => createConceptGraphicPrefill({ schoolId: crypto.randomUUID(), concept }, [crypto.randomUUID()])).toThrow(/school/i);
  });
});
