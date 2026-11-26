import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { OpenVisualQualityJudge } from "./visual-quality";

describe("open visual quality judge", () => {
  it("authenticates, sends the verified image and accepts strict model JSON", async () => {
    const bytes = Buffer.from("contact sheet");
    const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({ authorization: "Bearer secret" });
      const body = JSON.parse(String(init?.body));
      expect(body.image.dataBase64).toBe(bytes.toString("base64"));
      return new Response(JSON.stringify({ modelId: "Qwen/Qwen3-VL-8B-Instruct", text: '```json\n{"passed":true,"score":88,"issues":[],"description":"Relevant and coherent"}\n```' }));
    });
    const judge = new OpenVisualQualityJudge({ baseUrl: "http://worker/", token: "secret", fetch: fetch as typeof globalThis.fetch });
    const result = await judge.inspect({ bytes, checksum: createHash("sha256").update(bytes).digest("hex"), expectedVisual: "Moon phases", visualStyle: "editorial", sceneNumber: 1 });
    expect(result).toMatchObject({ passed: true, score: 88, modelId: "Qwen/Qwen3-VL-8B-Instruct" });
  });

  it("enforces the local passing threshold even if the model says passed", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ modelId: "Qwen/Qwen3-VL-8B-Instruct", text: '{"passed":true,"score":70,"issues":["Weak subject"],"description":"Unclear"}' })));
    const judge = new OpenVisualQualityJudge({ baseUrl: "http://worker", fetch: fetch as typeof globalThis.fetch });
    const result = await judge.inspect({ bytes: Buffer.from("x"), checksum: "checksum", expectedVisual: "Moon", visualStyle: "editorial", sceneNumber: 1 });
    expect(result.passed).toBe(false);
  });
});
