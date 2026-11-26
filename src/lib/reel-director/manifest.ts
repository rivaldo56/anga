import { z } from "zod";

export const PRODUCTION_STAGE_ORDER = [
  "request", "research", "content_strategy", "script", "creative_brief", "storyboard",
  "user_approval", "gpu_preflight", "asset_generation", "shot_quality_control",
  "regeneration", "voiceover", "subtitles", "video_assembly", "final_quality_control", "final_delivery",
] as const;

export const productionStageSchema = z.enum(PRODUCTION_STAGE_ORDER);
export type ProductionStage = z.infer<typeof productionStageSchema>;
export const visualStyleSchema = z.enum(["cinematic", "whiteboard", "minimal", "illustrated"]);
export type VisualStyle = z.infer<typeof visualStyleSchema>;
export const stageStatusSchema = z.enum(["pending", "running", "completed", "failed", "awaiting_approval", "skipped"]);
export const STAGE_ESTIMATE_SECONDS: Record<ProductionStage, number | null> = {
  request: 10, research: 120, content_strategy: 90, script: 90, creative_brief: 60, storyboard: 180,
  user_approval: null, gpu_preflight: 45, asset_generation: 600, shot_quality_control: 120,
  regeneration: 300, voiceover: 120, subtitles: 90, video_assembly: 180,
  final_quality_control: 120, final_delivery: 30,
};

const stageRecordSchema = z.object({
  status: stageStatusSchema,
  startedAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  artifactPaths: z.array(z.string().min(1).max(500)),
  errorCode: z.string().max(120).nullable(),
  skipReason: z.string().max(160).nullable().default(null),
  attempts: z.number().int().nonnegative(),
  estimatedSeconds: z.number().int().positive().nullable().default(null),
}).strict();

const shotSchema = z.object({
  id: z.string().min(1).max(80), sceneNumber: z.number().int().positive(), durationSeconds: z.number().positive(),
  narration: z.string().max(2000), visualDescription: z.string().max(4000), imagePrompt: z.string().max(8000), videoPrompt: z.string().max(8000),
  cameraAngle: z.string().max(300), cameraMovement: z.string().max(300), lighting: z.string().max(500), environment: z.string().max(1000),
  subject: z.string().max(1000), composition: z.string().max(1000), transition: z.string().max(300), soundEffects: z.array(z.string().max(300)),
  musicCues: z.array(z.string().max(300)), aspectRatio: z.string().max(12), modelId: z.string().max(160).nullable(), status: stageStatusSchema,
  outputFile: z.string().max(500).nullable(), generationAttempts: z.number().int().nonnegative(), qualityScore: z.number().min(0).max(100).nullable(),
  errors: z.array(z.string().max(1000)), retryHistory: z.array(z.object({ at: z.iso.datetime(), reason: z.string().max(1000), changed: z.string().max(1000) }).strict()),
}).strict();

const productionStagesSchema = z.object(Object.fromEntries(PRODUCTION_STAGE_ORDER.map((stage) => [stage, stageRecordSchema])) as Record<ProductionStage, typeof stageRecordSchema>);

const jsonRecordSchema = z.record(z.string(), z.unknown());

export const productionBriefSchema = z.object({
  capturedAt: z.iso.datetime(),
  school: z.object({
    schoolId: z.uuid(), dnaRevisionId: z.uuid(), dnaVersion: z.number().int().positive(),
    name: z.string().trim().min(2).max(120), slug: z.string().trim().min(1).max(80),
    description: z.string().max(1000), logoUrl: z.union([z.url(), z.literal("")]).nullable(),
    brandProfile: jsonRecordSchema, educationProfile: jsonRecordSchema,
    approvedClaims: z.array(z.string().trim().min(1).max(500)).max(100),
    forbiddenClaims: z.array(z.string().trim().min(1).max(500)).max(100),
    brandAssetIds: z.array(z.uuid()).max(100),
    consentConstraints: z.array(z.string().trim().min(1).max(500)).max(100),
  }).strict(),
  concept: z.object({
    conceptId: z.uuid(), trendAnalysisId: z.uuid().nullable(), title: z.string().trim().min(2).max(160),
    description: z.string().trim().min(2).max(1200), concept: jsonRecordSchema,
  }).strict(),
}).strict();

const computeBudgetSchema = z.object({
  maxGpuMinutes: z.number().positive(), maxShotRetries: z.number().int().min(0).max(5),
  maxTextTokens: z.number().int().positive().default(100_000),
  maxGeneratedVideoSeconds: z.number().int().positive().default(120),
  maxStorageBytes: z.number().int().positive().default(2_000_000_000),
  maxCostUsd: z.number().nonnegative().default(25),
}).strict();

const providerUsageSchema = z.object({
  provider: z.string().trim().min(1).max(120), model: z.string().trim().min(1).max(160), task: z.string().trim().min(1).max(120),
  textTokens: z.number().int().nonnegative(), gpuMinutes: z.number().nonnegative(), generatedVideoSeconds: z.number().nonnegative(),
  storageBytes: z.number().int().nonnegative(), costUsd: z.number().nonnegative(), recordedAt: z.iso.datetime(),
}).strict();

const resourceUsageSchema = z.object({
  textTokens: z.number().int().nonnegative(), gpuMinutes: z.number().nonnegative(),
  generatedVideoSeconds: z.number().nonnegative(), storageBytes: z.number().int().nonnegative(),
  costUsd: z.number().nonnegative(), providerUsage: z.array(providerUsageSchema),
}).strict();

const approvalRecordSchema = z.object({
  id: z.uuid(), stage: productionStageSchema, decision: z.enum(["approved", "rejected"]),
  actorId: z.uuid(), decidedAt: z.iso.datetime(), note: z.string().max(2000), artifactChecksums: z.array(z.string().max(200)),
}).strict();

const currentProductionManifestSchema = z.object({
  schemaVersion: z.literal(2), projectId: z.uuid(), ownerId: z.uuid(), title: z.string().trim().min(2).max(160), topic: z.string().trim().min(2).max(1000),
  status: z.enum(["in_progress", "awaiting_approval", "completed", "failed", "cancelled"]), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
  targetPlatform: z.enum(["instagram", "tiktok", "youtube", "facebook"]), aspectRatio: z.enum(["9:16", "1:1", "16:9"]),
  visualStyle: visualStyleSchema.default("illustrated"),
  targetDuration: z.number().int().min(5).max(180), targetAudience: z.string().trim().min(2).max(1000), productionMode: z.enum(["approval", "autonomous"]),
  productionBrief: productionBriefSchema.nullable(),
  computeBudget: computeBudgetSchema,
  resourceUsage: resourceUsageSchema,
  approvalRecords: z.array(approvalRecordSchema),
  productionStages: productionStagesSchema, shots: z.array(shotSchema), assets: z.array(z.object({ id: z.string(), type: z.string(), path: z.string(), checksum: z.string().nullable() }).strict()),
  modelsUsed: z.array(z.object({ id: z.string(), task: z.string(), licence: z.string() }).strict()), qualityReports: z.array(z.object({ scope: z.string(), score: z.number().min(0).max(100), issues: z.array(z.string()), action: z.string() }).strict()),
  outputPath: z.string().nullable(), recoveryFlags: z.array(z.string().max(120)).default([]),
}).strict();

const legacyProductionManifestSchema = currentProductionManifestSchema.omit({
  schemaVersion: true, productionBrief: true, resourceUsage: true, approvalRecords: true,
}).extend({
  schemaVersion: z.literal(1),
  computeBudget: z.object({ maxGpuMinutes: z.number().positive(), maxShotRetries: z.number().int().min(0).max(5) }).strict(),
}).strict();

const emptyResourceUsage = () => ({
  textTokens: 0, gpuMinutes: 0, generatedVideoSeconds: 0, storageBytes: 0, costUsd: 0, providerUsage: [],
});

export const productionManifestSchema = z.union([currentProductionManifestSchema, legacyProductionManifestSchema]).transform((manifest) => {
  if (manifest.schemaVersion === 2) return manifest;
  return currentProductionManifestSchema.parse({
    ...manifest,
    schemaVersion: 2,
    productionBrief: null,
    computeBudget: { ...manifest.computeBudget },
    resourceUsage: emptyResourceUsage(),
    approvalRecords: [],
  });
});

export type ProductionManifest = z.infer<typeof productionManifestSchema>;

export const createProjectInputSchema = z.object({
  ownerId: z.uuid(), title: z.string().trim().min(2).max(160), topic: z.string().trim().min(2).max(1000), targetAudience: z.string().trim().min(2).max(1000),
  targetDuration: z.number().int().min(5).max(180), targetPlatform: z.enum(["instagram", "tiktok", "youtube", "facebook"]), aspectRatio: z.enum(["9:16", "1:1", "16:9"]),
  visualStyle: visualStyleSchema.default("illustrated"), productionMode: z.enum(["approval", "autonomous"]), computeBudgetGpuMinutes: z.number().positive().max(10000),
  productionBrief: productionBriefSchema.optional(),
}).strict();

export type CreateProjectInput = z.input<typeof createProjectInputSchema>;

export function createProductionManifest(rawInput: CreateProjectInput): ProductionManifest {
  const input = createProjectInputSchema.parse(rawInput);
  const now = new Date().toISOString();
  const stages = Object.fromEntries(PRODUCTION_STAGE_ORDER.map((stage) => [stage, {
    status: stage === "request" ? "completed" : "pending", startedAt: stage === "request" ? now : null,
    completedAt: stage === "request" ? now : null, artifactPaths: [], errorCode: null, attempts: stage === "request" ? 1 : 0,
    estimatedSeconds: STAGE_ESTIMATE_SECONDS[stage], skipReason: null,
  }])) as unknown as ProductionManifest["productionStages"];
  return productionManifestSchema.parse({
    schemaVersion: 2, projectId: crypto.randomUUID(), ownerId: input.ownerId, title: input.title, topic: input.topic,
    status: "in_progress", createdAt: now, updatedAt: now, targetPlatform: input.targetPlatform, aspectRatio: input.aspectRatio,
    targetDuration: input.targetDuration, targetAudience: input.targetAudience, visualStyle: input.visualStyle, productionMode: input.productionMode,
    productionBrief: input.productionBrief ?? null,
    computeBudget: { maxGpuMinutes: input.computeBudgetGpuMinutes, maxShotRetries: 3, maxTextTokens: 100_000, maxGeneratedVideoSeconds: 120, maxStorageBytes: 2_000_000_000, maxCostUsd: 25 },
    resourceUsage: emptyResourceUsage(), approvalRecords: [], productionStages: stages,
    shots: [], assets: [], modelsUsed: [], qualityReports: [], outputPath: null, recoveryFlags: [],
  });
}
