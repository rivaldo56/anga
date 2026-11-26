import { describe, expect, it } from "vitest";
import { graphicDesignCapabilities } from "./capabilities";

describe("graphicDesignCapabilities", () => {
  it("fails every advanced operation closed when no provider config is supplied", () => {
    expect(graphicDesignCapabilities()).toEqual([
      expect.objectContaining({ id: "motion", available: false, requiresApproval: true }),
      expect.objectContaining({ id: "background_removal", available: false, requiresApproval: true }),
      expect.objectContaining({ id: "vectorization", available: false, requiresApproval: true }),
      expect.objectContaining({ id: "upscaling", available: false, requiresApproval: true }),
    ]);
    expect(graphicDesignCapabilities().every((capability) => capability.unavailableReason)).toBe(true);
  });

  it("enables only explicitly configured operations and preserves optional estimates", () => {
    const capabilities = graphicDesignCapabilities({
      motion: { available: true, estimatedCredits: 12, estimatedCostUsd: 0.48 },
      upscaling: { available: true },
    });

    expect(capabilities.find(({ id }) => id === "motion")).toMatchObject({
      available: true,
      estimatedCredits: 12,
      estimatedCostUsd: 0.48,
      unavailableReason: undefined,
    });
    expect(capabilities.find(({ id }) => id === "vectorization")).toMatchObject({ available: false });
    expect(capabilities.find(({ id }) => id === "upscaling")).toMatchObject({
      available: true,
      estimatedCredits: undefined,
      estimatedCostUsd: undefined,
    });
  });

  it("rejects malformed or misleading availability data", () => {
    expect(() => graphicDesignCapabilities({ motion: { available: "yes" } })).toThrow(/invalid/i);
    expect(() => graphicDesignCapabilities({ motion: { available: true, estimatedCredits: -1 } })).toThrow(/invalid/i);
    expect(() => graphicDesignCapabilities({ unknown: { available: true } })).toThrow(/invalid/i);
  });
});
