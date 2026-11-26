import { describe, expect, it } from "vitest";
import { OPEN_VIDEO_MODELS } from "./local-stages";

describe("open video model route", () => {
  it("uses real open video models and never a graphics renderer", () => {
    expect(OPEN_VIDEO_MODELS).toEqual([
      "Wan-AI/Wan2.2-TI2V-5B",
      "Lightricks/LTX-Video-0.9.8-13B-distilled",
    ]);
    expect(OPEN_VIDEO_MODELS.join(" ")).not.toMatch(/svg|ffmpeg|remotion/i);
  });
});
