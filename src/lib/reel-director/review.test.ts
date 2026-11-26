import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ArtifactStore } from "./artifact-store";
import { createProductionManifest } from "./manifest";
import { loadProductionReviews } from "./review";

describe("production review loader", () => {
  it("turns stored script and storyboard artifacts into readable review sections", async () => {
    const artifacts = new ArtifactStore(await mkdtemp(path.join(os.tmpdir(), "anga-review-")));
    const manifest = createProductionManifest({ ownerId: crypto.randomUUID(), title: "Rain", topic: "Rain", targetAudience: "Learners", targetDuration: 30, targetPlatform: "instagram", aspectRatio: "9:16", productionMode: "approval", computeBudgetGpuMinutes: 20 });
    await artifacts.writeJson(manifest.ownerId, manifest.projectId, "script/script.json", { narration: "Rain forms from condensed water vapour.", attribution: "Source: Rain", segments: [] });
    await artifacts.writeJson(manifest.ownerId, manifest.projectId, "storyboard/storyboard.json", { shots: [
      { sceneNumber: 1, durationSeconds: 8, narration: "Look up.", visualDescription: "Clouds gather" },
      { sceneNumber: 2, durationSeconds: 2.25, narration: "Drops fall.", visualDescription: "Rain starts" },
    ] });
    const reviews = await loadProductionReviews(manifest, artifacts);
    expect(reviews.script?.sections[0].body).toContain("condensed water vapour");
    expect(reviews.storyboard?.sections[0]).toMatchObject({ heading: "Scene 1 · 8s", body: expect.stringContaining("Clouds gather") });
    expect(reviews.storyboard?.sections[1]).toMatchObject({ heading: "Scene 2 · 2.3s", body: expect.stringContaining("Rain starts") });
  });
});
