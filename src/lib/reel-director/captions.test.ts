import { describe, expect, it } from "vitest";
import { buildTimedCaptions } from "./captions";

describe("timed captions", () => {
  it("uses short readable cards that end with the real narration", () => {
    const cues = buildTimedCaptions("Water rises as vapour. It cools into cloud droplets. Then gravity pulls rain down.", 12);
    expect(Math.max(...cues.map((cue) => cue.words.length))).toBeLessThanOrEqual(6);
    expect(cues.at(-1)?.end).toBeCloseTo(12, 2);
    expect(cues.every((cue, index) => index === 0 || cue.start >= cues[index - 1].end)).toBe(true);
  });
});
