import { describe, expect, it, vi } from "vitest";
import { createOpenCreativeProvider } from "./open-creative";

const schoolDna = {
  schoolName: "Anga Academy",
  communicationTone: "warm and curious",
  primaryColour: "#123456",
  approvedClaims: ["The school has a science garden."],
};

describe("open creative provider", () => {
  it("uses Ollama chat and includes the immutable School DNA snapshot", async () => {
    const request = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ message: { content: JSON.stringify({
      hooks: ["What if our garden could reveal how plants drink?"],
      selectedHook: "What if our garden could reveal how plants drink?",
      narrativeAngle: "Follow one drop through the school science garden.",
      callToAction: "Visit the science garden with your class.",
    }) } }), { status: 200 }));
    const provider = createOpenCreativeProvider({ kind: "ollama", baseUrl: "http://localhost:11434", model: "qwen3:14b", fetch: request });

    const result = await provider.generateStrategy({ topic: "How roots absorb water", targetAudience: "ages 9 to 11", schoolDnaSnapshot: schoolDna });

    expect(result.selectedHook).toContain("garden");
    const [, init] = request.mock.calls[0];
    expect(String(init?.body)).toContain("Anga Academy");
    expect(String(init?.body)).toContain("immutable School DNA snapshot");
    expect(request).toHaveBeenCalledWith("http://localhost:11434/api/chat", expect.objectContaining({ method: "POST" }));
  });

  it("uses an OpenAI-compatible endpoint without assuming an OpenAI model", async () => {
    const request = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      title: "The hidden journey",
      narration: "A drop reaches a root. Tiny root hairs absorb it. The water then travels upward.",
      factualClaims: [{ claim: "Root hairs absorb water.", sourceIds: ["source-1"] }],
    }) } }] }), { status: 200 }));
    const provider = createOpenCreativeProvider({ kind: "openai-compatible", baseUrl: "http://localhost:8000/v1", model: "mistralai/Mistral-Small-3.1-24B-Instruct-2503", fetch: request });

    const result = await provider.generateScript({ topic: "roots", targetAudience: "ages 9 to 11", sourceIds: ["source-1"] });

    expect(result.narration).toMatch(/[.!?]$/);
    expect(request).toHaveBeenCalledWith("http://localhost:8000/v1/chat/completions", expect.any(Object));
  });

  it("rejects malformed or incomplete creative output", async () => {
    const request = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ message: { content: "{\"title\":\"Draft\",\"narration\":\"cut off\"}" } }), { status: 200 }));
    const provider = createOpenCreativeProvider({ kind: "ollama", baseUrl: "http://localhost:11434", model: "local-model", fetch: request });

    await expect(provider.generateScript({ topic: "roots", targetAudience: "ages 9 to 11", sourceIds: [] })).rejects.toThrow();
  });
});
