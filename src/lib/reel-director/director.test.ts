import { describe, expect, it } from "vitest";
import { directShot, motionPresetForNarration } from "./director";

describe("semantic video director", () => {
  it("directs evaporation as upward motion rather than a generic drift", () => {
    const direction = directShot("Water molecules escape as vapour and race upward with warm air.", 4, 12);
    expect(direction.motionPreset).toBe("rise");
    expect(direction.videoPrompt).toMatch(/upward|rise/i);
    expect(direction.videoPrompt).toMatch(/camera/i);
    expect(direction.videoPrompt).toMatch(/continuity/i);
    expect(direction.videoPrompt).toMatch(/avoid|no static/i);
  });

  it("gives the sequence varied, narration-led motion", () => {
    const presets = [
      "Freeze! That raindrop was ocean water yesterday.",
      "Sunlight heats oceans and puddles.",
      "Vapour races upward.",
      "Tiny droplets crowd together into a cloud.",
      "Droplets collide and grow.",
      "Gravity pulls the heavy drop down.",
      "Water returns to rivers and the ocean.",
    ].map(motionPresetForNarration);
    expect(new Set(presets).size).toBeGreaterThanOrEqual(6);
    expect(presets[0]).toBe("hook_pop");
    expect(presets.at(-1)).toBe("cycle");
  });

  it("does not mistake swarm for warm and prioritizes collisions and condensation", () => {
    expect(motionPresetForNarration("A huge swarm of water crowds together into a cloud.")).toBe("gather");
    expect(motionPresetForNarration("Every collision makes the drop heavier while the cloud holds it.")).toBe("collide");
    expect(motionPresetForNarration("Vapour grabs tiny particles and condenses into droplets.")).toBe("condense");
  });

  it("does not inject water-cycle characters or continuity into unrelated topics", () => {
    const direction = directShot(
      "The Moon looks different as sunlight reveals changing portions of the side facing Earth.",
      2,
      6,
      { topic: "Why the Moon has phases", visualStyle: "cinematic" },
    );
    expect(direction.imagePrompt).toMatch(/moon|sunlight|earth/i);
    expect(direction.imagePrompt).not.toMatch(/drop|droplet|water|ocean|river/i);
    expect(direction.videoPrompt).not.toMatch(/drop|droplet|water|ocean|river/i);
  });
});
