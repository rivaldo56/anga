import { PRODUCTION_STAGE_ORDER, productionManifestSchema, type ProductionManifest, type ProductionStage } from "./manifest";

function withStage(manifest: ProductionManifest, stage: ProductionStage, value: ProductionManifest["productionStages"][ProductionStage]): ProductionManifest {
  return productionManifestSchema.parse({ ...manifest, updatedAt: new Date().toISOString(), productionStages: { ...manifest.productionStages, [stage]: value } });
}

function assertPreviousComplete(manifest: ProductionManifest, stage: ProductionStage) {
  const index = PRODUCTION_STAGE_ORDER.indexOf(stage);
  if (index < 1) return;
  const previous = manifest.productionStages[PRODUCTION_STAGE_ORDER[index - 1]];
  if (!(["completed", "skipped"] as const).includes(previous.status as "completed" | "skipped")) throw new Error(`Cannot start ${stage}: previous stage is not completed`);
}

export function startStage(manifest: ProductionManifest, stage: ProductionStage): ProductionManifest {
  const activeStage = PRODUCTION_STAGE_ORDER.find((candidate) => manifest.productionStages[candidate].status === "running");
  if (activeStage && activeStage !== stage) throw new Error(`Cannot start ${stage}: ${activeStage} is already running`);
  assertPreviousComplete(manifest, stage);
  const current = manifest.productionStages[stage];
  if (!(["pending", "failed"] as const).includes(current.status as "pending" | "failed")) throw new Error(`Cannot start ${stage} from ${current.status}`);
  const next = withStage(manifest, stage, { ...current, status: "running", startedAt: new Date().toISOString(), completedAt: null, errorCode: null, attempts: current.attempts + 1 });
  return productionManifestSchema.parse({ ...next, status: "in_progress" });
}

export function advanceStage(manifest: ProductionManifest, stage: ProductionStage, result: { artifactPaths?: string[] } = {}): ProductionManifest {
  const current = manifest.productionStages[stage];
  if (current.status !== "running" && current.status !== "awaiting_approval") throw new Error(`Cannot complete ${stage} from ${current.status}`);
  let next = withStage(manifest, stage, { ...current, status: "completed", completedAt: new Date().toISOString(), artifactPaths: result.artifactPaths ?? current.artifactPaths });
  if (stage === "storyboard") {
    const approval = next.productionStages.user_approval;
    next = withStage(next, "user_approval", next.productionMode === "approval"
      ? { ...approval, status: "awaiting_approval" }
      : { ...approval, status: "skipped", completedAt: new Date().toISOString() });
    if (next.productionMode === "approval") next = productionManifestSchema.parse({ ...next, status: "awaiting_approval" });
  }
  if (stage === "final_delivery") next = productionManifestSchema.parse({ ...next, status: "completed", updatedAt: new Date().toISOString() });
  return next;
}

export function markStageFailed(manifest: ProductionManifest, stage: ProductionStage, errorCode: string): ProductionManifest {
  const current = manifest.productionStages[stage];
  if (current.status !== "running") throw new Error(`Cannot fail ${stage} from ${current.status}`);
  const next = withStage(manifest, stage, { ...current, status: "failed", errorCode: errorCode.slice(0, 120) });
  return productionManifestSchema.parse({ ...next, status: "failed" });
}

export function skipStage(manifest: ProductionManifest, stage: ProductionStage, reason: string, artifactPaths: string[] = []): ProductionManifest {
  const current = manifest.productionStages[stage];
  if (current.status !== "running") throw new Error(`Cannot skip ${stage} from ${current.status}`);
  return withStage(manifest, stage, {
    ...current, status: "skipped", completedAt: new Date().toISOString(), errorCode: null,
    skipReason: reason.slice(0, 160), artifactPaths,
  });
}

export function approveStage(manifest: ProductionManifest, stage: ProductionStage): ProductionManifest {
  const current = manifest.productionStages[stage];
  if (current.status !== "awaiting_approval") throw new Error(`Cannot approve ${stage}: stage is not awaiting approval`);
  const next = withStage(manifest, stage, { ...current, status: "completed", completedAt: new Date().toISOString(), errorCode: null });
  return productionManifestSchema.parse({ ...next, status: "in_progress" });
}

export function getResumePoint(manifest: ProductionManifest): ProductionStage | null {
  return PRODUCTION_STAGE_ORDER.find((stage) => !["completed", "skipped"].includes(manifest.productionStages[stage].status)) ?? null;
}

export function resetFromStage(manifest: ProductionManifest, stage: ProductionStage): ProductionManifest {
  const resetIndex = PRODUCTION_STAGE_ORDER.indexOf(stage);
  if (resetIndex < 1) throw new Error("The request stage cannot be regenerated");
  const productionStages = Object.fromEntries(PRODUCTION_STAGE_ORDER.map((candidate, index) => {
    const current = manifest.productionStages[candidate];
    if (index < resetIndex) return [candidate, current];
    return [candidate, {
      ...current, status: "pending" as const, startedAt: null, completedAt: null,
      artifactPaths: [], errorCode: null, skipReason: null, attempts: 0,
    }];
  })) as ProductionManifest["productionStages"];
  return productionManifestSchema.parse({
    ...manifest, status: "in_progress", updatedAt: new Date().toISOString(), outputPath: null, productionStages,
    shots: resetIndex <= PRODUCTION_STAGE_ORDER.indexOf("storyboard") ? [] : manifest.shots,
    assets: resetIndex <= PRODUCTION_STAGE_ORDER.indexOf("asset_generation") ? [] : manifest.assets.filter((asset) => asset.type !== "video"),
    modelsUsed: resetIndex <= PRODUCTION_STAGE_ORDER.indexOf("voiceover") ? manifest.modelsUsed.filter((model) => model.task !== "voiceover") : manifest.modelsUsed,
    qualityReports: resetIndex <= PRODUCTION_STAGE_ORDER.indexOf("shot_quality_control") ? [] : manifest.qualityReports.filter((report) => report.scope !== "final_video"),
  });
}

export function repairRecoverableSkips(manifest: ProductionManifest): ProductionManifest {
  const storyboard = manifest.productionStages.storyboard;
  if (storyboard.status === "failed" && storyboard.errorCode === "creative_quality_retry_limit_reached" && !manifest.recoveryFlags.includes("research_relevance_v2")) {
    const reset = resetFromStage(manifest, "research");
    return productionManifestSchema.parse({ ...reset, recoveryFlags: [...reset.recoveryFlags.filter((flag) => !flag.startsWith("creative_retry:")), "research_relevance_v2"] });
  }
  const voiceover = manifest.productionStages.voiceover;
  const assembly = manifest.productionStages.video_assembly;
  if (voiceover.status === "skipped" && voiceover.skipReason === "open_source_voice_model_not_configured" && assembly.status === "failed" && !manifest.recoveryFlags.includes("voiceover_flite_v1")) {
    return productionManifestSchema.parse({
      ...manifest, status: "in_progress", updatedAt: new Date().toISOString(), recoveryFlags: [...manifest.recoveryFlags, "voiceover_flite_v1"],
      productionStages: { ...manifest.productionStages, voiceover: { ...voiceover, status: "pending", startedAt: null, completedAt: null, artifactPaths: [], errorCode: null, skipReason: null, attempts: 0 } },
    });
  }
  const finalQc = manifest.productionStages.final_quality_control;
  if (assembly.status === "completed" && finalQc.status === "failed" && !manifest.recoveryFlags.includes("audio_padding_qc_v1")) {
    return productionManifestSchema.parse({
      ...manifest, status: "in_progress", updatedAt: new Date().toISOString(), recoveryFlags: [...manifest.recoveryFlags, "audio_padding_qc_v1"],
      productionStages: {
        ...manifest.productionStages,
        video_assembly: { ...assembly, status: "pending", startedAt: null, completedAt: null, artifactPaths: [], errorCode: null, attempts: 0 },
        final_quality_control: { ...finalQc, status: "pending", startedAt: null, completedAt: null, artifactPaths: [], errorCode: null, attempts: 0 },
      },
    });
  }
  return manifest;
}
