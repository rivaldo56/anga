import { describe, expect, it } from "vitest";
import { estimateProduction } from "./preflight";

describe("compute preflight", () => {
  it("requires approval when retries exceed the GPU-minute budget", () => {
    const estimate = estimateProduction({ shotCount: 8, maxShotRetries: 3, availableVramGb: 16, budgetGpuMinutes: 20, storageAvailableGb: 10 });
    expect(estimate.estimatedAttempts).toBe(32);
    expect(estimate.exceedsBudget).toBe(true);
    expect(estimate.requiresApproval).toBe(true);
  });

  it("distinguishes free weights from free compute availability", () => {
    const estimate = estimateProduction({ shotCount: 3, maxShotRetries: 1, availableVramGb: 16, budgetGpuMinutes: 60, storageAvailableGb: 20 });
    expect(estimate.softwareCostUsd).toBe(0);
    expect(estimate.gpuCostUsd).toBeNull();
    expect(estimate.warnings.join(" ")).toMatch(/GPU availability.*not guaranteed/i);
  });
});
