import "server-only";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { productionManifestSchema, type ProductionManifest } from "./manifest";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function safeId(value: string, label: string) {
  if (!UUID_PATTERN.test(value)) throw new Error(`Invalid ${label}`);
  return value;
}

export class ManifestProjectStore {
  constructor(private readonly baseDirectory = process.env.REEL_PROJECTS_DIR || path.join(process.cwd(), "data", "reel-projects")) {}
  private ownerDirectory(ownerId: string) { return path.join(this.baseDirectory, safeId(ownerId, "owner ID")); }
  private manifestPath(ownerId: string, projectId: string) { return path.join(this.ownerDirectory(ownerId), `${safeId(projectId, "project ID")}.json`); }

  async save(manifestInput: ProductionManifest): Promise<void> {
    const manifest = productionManifestSchema.parse(manifestInput);
    const directory = this.ownerDirectory(manifest.ownerId);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const destination = this.manifestPath(manifest.ownerId, manifest.projectId);
    const temporary = `${destination}.${crypto.randomUUID()}.tmp`;
    await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    await rename(temporary, destination);
  }

  async get(ownerId: string, projectId: string): Promise<ProductionManifest | null> {
    try { return productionManifestSchema.parse(JSON.parse(await readFile(this.manifestPath(ownerId, projectId), "utf8"))); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; }
  }

  async list(ownerId: string): Promise<ProductionManifest[]> {
    const directory = this.ownerDirectory(ownerId);
    try {
      const files = (await readdir(directory)).filter((file) => UUID_PATTERN.test(file.replace(/\.json$/, "")) && file.endsWith(".json"));
      const manifests = await Promise.all(files.map((file) => this.get(ownerId, file.slice(0, -5))));
      return manifests.filter((item): item is ProductionManifest => item !== null).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return []; throw error; }
  }

  async withLock<T>(ownerId: string, projectId: string, operation: () => Promise<T>): Promise<T> {
    const lockPath = `${this.manifestPath(ownerId, projectId)}.lock`;
    try {
      await mkdir(lockPath, { mode: 0o700 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error("Project is already running");
      throw error;
    }
    try { return await operation(); }
    finally { await rm(lockPath, { recursive: true, force: true }); }
  }
}
