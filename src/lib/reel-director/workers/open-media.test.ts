import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { OpenMediaWorker, OpenMediaWorkerError } from "./open-media";

const workerCredential = ["worker", "secret"].join("-");

const request = {
  idempotencyKey: "scene-01-attempt-01",
  modelId: "Wan-AI/Wan2.2-TI2V-5B",
  revision: "9f4c1de",
  prompt: "A science classroom where a paper rocket launches.",
  seed: 42,
  inputs: [{ name: "keyframe", checksum: "a".repeat(64) }],
  budget: { maxGpuSeconds: 180, maxOutputBytes: 20_000_000 },
};

function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });
}

describe("OpenMediaWorker", () => {
  it("submits an authenticated, idempotent, bounded open-model job", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ jobId: "job_123", status: "queued" }, { status: 202 }));
    const worker = new OpenMediaWorker({ baseUrl: "https://gpu.example.test", token: workerCredential, fetch });

    await expect(worker.submit(request)).resolves.toEqual({ jobId: "job_123", status: "queued" });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://gpu.example.test/v1/jobs");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${workerCredential}`);
    expect(new Headers(init?.headers).get("idempotency-key")).toBe(request.idempotencyKey);
    expect(JSON.parse(String(init?.body))).toMatchObject({ modelId: request.modelId, revision: request.revision, seed: 42, budget: request.budget });
  });

  it("polls only up to the configured bound and returns a validated result", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(json({ jobId: "job_123", status: "running", progress: 0.4 }))
      .mockResolvedValueOnce(json({ jobId: "job_123", status: "succeeded", progress: 1, result: { checksum: "b".repeat(64), bytes: 3, contentType: "video/mp4" } }));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const worker = new OpenMediaWorker({ baseUrl: "https://gpu.example.test/", fetch, pollIntervalMs: 1, maxPollAttempts: 2, sleep });

    await expect(worker.poll("job_123")).resolves.toMatchObject({ status: "succeeded", result: { bytes: 3 } });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledOnce();
  });

  it("fails after bounded polling rather than waiting forever", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => json({ jobId: "job_123", status: "running", progress: 0.5 }));
    const worker = new OpenMediaWorker({ baseUrl: "https://gpu.example.test", fetch, maxPollAttempts: 2, pollIntervalMs: 1, sleep: async () => undefined });
    await expect(worker.poll("job_123")).rejects.toThrow(/did not finish after 2 poll attempts/i);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("rejects response fields outside the strict worker protocol", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ jobId: "job_123", status: "queued", vendorBillingId: "paid-123" }));
    const worker = new OpenMediaWorker({ baseUrl: "https://gpu.example.test", fetch });
    await expect(worker.submit(request)).rejects.toThrow(/invalid response/i);
  });

  it("downloads authenticated output and verifies its declared checksum", async () => {
    const bytes = new TextEncoder().encode("mp4");
    const checksum = createHash("sha256").update(bytes).digest("hex");
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(bytes, { headers: { "content-type": "video/mp4", "content-length": String(bytes.byteLength) } }));
    const worker = new OpenMediaWorker({ baseUrl: "https://gpu.example.test", token: workerCredential, fetch });

    const downloaded = await worker.download("job_123", { checksum, bytes: bytes.byteLength, contentType: "video/mp4" });
    expect(Array.from(downloaded)).toEqual(Array.from(bytes));
    expect(fetch).toHaveBeenCalledWith("https://gpu.example.test/v1/jobs/job_123/result", expect.objectContaining({ method: "GET" }));
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get("authorization")).toBe(`Bearer ${workerCredential}`);
  });

  it("cancels a job and validates the cancellation acknowledgement", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ jobId: "job_123", status: "cancelled" }));
    const worker = new OpenMediaWorker({ baseUrl: "https://gpu.example.test", fetch });
    await expect(worker.cancel("job_123")).resolves.toEqual({ jobId: "job_123", status: "cancelled" });
    expect(fetch).toHaveBeenCalledWith("https://gpu.example.test/v1/jobs/job_123", expect.objectContaining({ method: "DELETE" }));
  });

  it("aborts a request at its timeout", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    }));
    const worker = new OpenMediaWorker({ baseUrl: "https://gpu.example.test", fetch, requestTimeoutMs: 5 });
    await expect(worker.submit(request)).rejects.toBeInstanceOf(OpenMediaWorkerError);
    expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
});
