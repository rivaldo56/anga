import path from "node:path";

const REQUIRED_USES = ["transcription", "highlight-selection", "vertical-video"] as const;

export type RepurposeUse = (typeof REQUIRED_USES)[number];

export interface RepurposeConsent {
  childLikenessApproved: true;
  approvedBy: string;
  approvedAt: string;
  evidenceRef: string;
  permittedUses: readonly string[];
}

export interface RelativeHighlight {
  startSeconds: number;
  endSeconds: number;
  score: number;
  reason: string;
}

export interface Highlight extends RelativeHighlight {
  chunkId: string;
}

export interface TranscriptChunk {
  chunkId: string;
  startsAtSeconds: number;
  endsAtSeconds: number;
}

export interface CommandPlan {
  command: string;
  args: string[];
}

export interface ProcessResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface ProcessRunner {
  run(command: string, args: readonly string[]): Promise<ProcessResult>;
}

export interface HighlightSelectionInput {
  transcript: string;
  modelPurpose: "highlight-selection";
  targetClipSeconds: number;
  durationSeconds: number;
}

export interface OpenWeightHighlightModel {
  modelId?: string;
  selectHighlights(input: HighlightSelectionInput): Promise<readonly RelativeHighlight[]>;
}

interface BaseRepurposeInput {
  schoolId: string;
  sourceVideoPath: string;
  outputDirectory?: string;
  durationSeconds: number;
  targetClipSeconds: number;
  consent?: RepurposeConsent;
}

export interface BuildRepurposePlanInput extends BaseRepurposeInput {
  consent: RepurposeConsent;
  highlights: readonly Highlight[];
}

export interface RepurposeOutput {
  chunkId: string;
  startSeconds: number;
  endSeconds: number;
  score: number;
  reason: string;
  crop: CommandPlan;
  outputPath: string;
}

export interface RepurposePlan {
  schoolId: string;
  sourceVideoPath: string;
  consentEvidenceRef: string;
  transcription: CommandPlan;
  outputs: RepurposeOutput[];
  modelId?: string;
}

function requirePositiveNumber(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number`);
  }
}

function assertConsent(consent: RepurposeConsent | undefined): asserts consent is RepurposeConsent {
  if (!consent?.childLikenessApproved || !consent.approvedBy || !consent.approvedAt || !consent.evidenceRef) {
    throw new Error("Recorded child and likeness consent is required before processing");
  }

  for (const use of REQUIRED_USES) {
    if (!consent.permittedUses.includes(use)) {
      throw new Error(`Consent does not permit ${use}`);
    }
  }
}

function createTranscriptionPlan(sourceVideoPath: string): CommandPlan {
  return {
    command: "local-transcriber",
    args: ["--input", sourceVideoPath, "--format", "text"],
  };
}

export function toAbsoluteHighlights(
  chunk: TranscriptChunk,
  highlights: readonly RelativeHighlight[],
): Highlight[] {
  return highlights.map((highlight) => ({
    ...highlight,
    chunkId: chunk.chunkId,
    startSeconds: chunk.startsAtSeconds + highlight.startSeconds,
    endSeconds: Math.min(chunk.endsAtSeconds, chunk.startsAtSeconds + highlight.endSeconds),
  }));
}

function overlaps(first: Highlight, second: Highlight): boolean {
  return first.startSeconds < second.endSeconds && second.startSeconds < first.endSeconds;
}

export function deduplicateHighlights(highlights: readonly Highlight[]): Highlight[] {
  const byScore = [...highlights].sort(
    (first, second) => second.score - first.score || first.startSeconds - second.startSeconds,
  );
  const selected: Highlight[] = [];

  for (const candidate of byScore) {
    if (!selected.some((highlight) => overlaps(highlight, candidate))) {
      selected.push(candidate);
    }
  }

  return selected.sort((first, second) => first.startSeconds - second.startSeconds);
}

export function buildRepurposePlan(input: BuildRepurposePlanInput): RepurposePlan {
  assertConsent(input.consent);
  requirePositiveNumber(input.durationSeconds, "durationSeconds");
  requirePositiveNumber(input.targetClipSeconds, "targetClipSeconds");

  const outputDirectory = input.outputDirectory ?? path.join("exports", input.schoolId);
  const outputs = deduplicateHighlights(input.highlights).map((highlight, index) => {
    const startSeconds = Math.max(0, highlight.startSeconds);
    const endSeconds = Math.min(input.durationSeconds, highlight.endSeconds);
    const clipSeconds = Math.min(input.targetClipSeconds, endSeconds - startSeconds);

    if (!Number.isFinite(clipSeconds) || clipSeconds <= 0) {
      throw new Error("Highlight timestamps must describe a positive clip within the source video");
    }

    const outputPath = path.join(outputDirectory, `vertical-${index + 1}.mp4`);
    return {
      ...highlight,
      startSeconds,
      endSeconds: startSeconds + clipSeconds,
      outputPath,
      crop: {
        command: "ffmpeg",
        args: [
          "-i",
          input.sourceVideoPath,
          "-ss",
          String(startSeconds),
          "-t",
          String(clipSeconds),
          "-vf",
          "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920",
          "-c:a",
          "aac",
          outputPath,
        ],
      },
    };
  });

  return {
    schoolId: input.schoolId,
    sourceVideoPath: input.sourceVideoPath,
    consentEvidenceRef: input.consent.evidenceRef,
    transcription: createTranscriptionPlan(input.sourceVideoPath),
    outputs,
  };
}

export function createRepurposePipeline(dependencies: {
  runner: ProcessRunner;
  model: OpenWeightHighlightModel;
}) {
  return {
    async plan(input: BaseRepurposeInput): Promise<RepurposePlan> {
      assertConsent(input.consent);
      requirePositiveNumber(input.durationSeconds, "durationSeconds");
      requirePositiveNumber(input.targetClipSeconds, "targetClipSeconds");

      const transcription = createTranscriptionPlan(input.sourceVideoPath);
      const transcriptResult = await dependencies.runner.run(transcription.command, transcription.args);
      if (transcriptResult.exitCode !== 0) {
        throw new Error(`Local transcription failed with exit code ${transcriptResult.exitCode}`);
      }

      const relativeHighlights = await dependencies.model.selectHighlights({
        transcript: transcriptResult.stdout,
        modelPurpose: "highlight-selection",
        targetClipSeconds: input.targetClipSeconds,
        durationSeconds: input.durationSeconds,
      });
      const highlights = toAbsoluteHighlights(
        { chunkId: "source-1", startsAtSeconds: 0, endsAtSeconds: input.durationSeconds },
        relativeHighlights,
      );
      const result = buildRepurposePlan({ ...input, consent: input.consent, highlights });

      return { ...result, modelId: dependencies.model.modelId };
    },
  };
}
