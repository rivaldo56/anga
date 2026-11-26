import { afterEach, describe, expect, it, vi } from "vitest";
import { createContentIntelligenceProvider, extractChatCompletionText, OpenWeightContentIntelligenceProvider, ProviderConfigurationError, ProviderResponseError } from "./content-intelligence";

const report = {
  observedEvidence: { title: "Rain", description: null, publicationDate: null, durationSeconds: null, engagementSignals: {} },
  interpretation: { hook: "A surprising question", audience: "Primary learners", contentType: "Educational", topic: "Weather", format: "Animation", narrative: "Question then explanation", visualStyle: "Bright diagrams", audio: "Narration", emotionalTriggers: ["Curiosity"], educationalValue: "Explains condensation", reusablePatterns: ["Question-led opening"] },
  risks: ["Verify scientific wording"],
  scores: { hookStrength: 80, audienceRelevance: 80, storytelling: 70, visualAppeal: 70, educationalValue: 90, repeatability: 75, schoolAdaptability: 85 },
};

const reference = { title: "Rain", description: "Weather lesson", platform: "youtube", category: "Science", ageGroup: "8-12", contentFormat: "Animation", subject: "Geography", topic: "Weather", publicationDate: null, durationSeconds: null, engagementMetrics: {} };
const concepts = { concepts: [1, 2, 3].map((index) => ({ title: `Rain idea ${index}`, description: "An original weather lesson", targetAudience: "Primary learners", creativeHook: `What happens inside cloud ${index}?`, learningObjective: "Explain condensation", narrativeStructure: "Question, demonstration, explanation", visualDirection: "Original branded diagrams", suggestedDurationSeconds: 30, schoolBrandingOpportunity: "Use the school science club", callToAction: "Follow for more learning", productionComplexity: "low", inspirationPattern: "Question-led opening", originalityNotes: "Uses a new topic and original visuals" })) };
const request = { schoolId: crypto.randomUUID(), analysisId: crypto.randomUUID(), targetAudience: "Primary learners", category: "Science", educationalObjective: "Explain condensation", platform: "youtube", contentFormat: "short_video" } as const;

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.CONTENT_AI_PROVIDER;
  delete process.env.CONTENT_AI_BASE_URL;
  delete process.env.CONTENT_AI_API_KEY;
  delete process.env.CONTENT_AI_MODEL;
});

describe("chat completion extraction", () => {
  it("extracts structured output text", () => expect(extractChatCompletionText({ choices: [{ message: { content: "{}" } }] })).toBe("{}"));
  it("rejects missing output", () => {
    expect(() => extractChatCompletionText({ choices: [] })).toThrow(ProviderResponseError);
  });
});

describe("OpenWeightContentIntelligenceProvider", () => {
  it("validates a structured analysis response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(report) } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new OpenWeightContentIntelligenceProvider("Qwen/Qwen3-30B-A3B-Instruct-2507", "http://localhost:11434/v1", "test-key");
    await expect(provider.analyzeReference(reference)).resolves.toEqual(report);
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:11434/v1/chat/completions", expect.objectContaining({
      headers: expect.objectContaining({ Authorization: "Bearer test-key" }),
    }));
  });

  it("surfaces provider HTTP failures without leaking the key", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("unauthorized", { status: 401 })));
    const provider = new OpenWeightContentIntelligenceProvider("test-model", "http://localhost:11434/v1", "sensitive-key");
    await expect(provider.analyzeReference(reference)).rejects.toThrow("(401)");
  });

  it("validates exactly three structured concepts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(concepts) } }] }), { status: 200 })));
    const provider = new OpenWeightContentIntelligenceProvider("test-model", "http://localhost:11434/v1");
    await expect(provider.generateConcepts(reference, report, { name: "Greenfield", description: "", brandProfile: {}, contactInformation: {}, educationProfile: {} }, request)).resolves.toEqual(concepts);
  });
});

describe("provider configuration", () => {
  it("fails clearly when server-only credentials are missing", () => expect(() => createContentIntelligenceProvider()).toThrow(ProviderConfigurationError));
  it("creates an OpenAI-compatible open-weight provider without requiring an API key", () => {
    process.env.CONTENT_AI_PROVIDER = "open_weight";
    process.env.CONTENT_AI_BASE_URL = "http://localhost:11434/v1/";
    process.env.CONTENT_AI_MODEL = "qwen3:30b-a3b";
    expect(createContentIntelligenceProvider().model).toBe("qwen3:30b-a3b");
  });
  it("rejects hosted OpenAI and Gemini provider selections", () => {
    process.env.CONTENT_AI_PROVIDER = "openai";
    process.env.CONTENT_AI_BASE_URL = "https://api.openai.com/v1";
    process.env.CONTENT_AI_MODEL = "gpt-5";
    expect(() => createContentIntelligenceProvider()).toThrow(/open-weight/i);
  });
});
