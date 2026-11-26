import { describe, expect, it, vi } from "vitest";

import {
  buildRepurposePlan,
  createRepurposePipeline,
  deduplicateHighlights,
  toAbsoluteHighlights,
  type OpenWeightHighlightModel,
  type ProcessRunner,
} from "./index";

const consent = {
  childLikenessApproved: true as const,
  approvedBy: "school-admin-42",
  approvedAt: "2026-11-24T08:00:00.000Z",
  evidenceRef: "consent-register/assembly-2026-11-21",
  permittedUses: ["transcription", "highlight-selection", "vertical-video"] as const,
};

describe("school-video repurposing consent", () => {
  it("rejects processing without recorded child/likeness consent", async () => {
    const runner: ProcessRunner = { run: vi.fn() };
    const model: OpenWeightHighlightModel = { selectHighlights: vi.fn() };
    const pipeline = createRepurposePipeline({ runner, model });

    await expect(
      pipeline.plan({
        schoolId: "school-1",
        sourceVideoPath: "/media/assembly.mp4",
        durationSeconds: 90,
        targetClipSeconds: 30,
      }),
    ).rejects.toThrow("child and likeness consent");

    expect(runner.run).not.toHaveBeenCalled();
    expect(model.selectHighlights).not.toHaveBeenCalled();
  });

  it("requires every processing use to be permitted", async () => {
    const pipeline = createRepurposePipeline({
      runner: { run: vi.fn() },
      model: { selectHighlights: vi.fn() },
    });

    await expect(
      pipeline.plan({
        schoolId: "school-1",
        sourceVideoPath: "/media/assembly.mp4",
        durationSeconds: 90,
        targetClipSeconds: 30,
        consent: { ...consent, permittedUses: ["transcription"] },
      }),
    ).rejects.toThrow("highlight-selection");
  });
});

describe("absolute highlight timestamps", () => {
  it("adds the chunk offset before candidates are combined", () => {
    expect(
      toAbsoluteHighlights(
        { chunkId: "chunk-2", startsAtSeconds: 120, endsAtSeconds: 180 },
        [{ startSeconds: 4.5, endSeconds: 19, score: 0.91, reason: "Clear demonstration" }],
      ),
    ).toEqual([
      {
        chunkId: "chunk-2",
        startSeconds: 124.5,
        endSeconds: 139,
        score: 0.91,
        reason: "Clear demonstration",
      },
    ]);
  });

  it("deduplicates overlapping candidates on the absolute timeline", () => {
    const result = deduplicateHighlights([
      { chunkId: "a", startSeconds: 55, endSeconds: 70, score: 0.8, reason: "A" },
      { chunkId: "b", startSeconds: 58, endSeconds: 72, score: 0.95, reason: "B" },
      { chunkId: "c", startSeconds: 90, endSeconds: 104, score: 0.7, reason: "C" },
    ]);

    expect(result).toEqual([
      { chunkId: "b", startSeconds: 58, endSeconds: 72, score: 0.95, reason: "B" },
      { chunkId: "c", startSeconds: 90, endSeconds: 104, score: 0.7, reason: "C" },
    ]);
  });
});

describe("repurpose output plan", () => {
  it("builds local transcription and crop commands without executing them", () => {
    const plan = buildRepurposePlan({
      schoolId: "school-1",
      sourceVideoPath: "/media/assembly.mp4",
      durationSeconds: 90,
      targetClipSeconds: 30,
      consent,
      highlights: [
        { chunkId: "chunk-1", startSeconds: 12, endSeconds: 37, score: 0.9, reason: "Strong moment" },
      ],
      outputDirectory: "/exports/school-1",
    });

    expect(plan.transcription.command).toBe("local-transcriber");
    expect(plan.transcription.args).toContain("/media/assembly.mp4");
    expect(plan.outputs[0]?.crop.command).toBe("ffmpeg");
    expect(plan.outputs[0]?.crop.args).toEqual(
      expect.arrayContaining(["-ss", "12", "-t", "25", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920"]),
    );
    expect(plan.consentEvidenceRef).toBe(consent.evidenceRef);
  });

  it("uses the injected command runner and open-weight highlighter", async () => {
    const run = vi.fn().mockResolvedValue({ stdout: "transcript", stderr: "", exitCode: 0 });
    const selectHighlights = vi.fn().mockResolvedValue([
      { startSeconds: 2, endSeconds: 17, score: 0.88, reason: "A complete thought" },
    ]);
    const pipeline = createRepurposePipeline({
      runner: { run },
      model: { modelId: "local/instruct-model", selectHighlights },
    });

    const result = await pipeline.plan({
      schoolId: "school-1",
      sourceVideoPath: "/media/assembly.mp4",
      outputDirectory: "/exports/school-1",
      durationSeconds: 45,
      targetClipSeconds: 20,
      consent,
    });

    expect(run).toHaveBeenCalledTimes(1);
    expect(selectHighlights).toHaveBeenCalledWith(
      expect.objectContaining({ transcript: "transcript", modelPurpose: "highlight-selection" }),
    );
    expect(result.modelId).toBe("local/instruct-model");
    expect(result.outputs[0]?.startSeconds).toBe(2);
  });
});
