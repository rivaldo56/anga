import { z } from "zod";

const capabilityIds = ["motion", "background_removal", "vectorization", "upscaling"] as const;

const capabilityConfigSchema = z.object({
  available: z.boolean(),
  estimatedCredits: z.number().int().nonnegative().optional(),
  estimatedCostUsd: z.number().nonnegative().optional(),
}).strict();

const capabilitiesConfigSchema = z.object({
  motion: capabilityConfigSchema.optional(),
  background_removal: capabilityConfigSchema.optional(),
  vectorization: capabilityConfigSchema.optional(),
  upscaling: capabilityConfigSchema.optional(),
}).strict();

const labels: Record<(typeof capabilityIds)[number], string> = {
  motion: "Motion",
  background_removal: "Background removal",
  vectorization: "Vectorization",
  upscaling: "Upscaling",
};

export type GraphicDesignCapability = {
  id: (typeof capabilityIds)[number];
  label: string;
  available: boolean;
  requiresApproval: true;
  estimatedCredits?: number;
  estimatedCostUsd?: number;
  unavailableReason?: string;
};

export function graphicDesignCapabilities(config?: unknown): GraphicDesignCapability[] {
  const parsed = capabilitiesConfigSchema.safeParse(config ?? {});
  if (!parsed.success) throw new Error(`Invalid graphic design capability config: ${parsed.error.message}`);

  return capabilityIds.map((id) => {
    const capability = parsed.data[id];
    if (!capability?.available) {
      return {
        id,
        label: labels[id],
        available: false,
        requiresApproval: true,
        unavailableReason: "Provider is not configured for this operation.",
      };
    }

    return {
      id,
      label: labels[id],
      available: true,
      requiresApproval: true,
      estimatedCredits: capability.estimatedCredits,
      estimatedCostUsd: capability.estimatedCostUsd,
      unavailableReason: undefined,
    };
  });
}
