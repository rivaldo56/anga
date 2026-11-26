import { describe, expect, it } from "vitest";
import { analysisOutputSchema, calculateOpportunityScore, scoreDimensionsSchema } from "./trend-analysis";

const scores = { hookStrength: 100, audienceRelevance: 80, storytelling: 60, visualAppeal: 40, educationalValue: 20, repeatability: 50, schoolAdaptability: 70 };

describe("calculateOpportunityScore", () => {
  it("uses the PRD weights and rounds to one decimal", () => expect(calculateOpportunityScore(scores)).toBe(62));
  it("returns the score bounds", () => {
    const keys = Object.keys(scores) as Array<keyof typeof scores>;
    expect(calculateOpportunityScore(Object.fromEntries(keys.map(key => [key, 0])) as typeof scores)).toBe(0);
    expect(calculateOpportunityScore(Object.fromEntries(keys.map(key => [key, 100])) as typeof scores)).toBe(100);
  });
  it("rejects out-of-range dimensions", () => expect(() => scoreDimensionsSchema.parse({ ...scores, hookStrength: 101 })).toThrow());
});

describe("analysisOutputSchema", () => {
  it("requires a complete evidence-separated report", () => {
    const parsed = analysisOutputSchema.parse({
      observedEvidence: { title: "Rain", description: null, publicationDate: null, durationSeconds: null, engagementSignals: {} },
      interpretation: { hook: "A surprising question", audience: "Primary learners", contentType: "Educational", topic: "Weather", format: "Animation", narrative: "Question then explanation", visualStyle: "Bright diagrams", audio: "Narration", emotionalTriggers: ["Curiosity"], educationalValue: "Explains condensation", reusablePatterns: ["Question-led opening"] },
      risks: ["Verify scientific wording"], scores,
    });
    expect(parsed.interpretation.hook).toContain("question");
  });

  it("does not allow AI interpretations inside observed evidence", () => {
    expect(() => analysisOutputSchema.parse({ observedEvidence: { title: "Rain", hook: "great" }, interpretation: {}, risks: [], scores })).toThrow();
  });
});
