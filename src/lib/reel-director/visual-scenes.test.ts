import { describe, expect, it } from "vitest";
import { createMotionSceneLayers } from "./visual-scenes";

describe("illustrated scene generator", () => {
  it("creates a rain illustration with visual elements beyond text", () => {
    const layers = createMotionSceneLayers({ topic: "How rain forms", sceneNumber: 2, headline: "Clouds become heavy", detail: "Droplets join together", width: 1080, height: 1920, variant: 0 });
    expect(Object.keys(layers)).toEqual(["background", "subject", "accent"]);
    expect(layers.background).toContain("<svg");
    expect(layers.subject).toMatch(/<circle|<path|<line/);
    expect(layers.subject).toContain("raindrop");
    expect(layers.accent).toContain("motion-accent");
    expect(layers.subject).not.toContain("<rect width=\"100%\" height=\"100%\"");
    expect(Object.values(layers).join("\n")).not.toContain("<script");
  });

  it.each(["cinematic", "whiteboard", "minimal", "illustrated"] as const)("renders a distinct %s motion system", (visualStyle) => {
    const layers = createMotionSceneLayers({ topic: "How rain forms", visualStyle, sceneNumber: 2, headline: "Clouds become heavy", detail: "Droplets join together", width: 1080, height: 1920, variant: 0 });
    expect(layers.background).toContain(`data-visual-style="${visualStyle}"`);
    expect(layers.subject).toContain(`data-visual-style="${visualStyle}"`);
    expect(layers.accent).toContain(`data-visual-style="${visualStyle}"`);
    expect(Object.values(layers).join("\n")).toMatch(/<circle|<path|<line|<rect/);
  });

  it("uses a genuinely different subject grammar for each selected style", () => {
    const subjects = (["cinematic", "whiteboard", "minimal", "illustrated"] as const).map((visualStyle) =>
      createMotionSceneLayers({ topic: "How solar panels work", visualStyle, sceneNumber: 1, headline: "Light becomes power", detail: "Electrons begin moving", width: 1080, height: 1920, variant: 0 }).subject,
    );
    expect(new Set(subjects).size).toBe(4);
    expect(subjects[0]).toContain("cinematic-frame");
    expect(subjects[1]).toContain("whiteboard-diagram");
    expect(subjects[2]).toContain("minimal-symbol");
    expect(subjects[3]).toContain("illustrated-story");
  });

  it("draws Moon-phase geometry instead of a generic person or baked-in text", () => {
    const layers = createMotionSceneLayers({ topic: "Explain the phases of the Moon", visualStyle: "illustrated", sceneNumber: 4, narration: "Halfway around we see a full moon.", headline: "Full moon", detail: "Sunlight reaches the near side", width: 1080, height: 1920, variant: 0 });
    expect(layers.subject).toContain("moon-phase-diagram");
    expect(layers.subject).toContain('id="earth"');
    expect(Object.values(layers).join("\n")).not.toContain("<text");
    expect(layers.subject).not.toContain("illustrated-story");
  });
});
