import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";

const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/, "Expected a lowercase SHA-256 checksum");
const identifierSchema = z.string().trim().min(1).max(200).regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/);
const jobIdSchema = z.string().trim().min(1).max(200).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/);

export const openMediaJobRequestSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(200).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/),
  modelId: identifierSchema,
  revision: identifierSchema,
  prompt: z.string().trim().min(1).max(20_000),
  seed: z.number().int().nonnegative().max(0xffff_ffff),
  inputs: z.array(z.object({ name: identifierSchema, checksum: sha256Schema }).strict()).max(32),
  inputImage: z.object({ contentType: z.enum(["image/png", "image/jpeg", "image/webp"]), dataBase64: z.string().max(14_000_000), checksum: sha256Schema }).strict().optional(),
  budget: z.object({
    maxGpuSeconds: z.number().int().positive().max(86_400),
    maxOutputBytes: z.number().int().positive().max(10_000_000_000),
  }).strict(),
}).strict();

export const openMediaResultSchema = z.object({
  checksum: sha256Schema,
  bytes: z.number().int().nonnegative().max(10_000_000_000),
  contentType: z.string().trim().min(1).max(200).regex(/^[\w.+-]+\/[\w.+-]+(?:; ?[\w.+-]+=[\w.+-]+)*$/),
}).strict();

const statusSchema = z.discriminatedUnion("status", [
  z.object({ jobId: jobIdSchema, status: z.literal("queued") }).strict(),
  z.object({ jobId: jobIdSchema, status: z.literal("running"), progress: z.number().min(0).max(1) }).strict(),
  z.object({ jobId: jobIdSchema, status: z.literal("succeeded"), progress: z.literal(1), result: openMediaResultSchema }).strict(),
  z.object({ jobId: jobIdSchema, status: z.literal("failed"), error: z.object({ code: identifierSchema, message: z.string().trim().min(1).max(2_000) }).strict() }).strict(),
  z.object({ jobId: jobIdSchema, status: z.literal("cancelled") }).strict(),
]);

const submitResponseSchema = z.discriminatedUnion("status", [
  z.object({ jobId: jobIdSchema, status: z.literal("queued") }).strict(),
  z.object({ jobId: jobIdSchema, status: z.literal("running") }).strict(),
]);
const cancellationSchema = z.object({ jobId: jobIdSchema, status: z.literal("cancelled") }).strict();

export type OpenMediaJobRequest = z.infer<typeof openMediaJobRequestSchema>;
export type OpenMediaResult = z.infer<typeof openMediaResultSchema>;
export type OpenMediaJobStatus = z.infer<typeof statusSchema>;

type Fetch = typeof globalThis.fetch;
type Options = {
  baseUrl: string;
  token?: string;
  fetch?: Fetch;
  requestTimeoutMs?: number;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  sleep?: (milliseconds: number) => Promise<void>;
};

export class OpenMediaWorkerError extends Error {
  constructor(message: string, readonly code: "invalid_input" | "invalid_response" | "http_error" | "timeout" | "job_failed" | "poll_limit" | "integrity_error", options?: ErrorOptions) {
    super(message, options);
    this.name = "OpenMediaWorkerError";
  }
}

export class OpenMediaWorker {
  private readonly baseUrl: URL;
  private readonly fetch: Fetch;
  private readonly requestTimeoutMs: number;
  private readonly pollIntervalMs: number;
  private readonly maxPollAttempts: number;
  private readonly sleep: (milliseconds: number) => Promise<void>;

  constructor(private readonly options: Options) {
    this.baseUrl = new URL(options.baseUrl);
    if (!(["http:", "https:"] as string[]).includes(this.baseUrl.protocol) || this.baseUrl.username || this.baseUrl.password) {
      throw new OpenMediaWorkerError("Worker base URL must be an HTTP(S) URL without embedded credentials", "invalid_input");
    }
    this.fetch = options.fetch ?? globalThis.fetch;
    this.requestTimeoutMs = positiveInteger(options.requestTimeoutMs ?? 30_000, "requestTimeoutMs");
    this.pollIntervalMs = positiveInteger(options.pollIntervalMs ?? 2_000, "pollIntervalMs");
    this.maxPollAttempts = positiveInteger(options.maxPollAttempts ?? 150, "maxPollAttempts");
    this.sleep = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
  }

  async submit(raw: OpenMediaJobRequest) {
    const input = parse(openMediaJobRequestSchema, raw, "Invalid job request", "invalid_input");
    const { idempotencyKey, ...payload } = input;
    return this.requestJson("v1/jobs", submitResponseSchema, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify(payload),
    });
  }

  async poll(rawJobId: string, options: { maxAttempts?: number } = {}): Promise<Extract<OpenMediaJobStatus, { status: "succeeded" }>> {
    const jobId = parse(jobIdSchema, rawJobId, "Invalid job ID", "invalid_input");
    const attempts = positiveInteger(options.maxAttempts ?? this.maxPollAttempts, "maxAttempts");
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const status = await this.requestJson(`v1/jobs/${encodeURIComponent(jobId)}`, statusSchema, { method: "GET" });
      if (status.status === "succeeded") return status;
      if (status.status === "failed") throw new OpenMediaWorkerError(`Media job failed (${status.error.code}): ${status.error.message}`, "job_failed");
      if (status.status === "cancelled") throw new OpenMediaWorkerError("Media job was cancelled", "job_failed");
      if (attempt < attempts) await this.sleep(this.pollIntervalMs);
    }
    throw new OpenMediaWorkerError(`Media job did not finish after ${attempts} poll attempts`, "poll_limit");
  }

  async download(rawJobId: string, rawExpected: OpenMediaResult) {
    const jobId = parse(jobIdSchema, rawJobId, "Invalid job ID", "invalid_input");
    const expected = parse(openMediaResultSchema, rawExpected, "Invalid result metadata", "invalid_input");
    const response = await this.request(`v1/jobs/${encodeURIComponent(jobId)}/result`, { method: "GET" });
    const declaredLength = response.headers.get("content-length");
    if (declaredLength !== null && Number(declaredLength) > expected.bytes) throw new OpenMediaWorkerError("Downloaded result exceeds its declared size", "integrity_error");
    const bytes = new Uint8Array(await response.arrayBuffer());
    const checksum = createHash("sha256").update(bytes).digest("hex");
    if (bytes.byteLength !== expected.bytes || checksum !== expected.checksum) throw new OpenMediaWorkerError("Downloaded result failed size or checksum verification", "integrity_error");
    const contentType = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
    if (contentType !== expected.contentType.split(";", 1)[0].trim().toLowerCase()) throw new OpenMediaWorkerError("Downloaded result content type does not match metadata", "integrity_error");
    return bytes;
  }

  async cancel(rawJobId: string) {
    const jobId = parse(jobIdSchema, rawJobId, "Invalid job ID", "invalid_input");
    return this.requestJson(`v1/jobs/${encodeURIComponent(jobId)}`, cancellationSchema, { method: "DELETE" });
  }

  private async requestJson<T>(path: string, schema: z.ZodType<T>, init: RequestInit): Promise<T> {
    const response = await this.request(path, init);
    let raw: unknown;
    try { raw = await response.json(); } catch (cause) { throw new OpenMediaWorkerError("Worker returned invalid JSON", "invalid_response", { cause }); }
    return parse(schema, raw, "Worker returned an invalid response", "invalid_response");
  }

  private async request(path: string, init: RequestInit) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new Error("Worker request timed out")), this.requestTimeoutMs);
    const headers = new Headers(init.headers);
    if (this.options.token) headers.set("authorization", `Bearer ${this.options.token}`);
    try {
      const response = await this.fetch(new URL(path, ensureTrailingSlash(this.baseUrl)).toString(), { ...init, headers, signal: controller.signal });
      if (!response.ok) throw new OpenMediaWorkerError(`Worker request failed with HTTP ${response.status}`, "http_error");
      return response;
    } catch (cause) {
      if (cause instanceof OpenMediaWorkerError) throw cause;
      if (controller.signal.aborted) throw new OpenMediaWorkerError("Worker request timed out", "timeout", { cause });
      throw new OpenMediaWorkerError("Worker request failed", "http_error", { cause });
    } finally { clearTimeout(timeout); }
  }
}

function parse<T>(schema: z.ZodType<T>, raw: unknown, message: string, code: OpenMediaWorkerError["code"]): T {
  const result = schema.safeParse(raw);
  if (!result.success) throw new OpenMediaWorkerError(`${message}: ${z.prettifyError(result.error)}`, code, { cause: result.error });
  return result.data;
}

function positiveInteger(value: number, name: string) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new OpenMediaWorkerError(`${name} must be a positive integer`, "invalid_input");
  return value;
}

function ensureTrailingSlash(url: URL) {
  const copy = new URL(url);
  if (!copy.pathname.endsWith("/")) copy.pathname += "/";
  return copy;
}
