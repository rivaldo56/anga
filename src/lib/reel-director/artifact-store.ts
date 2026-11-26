import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeId(value: string, label: string) {
  if (!UUID_PATTERN.test(value)) throw new Error(`Invalid ${label}`);
  return value;
}

function safeRelativePath(value: string) {
  const normalized = value.replaceAll("\\", "/");
  if (!normalized || path.posix.isAbsolute(normalized) || normalized.split("/").some((part) => part === ".." || part === "")) {
    throw new Error("Invalid artifact path");
  }
  return normalized;
}

export type StoredArtifact = { path: string; checksum: string; bytes: number };

export class ArtifactStore {
  constructor(private readonly baseDirectory = process.env.REEL_ARTIFACTS_DIR || path.join(process.cwd(), "data", "reel-artifacts")) {}

  projectDirectory(ownerId: string, projectId: string) {
    return path.join(this.baseDirectory, safeId(ownerId, "owner ID"), safeId(projectId, "project ID"));
  }

  resolve(ownerId: string, projectId: string, artifactPath: string) {
    return path.join(this.projectDirectory(ownerId, projectId), safeRelativePath(artifactPath));
  }

  async writeText(ownerId: string, projectId: string, artifactPath: string, content: string): Promise<StoredArtifact> {
    const relative = safeRelativePath(artifactPath);
    const destination = this.resolve(ownerId, projectId, relative);
    await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
    const temporary = `${destination}.${crypto.randomUUID()}.tmp`;
    await writeFile(temporary, content, { encoding: "utf8", mode: 0o600 });
    await rename(temporary, destination);
    const bytes = Buffer.byteLength(content);
    return { path: relative, checksum: createHash("sha256").update(content).digest("hex"), bytes };
  }

  async writeBytes(ownerId: string, projectId: string, artifactPath: string, content: Uint8Array): Promise<StoredArtifact> {
    const relative = safeRelativePath(artifactPath);
    const destination = this.resolve(ownerId, projectId, relative);
    await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
    const temporary = `${destination}.${crypto.randomUUID()}.tmp`;
    await writeFile(temporary, content, { mode: 0o600 });
    await rename(temporary, destination);
    return { path: relative, checksum: createHash("sha256").update(content).digest("hex"), bytes: content.byteLength };
  }

  writeJson(ownerId: string, projectId: string, artifactPath: string, value: unknown) {
    return this.writeText(ownerId, projectId, artifactPath, `${JSON.stringify(value, null, 2)}\n`);
  }

  async describe(ownerId: string, projectId: string, artifactPath: string): Promise<StoredArtifact> {
    const relative = safeRelativePath(artifactPath);
    const content = await readFile(this.resolve(ownerId, projectId, relative));
    return { path: relative, checksum: createHash("sha256").update(content).digest("hex"), bytes: content.byteLength };
  }

  async readText(ownerId: string, projectId: string, artifactPath: string) {
    return readFile(this.resolve(ownerId, projectId, safeRelativePath(artifactPath)), "utf8");
  }

  async readBytes(ownerId: string, projectId: string, artifactPath: string) {
    return readFile(this.resolve(ownerId, projectId, safeRelativePath(artifactPath)));
  }

  async readJson<T>(ownerId: string, projectId: string, artifactPath: string): Promise<T> {
    return JSON.parse(await this.readText(ownerId, projectId, artifactPath)) as T;
  }

  async verify(ownerId: string, projectId: string, artifactPath: string, expectedChecksum?: string): Promise<boolean> {
    try {
      const artifact = await this.describe(ownerId, projectId, artifactPath);
      return artifact.bytes > 0 && (!expectedChecksum || artifact.checksum === expectedChecksum);
    } catch {
      return false;
    }
  }

  async exists(ownerId: string, projectId: string, artifactPath: string) {
    try { return (await stat(this.resolve(ownerId, projectId, artifactPath))).isFile(); }
    catch { return false; }
  }
}
