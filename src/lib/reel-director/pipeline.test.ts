import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createProductionManifest } from "./manifest";
import { ManifestProjectStore } from "./project-store";
import { ArtifactStore } from "./artifact-store";
import { ReelPipeline, type StageHandler } from "./pipeline";
import { advanceStage, approveStage, startStage } from "./state-machine";

function project(mode: "approval" | "autonomous" = "autonomous") {
  return createProductionManifest({
    ownerId: crypto.randomUUID(), title: "Rain in one minute", topic: "How rain forms",
    targetAudience: "Primary school learners", targetDuration: 10, targetPlatform: "instagram",
    aspectRatio: "9:16", productionMode: mode, computeBudgetGpuMinutes: 30,
  });
}

describe("ReelPipeline", () => {
  it("checkpoints running before completing a stage with verified artifacts", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "anga-pipeline-"));
    const projects = new ManifestProjectStore(path.join(root, "projects"));
    const artifacts = new ArtifactStore(path.join(root, "artifacts"));
    const manifest = project();
    await projects.save(manifest);
    const observed: string[] = [];
    const handler: StageHandler = async ({ manifest: running, artifactStore }) => {
      observed.push(running.productionStages.research.status);
      const artifact = await artifactStore.writeJson(running.ownerId, running.projectId, "research/research.json", { sourced: true });
      return { artifactPaths: [artifact.path] };
    };
    const pipeline = new ReelPipeline(projects, artifacts, { research: handler });

    const result = await pipeline.runNext(manifest.ownerId, manifest.projectId);

    expect(observed).toEqual(["running"]);
    expect(result.productionStages.research.status).toBe("completed");
    expect(await artifacts.verify(manifest.ownerId, manifest.projectId, result.productionStages.research.artifactPaths[0])).toBe(true);
  });

  it("persists a safe failure and retries without changing completed artifacts", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "anga-retry-"));
    const projects = new ManifestProjectStore(path.join(root, "projects"));
    const artifacts = new ArtifactStore(path.join(root, "artifacts"));
    const manifest = project();
    await projects.save(manifest);
    let calls = 0;
    const handler: StageHandler = async ({ manifest: running, artifactStore }) => {
      calls += 1;
      if (calls === 1) throw new Error("secret provider detail");
      const artifact = await artifactStore.writeText(running.ownerId, running.projectId, "research/research.json", "ok");
      return { artifactPaths: [artifact.path] };
    };
    const pipeline = new ReelPipeline(projects, artifacts, { research: handler });

    const failed = await pipeline.runNext(manifest.ownerId, manifest.projectId);
    expect(failed.productionStages.research).toMatchObject({ status: "failed", errorCode: "stage_execution_failed" });
    const completed = await pipeline.runNext(manifest.ownerId, manifest.projectId);
    expect(completed.productionStages.research.status).toBe("completed");
    expect(completed.productionStages.research.attempts).toBe(2);
  });

  it("stops approval projects at the approval gate", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "anga-approval-"));
    const projects = new ManifestProjectStore(path.join(root, "projects"));
    const artifacts = new ArtifactStore(path.join(root, "artifacts"));
    const manifest = project("approval");
    await projects.save(manifest);
    const handler: StageHandler = async ({ stage, manifest: running, artifactStore }) => {
      const artifact = await artifactStore.writeText(running.ownerId, running.projectId, `${stage}/${stage}.json`, stage);
      return { artifactPaths: [artifact.path] };
    };
    const handlers = Object.fromEntries(["research", "content_strategy", "script", "creative_brief", "storyboard"].map((stage) => [stage, handler]));
    const pipeline = new ReelPipeline(projects, artifacts, handlers);

    let current = manifest;
    for (let index = 0; index < 5; index += 1) current = await pipeline.runNext(manifest.ownerId, manifest.projectId);

    expect(current.status).toBe("awaiting_approval");
    expect(current.productionStages.user_approval.status).toBe("awaiting_approval");
    await expect(pipeline.runNext(manifest.ownerId, manifest.projectId)).resolves.toMatchObject({ status: "awaiting_approval" });
  });

  it("does not execute an unknown stage handler", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "anga-missing-handler-"));
    const projects = new ManifestProjectStore(path.join(root, "projects"));
    const artifacts = new ArtifactStore(path.join(root, "artifacts"));
    const manifest = project();
    await projects.save(manifest);

    const result = await new ReelPipeline(projects, artifacts, {}).runNext(manifest.ownerId, manifest.projectId);

    expect(result.productionStages.research).toMatchObject({ status: "failed", errorCode: "stage_handler_unavailable" });
  });

  it("stops before provider work when a production budget is exhausted", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "anga-budget-"));
    const projects = new ManifestProjectStore(path.join(root, "projects"));
    const artifacts = new ArtifactStore(path.join(root, "artifacts"));
    const base = project();
    const manifest = {
      ...base,
      resourceUsage: { ...base.resourceUsage, textTokens: base.computeBudget.maxTextTokens },
    };
    await projects.save(manifest);
    let called = false;
    const pipeline = new ReelPipeline(projects, artifacts, { research: async () => { called = true; return { artifactPaths: [] }; } });

    const result = await pipeline.runNext(manifest.ownerId, manifest.projectId);

    expect(called).toBe(false);
    expect(result.productionStages.research).toMatchObject({ status: "failed", errorCode: "production_budget_exhausted" });
  });

  it("does not send an approved production back through approval during automatic creative retries", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "anga-approved-retry-"));
    const projects = new ManifestProjectStore(path.join(root, "projects"));
    const artifacts = new ArtifactStore(path.join(root, "artifacts"));
    let manifest = project("approval");
    for (const stage of ["research", "content_strategy", "script", "creative_brief", "storyboard"] as const) manifest = advanceStage(startStage(manifest, stage), stage);
    manifest = approveStage(manifest, "user_approval");
    for (const stage of ["gpu_preflight", "asset_generation", "shot_quality_control", "regeneration", "voiceover", "subtitles", "video_assembly"] as const) manifest = advanceStage(startStage(manifest, stage), stage);
    await projects.save(manifest);
    const handler: StageHandler = async ({ manifest: running, artifactStore }) => {
      const artifact = await artifactStore.writeText(running.ownerId, running.projectId, "quality/final-qc.json", "retry");
      return { artifactPaths: [artifact.path], restartFrom: "asset_generation", restartReason: "creative quality" };
    };

    const result = await new ReelPipeline(projects, artifacts, { final_quality_control: handler }).runNext(manifest.ownerId, manifest.projectId);

    expect(result.productionStages.user_approval.status).toBe("completed");
    expect(result.productionStages.asset_generation.status).toBe("pending");
    expect(result.productionStages.script.status).toBe("completed");
    expect(result.status).toBe("in_progress");
  });
});
