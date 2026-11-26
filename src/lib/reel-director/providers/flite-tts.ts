import "server-only";
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { ProductionManifest } from "../manifest";
import { ArtifactStore } from "../artifact-store";

const execute = promisify(execFile);

function escapeFilterPath(value: string) {
  return value.replaceAll("\\", "/").replaceAll(":", "\\:").replaceAll("'", "\\'");
}

export class FliteTtsProvider {
  readonly id = "cmu-flite-slt";
  readonly licence = "CMU permissive free-software licence; bundled SLT voice notices apply";
  constructor(private readonly ffmpeg = process.env.FFMPEG_PATH || "ffmpeg", private readonly voice = process.env.FLITE_VOICE || "slt") {}

  async synthesize(manifest: ProductionManifest, artifacts: ArtifactStore, text: string, outputArtifact: string) {
    const textArtifact = await artifacts.writeText(manifest.ownerId, manifest.projectId, "audio/narration.txt", text.replace(/\s+/g, " ").trim());
    const textPath = artifacts.resolve(manifest.ownerId, manifest.projectId, textArtifact.path);
    const output = artifacts.resolve(manifest.ownerId, manifest.projectId, outputArtifact);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    await execute(this.ffmpeg, ["-y", "-f", "lavfi", "-i", `flite=textfile='${escapeFilterPath(textPath)}':voice=${this.voice}`, "-ar", "48000", "-ac", "2", output], { timeout: 60_000, maxBuffer: 1_000_000 });
    return artifacts.describe(manifest.ownerId, manifest.projectId, outputArtifact);
  }
}
