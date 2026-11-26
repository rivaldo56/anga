import "server-only";
import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import type { ProductionManifest } from "../manifest";
import { ArtifactStore } from "../artifact-store";

export class PiperTtsProvider {
  readonly command: string;
  readonly modelPath?: string;
  readonly modelLicence?: string;

  constructor(config: { command?: string; modelPath?: string; modelLicence?: string } = {}) {
    this.command = config.command ?? process.env.PIPER_COMMAND ?? "piper";
    this.modelPath = config.modelPath ?? process.env.PIPER_MODEL_PATH;
    this.modelLicence = config.modelLicence ?? process.env.PIPER_VOICE_LICENSE;
  }

  isConfigured() { return Boolean(this.modelPath && this.modelLicence); }

  async synthesize(manifest: ProductionManifest, artifacts: ArtifactStore, text: string, outputArtifact: string) {
    if (!this.modelPath || !this.modelLicence) throw new Error("Piper voice model and licence are not configured");
    await access(this.modelPath);
    const output = artifacts.resolve(manifest.ownerId, manifest.projectId, outputArtifact);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    await new Promise<void>((resolve, reject) => {
      const child = spawn(this.command, ["--model", this.modelPath!, "--output_file", output, "--length-scale", "1.0", "--sentence-silence", "0.22", "--volume", "1.04"], { stdio: ["pipe", "ignore", "pipe"] });
      let errorOutput = "";
      child.stderr.on("data", (chunk) => { errorOutput += String(chunk).slice(0, 1000); });
      child.on("error", reject);
      child.on("close", (code) => code === 0 ? resolve() : reject(new Error(`Piper exited with ${code}: ${errorOutput}`)));
      child.stdin.end(text);
    });
    return artifacts.describe(manifest.ownerId, manifest.projectId, outputArtifact);
  }
}
