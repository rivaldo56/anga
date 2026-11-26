import { describe, expect, it } from "vitest";
import { conceptGenerationOutputSchema, conceptGenerationRequestSchema } from "./content-concept";

const concept = (index: number) => ({
  title: `Weather idea ${index}`, description: `An original concept ${index}`, targetAudience: "Parents and learners", creativeHook: `Hook ${index}`,
  learningObjective: "Understand the water cycle", narrativeStructure: "Question, demonstration, answer", visualDirection: "School-colour paper cutouts",
  suggestedDurationSeconds: 30, schoolBrandingOpportunity: "Branded end card", callToAction: "Book a school visit", productionComplexity: "medium",
  inspirationPattern: "Question-led reveal", originalityNotes: "Uses only the pacing pattern, not protected expression",
});

describe("concept generation", () => {
  it("requires exactly three complete and distinct concepts", () => {
    expect(conceptGenerationOutputSchema.parse({ concepts: [concept(1), concept(2), concept(3)] }).concepts).toHaveLength(3);
    expect(() => conceptGenerationOutputSchema.parse({ concepts: [concept(1), concept(2)] })).toThrow();
  });

  it("rejects duplicate titles or hooks", () => {
    expect(() => conceptGenerationOutputSchema.parse({ concepts: [concept(1), concept(1), concept(3)] })).toThrow(/distinct/i);
  });

  it("requires school and completed-analysis context", () => {
    expect(conceptGenerationRequestSchema.parse({ schoolId: crypto.randomUUID(), analysisId: crypto.randomUUID(), targetAudience: "Parents", category: "Science", educationalObjective: "Explain rain", platform: "instagram", contentFormat: "short_video" }).platform).toBe("instagram");
  });
});
