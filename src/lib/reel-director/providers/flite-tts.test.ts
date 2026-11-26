import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ArtifactStore } from "../artifact-store";
import { createProductionManifest } from "../manifest";
import { FliteTtsProvider } from "./flite-tts";

describe("FliteTtsProvider", () => {
  it("generates a non-empty open-source WAV narration", async () => {
    const artifacts = new ArtifactStore(await mkdtemp(path.join(os.tmpdir(), "anga-flite-")));
    const manifest = createProductionManifest({ ownerId: crypto.randomUUID(), title: "Rain", topic: "Rain", targetAudience: "Learners", targetDuration: 5,
      targetPlatform: "instagram", aspectRatio: "9:16", productionMode: "autonomous", computeBudgetGpuMinutes: 5 });
    const result = await new FliteTtsProvider().synthesize(manifest, artifacts, "Rain begins with water in the air.", "audio/voiceover.wav");
    expect(result.bytes).toBeGreaterThan(1000);
    expect(await artifacts.verify(manifest.ownerId, manifest.projectId, result.path)).toBe(true);
  }, 15_000);
});
