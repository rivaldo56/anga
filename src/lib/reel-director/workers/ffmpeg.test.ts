import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ArtifactStore } from "../artifact-store";
import { createProductionManifest } from "../manifest";
import { FliteTtsProvider } from "../providers/flite-tts";
import { FfmpegWorker, renderTimeoutMs } from "./ffmpeg";

describe("FFmpeg render timeout", () => {
  it("scales beyond the old two-minute cutoff for 45 and 60 second reels", () => {
    expect(renderTimeoutMs(45)).toBeGreaterThan(120_000);
    expect(renderTimeoutMs(60)).toBeGreaterThanOrEqual(600_000);
  });

  it("keeps a safe minimum for short reels", () => {
    expect(renderTimeoutMs(5)).toBeGreaterThanOrEqual(120_000);
  });

  it("pads short narration so the rendered video reaches its target duration", async () => {
    const artifacts = new ArtifactStore(await mkdtemp(path.join(os.tmpdir(), "anga-ffmpeg-duration-")));
    const manifest = createProductionManifest({ ownerId: crypto.randomUUID(), title: "Rain", topic: "Rain", targetAudience: "Learners", targetDuration: 5,
      targetPlatform: "instagram", aspectRatio: "9:16", productionMode: "autonomous", computeBudgetGpuMinutes: 5 });
    await artifacts.writeText(manifest.ownerId, manifest.projectId, "captions/captions.srt", "1\n00:00:00,000 --> 00:00:02,500\nRain\n\n2\n00:00:02,500 --> 00:00:05,000\nClouds become heavy\n");
    await new FliteTtsProvider().synthesize(manifest, artifacts, "Rain.", "audio/voiceover.wav");
    const worker = new FfmpegWorker();
    await worker.render(manifest, artifacts, "captions/captions.srt", "render/final.mp4", "audio/voiceover.wav");
    const report = await worker.inspect(manifest, artifacts, "render/final.mp4");
    expect(report.valid).toBe(true);
    expect(report.duration).toBeGreaterThanOrEqual(4.75);
    expect(await worker.frameDifferenceScore(manifest, artifacts, "render/final.mp4")).toBe(0);
    expect(await worker.darkFrameRatio(manifest, artifacts, "render/final.mp4")).toBe(0);
  }, 30_000);

  it("fits a slightly long narration inside the hard timeline without cutting words", async () => {
    const artifacts = new ArtifactStore(await mkdtemp(path.join(os.tmpdir(), "anga-ffmpeg-fit-")));
    const manifest = createProductionManifest({ ownerId: crypto.randomUUID(), title: "Rain", topic: "Rain", targetAudience: "Learners", targetDuration: 5,
      targetPlatform: "instagram", aspectRatio: "9:16", productionMode: "autonomous", computeBudgetGpuMinutes: 5 });
    await new FliteTtsProvider().synthesize(manifest, artifacts, "Rain begins in the ocean. Warm sunlight lifts water into the air, where it cools into a cloud.", "audio/raw.wav");
    const worker = new FfmpegWorker();
    const result = await worker.fitNarrationToTimeline(manifest, artifacts, "audio/raw.wav", "audio/voiceover.wav");
    expect(result.originalDuration).toBeGreaterThan(result.fittedDuration);
    expect(result.fittedDuration).toBeLessThanOrEqual(4.6);
    expect(result.fittedDuration).toBeGreaterThanOrEqual(4.3);
  }, 30_000);
});
