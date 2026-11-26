import { describe, expect, it } from "vitest";
import { evaluateCreativeQuality } from "./creative-quality";

describe("creative quality gate", () => {
  const good = {
    topic: "how rain forms", sourceTitle: "Rain", sourceSummary: "Water vapour condenses into cloud droplets and falls as rain.",
    visualRoute: "layered_motion_graphics", sceneCount: 7, motionLayerCount: 21, voiceProvider: "piper", targetDuration: 45, audioDuration: 43,
    captionEnd: 43, videoDuration: 45, maximumCaptionWords: 6, videoValid: true, frameDifferenceScore: 0.35,
    selectedHook: "Freeze! That raindrop may have been ocean water yesterday.",
    narration: "Freeze! That raindrop may have been ocean water yesterday. Here’s the problem: it cannot fly. Water vapour cools into droplets, then gravity pulls them down as rain.",
    shotDurations: [6, 7, 6, 7, 6, 6, 5], darkFrameRatio: 0,
  };

  it("rejects the exact flat, sleepy, desynchronized failure mode", () => {
    const report = evaluateCreativeQuality({ ...good, sourceTitle: "Heavy Rain", sourceSummary: "A video game and serial killer story.", visualRoute: "ffmpeg_kinetic_typography", sceneCount: 1, voiceProvider: "cmu-flite-slt", audioDuration: 24, captionEnd: 60, maximumCaptionWords: 28, frameDifferenceScore: 0 });
    expect(report.passed).toBe(false);
    expect(report.issues).toEqual(expect.arrayContaining([expect.stringMatching(/topic relevance/i), expect.stringMatching(/visual variety/i), expect.stringMatching(/narration/i), expect.stringMatching(/caption sync/i)]));
    expect(report.score).toBeLessThan(75);
    expect(report.restartFrom).toBe("research");
  });

  it("passes only when the Reel is relevant, varied, paced and synchronized", () => {
    const report = evaluateCreativeQuality(good);
    expect(report.passed).toBe(true);
    expect(report.score).toBeGreaterThanOrEqual(75);
    expect(report.restartFrom).toBeNull();
  });

  it("accepts model-generated video without synthetic motion layers", () => {
    const report = evaluateCreativeQuality({ ...good, visualRoute: "open_model_video", motionLayerCount: 0 });
    expect(report.passed).toBe(true);
    expect(report.issues).not.toEqual(expect.arrayContaining([expect.stringMatching(/motion design/i)]));
  });

  it("treats singular and plural topic words as related", () => {
    const report = evaluateCreativeQuality({ ...good, topic: "Explain how the phases of the moon come to be", sourceTitle: "Lunar phase", sourceSummary: "A lunar phase is the apparent shape of the Moon as sunlight and the viewing geometry from Earth change." });
    expect(report.issues).not.toEqual(expect.arrayContaining([expect.stringMatching(/topic relevance/i)]));
  });

  it("diagnoses a weak hook and slow scenes as a strategy problem", () => {
    const report = evaluateCreativeQuality({ ...good, selectedHook: "Rain explained.", shotDurations: [18, 14, 13] });
    expect(report.passed).toBe(false);
    expect(report.issues).toEqual(expect.arrayContaining([expect.stringMatching(/watchability/i), expect.stringMatching(/scene pacing/i)]));
    expect(report.restartFrom).toBe("content_strategy");
  });

  it("rejects flattened still images even when a slow zoom changes frames", () => {
    const report = evaluateCreativeQuality({ ...good, visualRoute: "illustrated_svg_scenes", motionLayerCount: 7, frameDifferenceScore: 0.9 });
    expect(report.passed).toBe(false);
    expect(report.issues).toContain("Motion design failed: scenes must contain independently animated background, subject and accent layers.");
    expect(report.restartFrom).toBe("asset_generation");
  });

  it("rejects a technically encoded video containing black scenes", () => {
    const report = evaluateCreativeQuality({ ...good, darkFrameRatio: 0.4 });
    expect(report.passed).toBe(false);
    expect(report.issues).toContain("Visual integrity failed: one or more sampled scenes are blank or black.");
    expect(report.restartFrom).toBe("video_assembly");
  });

  it("rejects narration or captions that extend past the final video frame", () => {
    const report = evaluateCreativeQuality({ ...good, audioDuration: 47.2, captionEnd: 47.2, videoDuration: 45 });
    expect(report.passed).toBe(false);
    expect(report.issues).toEqual(expect.arrayContaining([expect.stringMatching(/cut off/i)]));
    expect(report.restartFrom).toBe("voiceover");
  });
});
