import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ArtifactStore } from "./artifact-store";
import { createLocalStageHandlers } from "./local-stages";
import { createProductionManifest } from "./manifest";
import { ReelPipeline } from "./pipeline";
import { ManifestProjectStore } from "./project-store";
import type { TopicResearch } from "./providers/topic-research";
import { PiperTtsProvider } from "./providers/piper-tts";
import { promisify } from "node:util";

const execute = promisify(execFile);

const sourcedResearch: TopicResearch = {
  topic: "How rain forms", summary: "Rain forms when water vapour cools and condenses into droplets that become heavy enough to fall.",
  sources: [{ title: "Rain", url: "https://en.wikipedia.org/wiki/Rain", extract: "Rain is liquid water in the form of droplets condensed from atmospheric water vapor." }],
  verifiedClaims: [], potentialAngles: ["A visual water journey"], recommendedAngle: "A visual water journey",
  confidence: "single_source", limitations: ["Requires human fact-checking."], researchedAt: new Date().toISOString(),
};

describe("local Reel Director pipeline", () => {
  it("finishes an autonomous task with a real validated MP4", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "anga-local-finish-"));
    const projects = new ManifestProjectStore(path.join(root, "projects"));
    const artifacts = new ArtifactStore(path.join(root, "artifacts"));
    const manifest = createProductionManifest({ ownerId: crypto.randomUUID(), title: "Rain in fifteen seconds", topic: "How rain forms",
      targetAudience: "Primary learners", targetDuration: 15, targetPlatform: "instagram", aspectRatio: "9:16",
      productionMode: "autonomous", computeBudgetGpuMinutes: 30 });
    await projects.save(manifest);
    const samplePath = path.join(root, "model-output.mp4");
    await execute("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=540x960:rate=24:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", samplePath]);
    const modelBytes = new Uint8Array(await readFile(samplePath));
    const checksum = createHash("sha256").update(modelBytes).digest("hex");
    const mediaWorker = {
      submit: async () => ({ jobId: "model-job", status: "queued" as const }),
      poll: async () => ({ jobId: "model-job", status: "succeeded" as const, progress: 1 as const, result: { checksum, bytes: modelBytes.byteLength, contentType: "video/mp4" } }),
      download: async () => modelBytes,
    };
    const handlers = createLocalStageHandlers({ researchProvider: { research: async () => sourcedResearch }, voiceProvider: new PiperTtsProvider({
      command: path.resolve(".venv-piper/bin/piper"), modelPath: path.resolve("data/models/piper/en_US-lessac-medium.onnx"), modelLicence: "CC0 voice; GPL-3.0 runtime",
    }), mediaWorker });
    const pipeline = new ReelPipeline(projects, artifacts, handlers);

    let current = manifest;
    for (let index = 0; index < 40 && current.status !== "completed"; index += 1) current = await pipeline.runNext(manifest.ownerId, manifest.projectId);

    expect(current.status).toBe("completed");
    expect(current.outputPath).toBe("delivery/final.mp4");
    expect(await artifacts.verify(current.ownerId, current.projectId, current.outputPath!)).toBe(true);
    expect(current.productionStages.gpu_preflight.status).toBe("completed");
    expect(current.productionStages.voiceover.status).toBe("completed");
    expect(current.qualityReports.at(-1)?.score).toBeGreaterThanOrEqual(75);
  }, 300_000);
});
