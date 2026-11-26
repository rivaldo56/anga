import { z } from "zod";

const preflightInputSchema = z.object({ shotCount: z.number().int().positive().max(100), maxShotRetries: z.number().int().min(0).max(5), availableVramGb: z.number().nonnegative(), budgetGpuMinutes: z.number().positive(), storageAvailableGb: z.number().nonnegative() }).strict();

export function estimateProduction(raw: z.input<typeof preflightInputSchema>) {
  const input = preflightInputSchema.parse(raw);
  const estimatedAttempts = input.shotCount * (1 + input.maxShotRetries);
  const minutesPerAttempt = input.availableVramGb >= 40 ? 1.2 : input.availableVramGb >= 24 ? 1.8 : 2.5;
  const estimatedGpuMinutes = Math.round(estimatedAttempts * minutesPerAttempt * 10) / 10;
  const estimatedStorageGb = Math.round((input.shotCount * 0.35 + estimatedAttempts * 0.08) * 10) / 10;
  const exceedsBudget = estimatedGpuMinutes > input.budgetGpuMinutes || estimatedStorageGb > input.storageAvailableGb;
  const warnings = [
    "GPU availability and runtime duration are not guaranteed on Google Colab.",
    "GPU cost cannot be known until the actual provider and plan are selected.",
  ];
  if (input.availableVramGb < 12) warnings.push("The detected VRAM is below the minimum registered video-generation route.");
  if (estimatedStorageGb > input.storageAvailableGb) warnings.push("Estimated output and checkpoint storage exceeds available storage.");
  return { estimatedAttempts, estimatedGpuMinutes, estimatedStorageGb, softwareCostUsd: 0, gpuCostUsd: null, exceedsBudget, requiresApproval: exceedsBudget, warnings };
}
