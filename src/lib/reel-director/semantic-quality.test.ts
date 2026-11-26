import { describe, expect, it, vi } from "vitest";
import { createOpenWeightSemanticJudge, evaluateSemanticQuality } from "./semantic-quality";

const validInput = {
  topic: "How roots absorb water",
  targetAudience: "ages 9 to 11",
  schoolBrandTerms: ["Anga Academy", "science garden"],
  promptTerms: ["roots", "water"],
  factualClaims: [{ claim: "Root hairs absorb water.", sourceIds: ["source-1"] }],
  shots: [
    { visualDescription: "Macro view of white root hairs drawing blue water from dark soil", subject: "root hairs", environment: "school science garden soil", composition: "root centered with water arrows" },
    { visualDescription: "Cutaway stem carries blue water upward beside the Anga Academy garden sign", subject: "plant stem", environment: "Anga Academy science garden", composition: "vertical split-screen cutaway" },
  ],
};

describe("semantic quality gate", () => {
  it("passes only when deterministic checks and the injected judge pass", async () => {
    const judge = vi.fn(async () => ({
      factualProvenance: { passed: true, score: 95, issues: [] },
      schoolBranding: { passed: true, score: 90, issues: [] },
      promptAdherence: { passed: true, score: 92, issues: [] },
      visualSpecificity: { passed: true, score: 88, issues: [] },
      repetition: { passed: true, score: 91, issues: [] },
      ageFit: { passed: true, score: 89, issues: [] },
    }));

    const report = await evaluateSemanticQuality(validInput, judge);

    expect(report.passed).toBe(true);
    expect(report.action).toBe("accept");
    expect(judge).toHaveBeenCalledOnce();
  });

  it("fails closed before judging when claims lack provenance", async () => {
    const judge = vi.fn();
    const report = await evaluateSemanticQuality({ ...validInput, factualClaims: [{ claim: "Roots are alive.", sourceIds: [] }] }, judge);

    expect(report.passed).toBe(false);
    expect(report.action).toBe("regenerate");
    expect(report.issues).toContain("Every factual claim must cite at least one approved source.");
    expect(judge).not.toHaveBeenCalled();
  });

  it("rejects repeated, generic visuals and absent school identity", async () => {
    const generic = { visualDescription: "A colorful educational scene", subject: "object", environment: "background", composition: "centered" };
    const report = await evaluateSemanticQuality({ ...validInput, shots: [generic, generic], schoolBrandTerms: ["Anga Academy"] }, async () => ({
      factualProvenance: { passed: true, score: 100, issues: [] }, schoolBranding: { passed: true, score: 100, issues: [] },
      promptAdherence: { passed: true, score: 100, issues: [] }, visualSpecificity: { passed: true, score: 100, issues: [] },
      repetition: { passed: true, score: 100, issues: [] }, ageFit: { passed: true, score: 100, issues: [] },
    }));

    expect(report.passed).toBe(false);
    expect(report.issues.join(" ")).toMatch(/school identity|repeated|specific/i);
  });

  it("fails closed when no semantic judge is configured", async () => {
    const report = await evaluateSemanticQuality(validInput);
    expect(report.passed).toBe(false);
    expect(report.issues).toContain("Semantic judge is not configured.");
  });

  it("keeps factual, brand, visual, caption and technical findings separate", async () => {
    const findings = {
      factual: { passed: true, score: 95, issues: [] },
      brand: { passed: false, score: 40, issues: ["The school identity is not visible in the closing shot."] },
      visual: { passed: true, score: 90, issues: [] },
      caption: { passed: true, score: 92, issues: [] },
      technical: { passed: true, score: 98, issues: [] },
    };

    const report = await evaluateSemanticQuality(validInput, async () => findings);

    expect(report.findings).toEqual(findings);
    expect(report.passed).toBe(false);
    expect(report.issues).toContain("The school identity is not visible in the closing shot.");
  });

  it("calls an injected OpenAI-compatible open-weight model and parses strict JSON", async () => {
    const findings = {
      factual: { passed: true, score: 95, issues: [] }, brand: { passed: true, score: 90, issues: [] },
      visual: { passed: true, score: 88, issues: [] }, caption: { passed: true, score: 91, issues: [] },
      technical: { passed: true, score: 99, issues: [] },
    };
    const request = vi.fn(async (...args: [RequestInfo | URL, RequestInit?]) => {
      expect(args[0]).toBeTruthy();
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(findings) } }] }), { status: 200 });
    });
    const judge = createOpenWeightSemanticJudge({ baseUrl: "http://localhost:8000/v1", model: "Qwen/Qwen3-14B", fetch: request });

    await expect(judge(validInput)).resolves.toEqual(findings);
    expect(request).toHaveBeenCalledWith("http://localhost:8000/v1/chat/completions", expect.objectContaining({ method: "POST" }));
    expect(String(request.mock.calls[0][1]?.body)).toContain("factual");
  });

  it("rejects prose-wrapped, incomplete or expanded judge output", async () => {
    const request = vi.fn(async (...args: [RequestInfo | URL, RequestInit?]) => {
      expect(args[0]).toBeTruthy();
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      factual: { passed: true, score: 95, issues: [] }, brand: { passed: true, score: 90, issues: [] },
      visual: { passed: true, score: 88, issues: [] }, caption: { passed: true, score: 91, issues: [] },
      technical: { passed: true, score: 99, issues: [] }, explanation: "extra field",
    }) } }] }), { status: 200 });
    });
    const judge = createOpenWeightSemanticJudge({ baseUrl: "http://localhost:8000/v1", model: "local-model", fetch: request });

    await expect(judge(validInput)).rejects.toThrow(/structured semantic quality/i);
  });
});
