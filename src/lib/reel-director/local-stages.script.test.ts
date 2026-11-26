import { describe, expect, it } from "vitest";
import { createProductionManifest } from "./manifest";
import { buildScriptDocument } from "./local-stages";
import type { TopicResearch } from "./providers/topic-research";

const research: TopicResearch = {
  topic: "How rain forms",
  summary: "Rain is liquid water condensed from atmospheric water vapour.",
  sources: [{ title: "Rain", url: "https://en.wikipedia.org/wiki/Rain", extract: "Rain is liquid water condensed from atmospheric water vapour." }],
  verifiedClaims: [], potentialAngles: [], recommendedAngle: "Follow a raindrop", confidence: "single_source",
  limitations: [], researchedAt: new Date().toISOString(),
};

describe("local script pacing", () => {
  it("writes complete narration at a natural one-minute Piper pace", () => {
    const manifest = createProductionManifest({ ownerId: crypto.randomUUID(), title: "Rain in one minute", topic: "How rain forms",
      targetAudience: "Primary learners", targetDuration: 60, targetPlatform: "instagram", aspectRatio: "9:16",
      productionMode: "autonomous", computeBudgetGpuMinutes: 10 });
    const script = buildScriptDocument(manifest, research, {
      hooks: [], selectedHook: "Freeze! That raindrop may have been ocean water yesterday.", targetAudience: "Primary learners",
      idealDuration: 60, cta: "Save this explainer and share what you want to learn next.", sourceUrl: research.sources[0].url, limitations: [],
    });
    const words = script.narration.split(/\s+/).length;

    expect(words).toBeGreaterThanOrEqual(115);
    expect(words).toBeLessThanOrEqual(140);
    expect(script.segments.length).toBeGreaterThanOrEqual(8);
    expect(script.narration).toMatch(/^Freeze!/);
    expect(script.narration).toMatch(/Here(?:'|’)s the problem|But then|Suddenly/i);
    expect(script.segments[0].text).toBe("Freeze! That raindrop may have been ocean water yesterday.");
    expect(script.segments[0].end).toBeLessThanOrEqual(4.5);
    expect(Math.max(...script.segments.map((segment) => segment.end - segment.start))).toBeLessThanOrEqual(10);
    expect(script.narration).toMatch(/[.!?]$/);
  });

  it("writes a complete sourced Moon-phase explanation without truncating a sentence", () => {
    const manifest = createProductionManifest({ ownerId: crypto.randomUUID(), title: "Moon phases", topic: "Explain how the phases of the Moon come to be", targetAudience: "Primary learners", targetDuration: 60, targetPlatform: "instagram", aspectRatio: "9:16", productionMode: "approval", computeBudgetGpuMinutes: 10 });
    const moonResearch = { ...research, topic: manifest.topic, summary: "A lunar phase is the apparent shape of the Moon as viewed from Earth.", sources: [{ title: "Lunar phase", url: "https://en.wikipedia.org/wiki/Lunar_phase", extract: "The phase depends on the positions of the Moon, Earth and Sun." }] };
    const script = buildScriptDocument(manifest, moonResearch, { hooks: [], selectedHook: "Why does the Moon seem to change shape?", targetAudience: "Primary learners", idealDuration: 60, cta: "Save this explainer.", sourceUrl: moonResearch.sources[0].url, limitations: [] });
    expect(script.narration.split(/\s+/).length).toBeGreaterThanOrEqual(165);
    expect(script.narration.split(/\s+/).length).toBeLessThanOrEqual(185);
    expect(script.narration).toMatch(/viewing angle from Earth\.$/);
    expect(script.narration).not.toMatch(/over a lunar Save/i);
  });

  it("does not under-write a fifteen-second Reel", () => {
    const manifest = createProductionManifest({ ownerId: crypto.randomUUID(), title: "Rain in fifteen seconds", topic: "How rain forms",
      targetAudience: "Primary learners", targetDuration: 15, targetPlatform: "instagram", aspectRatio: "9:16",
      productionMode: "autonomous", computeBudgetGpuMinutes: 10 });
    const script = buildScriptDocument(manifest, research, { hooks: [], selectedHook: "Freeze! That raindrop may have been ocean water yesterday.",
      targetAudience: "Primary learners", idealDuration: 15, cta: "Save this explainer.", sourceUrl: research.sources[0].url, limitations: [] });
    expect(script.narration.split(/\s+/).length).toBeGreaterThanOrEqual(35);
    expect(script.narration.split(/\s+/).length).toBeLessThanOrEqual(50);
    expect(script.segments.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...script.segments.map((segment) => segment.end - segment.start))).toBeLessThanOrEqual(10);
  });
});
