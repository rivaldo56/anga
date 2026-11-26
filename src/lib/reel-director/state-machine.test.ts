import { describe, expect, it } from "vitest";
import { createProductionManifest, productionManifestSchema } from "./manifest";
import { advanceStage, approveStage, getResumePoint, markStageFailed, repairRecoverableSkips, resetFromStage, skipStage, startStage } from "./state-machine";

function manifest(mode: "approval" | "autonomous" = "approval") {
  return createProductionManifest({ ownerId: crypto.randomUUID(), title: "Rain reel", topic: "Rain", targetAudience: "Parents", targetDuration: 30, targetPlatform: "instagram", aspectRatio: "9:16", productionMode: mode, computeBudgetGpuMinutes: 20 });
}

describe("production state machine", () => {
  it("advances immutably and pauses at the user approval gate", () => {
    const original = manifest();
    const researching = startStage(original, "research");
    const researched = advanceStage(researching, "research", { artifactPaths: ["research.json"] });
    expect(original.productionStages.research.status).toBe("pending");
    expect(researched.productionStages.research.status).toBe("completed");

    let current = researched;
    for (const stage of ["content_strategy", "script", "creative_brief", "storyboard"] as const) {
      current = advanceStage(startStage(current, stage), stage);
    }
    expect(current.productionStages.user_approval.status).toBe("awaiting_approval");
    expect(getResumePoint(current)).toBe("user_approval");
  });

  it("resumes a failed stage without resetting completed work", () => {
    const researched = advanceStage(startStage(manifest("autonomous"), "research"), "research");
    const failed = markStageFailed(startStage(researched, "content_strategy"), "content_strategy", "provider_timeout");
    expect(getResumePoint(failed)).toBe("content_strategy");
    expect(failed.productionStages.research.status).toBe("completed");
  });

  it("rejects out-of-order work", () => {
    expect(() => startStage(manifest(), "script")).toThrow(/previous stage/i);
  });

  it("prevents two stages from running concurrently", () => {
    const researching = startStage(manifest(), "research");
    expect(() => startStage(researching, "content_strategy")).toThrow(/already running/i);
  });

  it("records approval once and resumes at GPU preflight", () => {
    let current = manifest();
    for (const stage of ["research", "content_strategy", "script", "creative_brief", "storyboard"] as const) current = advanceStage(startStage(current, stage), stage);
    const approved = approveStage(current, "user_approval");
    expect(approved.productionStages.user_approval.status).toBe("completed");
    expect(approved.status).toBe("in_progress");
    expect(getResumePoint(approved)).toBe("gpu_preflight");
    expect(() => approveStage(approved, "user_approval")).toThrow(/awaiting approval/i);
  });

  it("marks the project failed and restores it to in progress on retry", () => {
    const failed = markStageFailed(startStage(manifest(), "research"), "research", "provider_timeout");
    expect(failed.status).toBe("failed");
    expect(startStage(failed, "research").status).toBe("in_progress");
  });

  it("repairs the historical storyboard relevance retry loop once", () => {
    let current = manifest("autonomous");
    for (const stage of ["research", "content_strategy", "script", "creative_brief"] as const) current = advanceStage(startStage(current, stage), stage);
    current = markStageFailed(startStage(current, "storyboard"), "storyboard", "creative_quality_retry_limit_reached");
    current = productionManifestSchema.parse({ ...current, recoveryFlags: ["creative_retry:1:old", "creative_retry:2:old"] });
    const repaired = repairRecoverableSkips(current);
    expect(repaired.status).toBe("in_progress");
    expect(repaired.productionStages.research.status).toBe("pending");
    expect(repaired.recoveryFlags).toEqual(["research_relevance_v2"]);
  });

  it("records an explicit reason when an unsupported running stage is skipped", () => {
    const running = startStage(manifest(), "research");
    const skipped = skipStage(running, "research", "provider_not_configured");
    expect(skipped.productionStages.research).toMatchObject({ status: "skipped", skipReason: "provider_not_configured" });
  });

  it("reopens legacy skipped voiceover after assembly failed", () => {
    let current = manifest("autonomous");
    for (const stage of ["research", "content_strategy", "script", "creative_brief", "storyboard", "gpu_preflight", "asset_generation", "shot_quality_control", "regeneration"] as const) {
      current = stage === "gpu_preflight" || stage === "regeneration"
        ? skipStage(startStage(current, stage), stage, stage === "gpu_preflight" ? "cpu_template_route_does_not_require_gpu" : "shot_qc_passed_no_regeneration_needed")
        : advanceStage(startStage(current, stage), stage);
    }
    current = skipStage(startStage(current, "voiceover"), "voiceover", "open_source_voice_model_not_configured");
    current = advanceStage(startStage(current, "subtitles"), "subtitles");
    current = markStageFailed(startStage(current, "video_assembly"), "video_assembly", "stage_execution_failed");
    const repaired = repairRecoverableSkips(current);
    expect(repaired.status).toBe("in_progress");
    expect(repaired.productionStages.voiceover).toMatchObject({ status: "pending", skipReason: null });
    expect(getResumePoint(repaired)).toBe("voiceover");
  });

  it("reopens assembly once after the historical short-audio QC failure", () => {
    let current = manifest("autonomous");
    for (const stage of ["research", "content_strategy", "script", "creative_brief", "storyboard", "gpu_preflight", "asset_generation", "shot_quality_control", "regeneration", "voiceover", "subtitles", "video_assembly"] as const) {
      current = stage === "gpu_preflight" || stage === "regeneration"
        ? skipStage(startStage(current, stage), stage, "not_required")
        : advanceStage(startStage(current, stage), stage);
    }
    current = markStageFailed(startStage(current, "final_quality_control"), "final_quality_control", "stage_execution_failed");
    const repaired = repairRecoverableSkips(current);
    expect(repaired.productionStages.video_assembly.status).toBe("pending");
    expect(repaired.productionStages.final_quality_control.status).toBe("pending");
    expect(repaired.recoveryFlags).toContain("audio_padding_qc_v1");
  });

  it("resets voiceover and downstream delivery while preserving approved planning", () => {
    let current = manifest("autonomous");
    for (const stage of ["research", "content_strategy", "script", "creative_brief", "storyboard", "gpu_preflight", "asset_generation", "shot_quality_control", "regeneration", "voiceover", "subtitles", "video_assembly", "final_quality_control", "final_delivery"] as const) {
      current = stage === "gpu_preflight" || stage === "regeneration"
        ? skipStage(startStage(current, stage), stage, "not_required")
        : advanceStage(startStage(current, stage), stage);
    }
    current = productionManifestSchema.parse({ ...current, assets: [
      { id: "scene-1", type: "scene_svg", path: "assets/scene-1.svg", checksum: "abc" },
      { id: "video-1", type: "video", path: "render/final.mp4", checksum: "def" },
    ] });
    const reset = resetFromStage(current, "voiceover");
    expect(reset.status).toBe("in_progress");
    expect(reset.outputPath).toBeNull();
    expect(reset.productionStages.storyboard.status).toBe("completed");
    expect(reset.productionStages.voiceover.status).toBe("pending");
    expect(reset.productionStages.final_delivery.status).toBe("pending");
    expect(reset.assets.map((asset) => asset.type)).toEqual(["scene_svg"]);
    expect(getResumePoint(reset)).toBe("voiceover");
  });
});
