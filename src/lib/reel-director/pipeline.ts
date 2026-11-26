import "server-only";
import { ArtifactStore } from "./artifact-store";
import { productionManifestSchema, type ProductionManifest, type ProductionStage } from "./manifest";
import { ManifestProjectStore } from "./project-store";
import { advanceStage, getResumePoint, markStageFailed, repairRecoverableSkips, resetFromStage, skipStage, startStage } from "./state-machine";

export type StageResult = { artifactPaths: string[]; manifest?: ProductionManifest; skipReason?: string; restartFrom?: ProductionStage; restartReason?: string };
export type StageHandlerContext = { stage: ProductionStage; manifest: ProductionManifest; artifactStore: ArtifactStore };
export type StageHandler = (context: StageHandlerContext) => Promise<StageResult>;
export type StageHandlers = Partial<Record<ProductionStage, StageHandler>>;

function assertWithinBudget(manifest: ProductionManifest) {
  const { computeBudget: budget, resourceUsage: usage } = manifest;
  const exceeded = [
    usage.gpuMinutes >= budget.maxGpuMinutes && "gpu_minutes",
    usage.textTokens >= budget.maxTextTokens && "text_tokens",
    usage.generatedVideoSeconds >= budget.maxGeneratedVideoSeconds && "generated_video_seconds",
    usage.storageBytes >= budget.maxStorageBytes && "storage_bytes",
    usage.costUsd >= budget.maxCostUsd && "cost_usd",
  ].find(Boolean);
  if (exceeded) throw new Error(`Production budget exhausted: ${exceeded}`);
}

export class ReelPipeline {
  constructor(private readonly projects: ManifestProjectStore, private readonly artifacts: ArtifactStore, private readonly handlers: StageHandlers) {}

  async runNext(ownerId: string, projectId: string): Promise<ProductionManifest> {
    return this.projects.withLock(ownerId, projectId, async () => {
      const loaded = await this.projects.get(ownerId, projectId);
      if (!loaded) throw new Error("Project not found");
      const current = repairRecoverableSkips(loaded);
      if (current !== loaded) await this.projects.save(current);
      const stage = getResumePoint(current);
      if (!stage || current.status === "completed" || current.status === "awaiting_approval" || current.productionStages[stage].status === "awaiting_approval") return current;
      const handler = this.handlers[stage];
      if (!handler) {
        const running = startStage(current, stage);
        const failed = markStageFailed(running, stage, "stage_handler_unavailable");
        await this.projects.save(failed);
        return failed;
      }
      if (current.productionStages[stage].attempts >= current.computeBudget.maxShotRetries + 1) return current;
      try {
        assertWithinBudget(current);
      } catch {
        const running = startStage(current, stage);
        const failed = markStageFailed(running, stage, "production_budget_exhausted");
        await this.projects.save(failed);
        return failed;
      }
      const running = startStage(current, stage);
      await this.projects.save(running);
      try {
        const result = await handler({ stage, manifest: running, artifactStore: this.artifacts });
        for (const artifactPath of result.artifactPaths) {
          if (!(await this.artifacts.verify(ownerId, projectId, artifactPath))) throw new Error("Artifact validation failed");
        }
        const base = result.manifest ?? running;
        if (result.restartFrom) {
          const retryNumber = base.recoveryFlags.filter((flag) => flag.startsWith("creative_retry:")).length + 1;
          if (retryNumber > base.computeBudget.maxShotRetries) throw new Error("Creative quality retry limit reached");
          const reset = resetFromStage(base, result.restartFrom);
          const restarted = productionManifestSchema.parse({ ...reset, recoveryFlags: [...reset.recoveryFlags, `creative_retry:${retryNumber}:${result.restartReason ?? "quality_gate"}`] });
          await this.projects.save(restarted);
          return restarted;
        }
        const completed = result.skipReason
          ? skipStage(base, stage, result.skipReason, result.artifactPaths)
          : advanceStage(base, stage, { artifactPaths: result.artifactPaths });
        await this.projects.save(completed);
        return completed;
      } catch (error) {
        console.error("Reel stage failed", { projectId, stage, error: error instanceof Error ? error.message : "unknown" });
        const message = error instanceof Error ? error.message : "";
        const errorCode = message === "Creative quality retry limit reached"
          ? "creative_quality_retry_limit_reached"
          : /quota|gpu quota|zero.?gpu.*limit/i.test(message)
            ? "media_worker_quota_exhausted"
            : /visual qc worker/i.test(message)
              ? "visual_qc_worker_failed"
              : "stage_execution_failed";
        const failed = markStageFailed(running, stage, errorCode);
        await this.projects.save(failed);
        return failed;
      }
    });
  }
}
