import { describe, expect, it } from "vitest";
import { selectModel } from "./model-registry";

describe("model selection", () => {
  it("falls back to a compatible lower-VRAM open model", () => {
    const result = selectModel({ task: "image_to_video", availableVramGb: 16, commercialUse: false, allowPaidApi: false });
    expect(result.selected?.id).toBe("Wan-AI/Wan2.2-TI2V-5B");
    expect(result.rejected.some((item) => item.id === "ltx-2.5" && item.reason.includes("VRAM"))).toBe(true);
  });

  it("uses a small Apache model for laptop text work and a stronger MoE profile on production GPUs", () => {
    expect(selectModel({ task: "structured_text", availableVramGb: 6, commercialUse: true, allowPaidApi: false }).selected?.id).toBe("Qwen/Qwen3-4B-Instruct-2507");
    expect(selectModel({ task: "structured_text", availableVramGb: 48, commercialUse: true, allowPaidApi: false }).selected?.id).toBe("Qwen/Qwen3-30B-A3B-Instruct-2507");
  });

  it("does not select a model with an unresolved commercial-use licence", () => {
    const result = selectModel({ task: "image_to_video", availableVramGb: 24, commercialUse: true, allowPaidApi: false });
    expect(result.selected?.commercialUse).toBe("allowed");
    expect(result.rejected.some((item) => item.id === "ltx-2.5" && item.reason.includes("commercial"))).toBe(true);
  });

  it("returns a clear failure instead of inventing an available model", () => {
    const result = selectModel({ task: "video_to_video", availableVramGb: 4, commercialUse: true, allowPaidApi: false });
    expect(result.selected).toBeNull();
    expect(result.reason).toMatch(/compatible model/i);
  });
});
