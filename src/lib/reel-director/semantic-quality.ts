import { z } from "zod";

export type SemanticQualityInput = {
  topic: string;
  targetAudience: string;
  schoolBrandTerms: string[];
  promptTerms: string[];
  factualClaims: Array<{ claim: string; sourceIds: string[] }>;
  shots: Array<{ visualDescription: string; subject: string; environment: string; composition: string }>;
  captions?: Array<{ text: string; start?: number; end?: number }>;
  technicalChecks?: Record<string, boolean | number | string>;
};

const findingSchema = z.object({
  passed: z.boolean(),
  score: z.number().finite().min(0).max(100),
  issues: z.array(z.string().trim().min(1).max(500)).max(50),
}).strict();

const findingsSchema = z.object({
  factual: findingSchema,
  brand: findingSchema,
  visual: findingSchema,
  caption: findingSchema,
  technical: findingSchema,
}).strict();

const legacyFindingsSchema = z.object({
  factualProvenance: findingSchema,
  schoolBranding: findingSchema,
  promptAdherence: findingSchema,
  visualSpecificity: findingSchema,
  repetition: findingSchema,
  ageFit: findingSchema,
}).strict();

export type SemanticFinding = z.infer<typeof findingSchema>;
export type SemanticFindings = z.infer<typeof findingsSchema>;
export type SemanticJudge = (input: SemanticQualityInput) => Promise<unknown>;
export type SemanticQualityReport = {
  passed: boolean;
  score: number;
  issues: string[];
  action: "accept" | "regenerate";
  findings: SemanticFindings | null;
};

export type OpenWeightSemanticJudgeOptions = {
  baseUrl: string;
  model: string;
  fetch?: typeof fetch;
  apiKey?: string;
};

const passFinding = (): SemanticFinding => ({ passed: true, score: 100, issues: [] });

function mergeFindings(findings: SemanticFinding[]): SemanticFinding {
  const issues = findings.flatMap((finding) => finding.issues);
  return {
    passed: findings.every((finding) => finding.passed),
    score: Math.round(findings.reduce((total, finding) => total + finding.score, 0) / findings.length),
    issues,
  };
}

function normalizeFindings(value: unknown): SemanticFindings {
  const current = findingsSchema.safeParse(value);
  if (current.success) return current.data;
  const legacy = legacyFindingsSchema.safeParse(value);
  if (!legacy.success) throw new Error("Semantic judge returned invalid structured semantic quality findings.");
  return {
    factual: legacy.data.factualProvenance,
    brand: legacy.data.schoolBranding,
    visual: mergeFindings([legacy.data.promptAdherence, legacy.data.visualSpecificity, legacy.data.repetition, legacy.data.ageFit]),
    caption: passFinding(),
    technical: passFinding(),
  };
}

function deterministicIssues(input: SemanticQualityInput): string[] {
  const issues: string[] = [];
  if (!input.factualClaims.length || input.factualClaims.some(({ sourceIds }) => !sourceIds.length || sourceIds.some((id) => !id.trim()))) {
    issues.push("Every factual claim must cite at least one approved source.");
  }
  const shotText = input.shots.map((shot) => `${shot.visualDescription} ${shot.subject} ${shot.environment} ${shot.composition}`.toLowerCase());
  const brandVisible = input.schoolBrandTerms.some((term) => term.trim() && shotText.some((shot) => shot.includes(term.toLowerCase())));
  if (input.schoolBrandTerms.length && !brandVisible) issues.push("At least one shot must show specific school identity.");
  if (!input.shots.length || input.shots.some((shot) => {
    const words = `${shot.visualDescription} ${shot.subject} ${shot.environment} ${shot.composition}`.trim().split(/\s+/);
    return words.length < 12 || /\b(object|background|colorful educational scene)\b/i.test(`${shot.subject} ${shot.environment} ${shot.visualDescription}`);
  })) issues.push("Every shot must contain specific visual direction.");
  const fingerprints = shotText.map((shot) => shot.replace(/\s+/g, " ").trim());
  if (new Set(fingerprints).size !== fingerprints.length) issues.push("Repeated shot direction is not allowed.");
  return issues;
}

export async function evaluateSemanticQuality(input: SemanticQualityInput, judge?: SemanticJudge): Promise<SemanticQualityReport> {
  const localIssues = deterministicIssues(input);
  if (localIssues.some((issue) => issue.startsWith("Every factual claim"))) {
    return { passed: false, score: 0, issues: localIssues, action: "regenerate", findings: null };
  }
  if (!judge) {
    return { passed: false, score: 0, issues: [...localIssues, "Semantic judge is not configured."], action: "regenerate", findings: null };
  }
  try {
    const findings = normalizeFindings(await judge(input));
    const judgedIssues = Object.values(findings).flatMap((finding) => finding.issues);
    const issues = [...localIssues, ...judgedIssues];
    const score = Math.round(Object.values(findings).reduce((total, finding) => total + finding.score, 0) / 5);
    const passed = issues.length === 0 && Object.values(findings).every((finding) => finding.passed);
    return { passed, score, issues, action: passed ? "accept" : "regenerate", findings };
  } catch {
    return { passed: false, score: 0, issues: [...localIssues, "Semantic judge returned invalid structured semantic quality findings."], action: "regenerate", findings: null };
  }
}

function endpoint(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
}

export function createOpenWeightSemanticJudge(options: OpenWeightSemanticJudgeOptions): SemanticJudge {
  const request = options.fetch ?? globalThis.fetch;
  if (!options.baseUrl.trim() || !options.model.trim()) throw new Error("Open-weight semantic judge requires a base URL and model.");
  return async (input) => {
    const response = await request(endpoint(options.baseUrl), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: options.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "You are a strict school Reel quality controller. Return only JSON with exactly factual, brand, visual, caption and technical keys. Each value must contain exactly passed (boolean), score (0-100 number), and issues (string array). Do not add markdown or commentary." },
          { role: "user", content: JSON.stringify(input) },
        ],
      }),
    });
    if (!response.ok) throw new Error(`Open-weight semantic judge request failed (${response.status}).`);
    const envelope: unknown = await response.json();
    const parsedEnvelope = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }).passthrough() }).passthrough()).min(1) }).passthrough().safeParse(envelope);
    if (!parsedEnvelope.success) throw new Error("Open-weight judge returned an invalid response envelope.");
    let content: unknown;
    try { content = JSON.parse(parsedEnvelope.data.choices[0].message.content); }
    catch { throw new Error("Open-weight judge returned invalid structured semantic quality JSON."); }
    const parsed = findingsSchema.safeParse(content);
    if (!parsed.success) throw new Error("Open-weight judge returned invalid structured semantic quality findings.");
    return parsed.data;
  };
}

export const createSemanticQualityProvider = createOpenWeightSemanticJudge;
