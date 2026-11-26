import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ArtifactStore } from "./artifact-store";

describe("ArtifactStore", () => {
  it("writes and verifies project-confined artifacts", async () => {
    const store = new ArtifactStore(await mkdtemp(path.join(os.tmpdir(), "anga-artifacts-")));
    const ownerId = crypto.randomUUID();
    const projectId = crypto.randomUUID();
    const artifact = await store.writeText(ownerId, projectId, "research/result.json", "evidence");
    expect(artifact.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(await store.verify(ownerId, projectId, artifact.path)).toBe(true);
  });

  it("rejects traversal and absolute paths", async () => {
    const store = new ArtifactStore(await mkdtemp(path.join(os.tmpdir(), "anga-artifacts-")));
    const ownerId = crypto.randomUUID();
    const projectId = crypto.randomUUID();
    await expect(store.writeText(ownerId, projectId, "../escape.txt", "no")).rejects.toThrow(/artifact path/i);
    await expect(store.writeText(ownerId, projectId, "/tmp/escape.txt", "no")).rejects.toThrow(/artifact path/i);
  });
});
