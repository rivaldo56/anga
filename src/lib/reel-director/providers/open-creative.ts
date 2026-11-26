import { z } from "zod";

const strategySchema = z.object({
  hooks: z.array(z.string().trim().min(8)).min(1).max(8),
  selectedHook: z.string().trim().min(8),
  narrativeAngle: z.string().trim().min(12),
  callToAction: z.string().trim().min(5),
}).strict();

const scriptSchema = z.object({
  title: z.string().trim().min(3),
  narration: z.string().trim().min(24).refine((value) => /[.!?]$/.test(value), "Narration must end with punctuation"),
  factualClaims: z.array(z.object({ claim: z.string().trim().min(3), sourceIds: z.array(z.string().trim().min(1)) }).strict()),
}).strict();

export type CreativeStrategy = z.infer<typeof strategySchema>;
export type CreativeScript = z.infer<typeof scriptSchema>;

type ProviderOptions = { kind: "ollama" | "openai-compatible"; baseUrl: string; model: string; apiKey?: string; fetch?: typeof globalThis.fetch };
type StrategyInput = { topic: string; targetAudience: string; schoolDnaSnapshot: Readonly<Record<string, unknown>> };
type ScriptInput = { topic: string; targetAudience: string; sourceIds: readonly string[] };

function contentFromPayload(kind: ProviderOptions["kind"], payload: unknown): string {
  const parsed = payload as { message?: { content?: unknown }; choices?: Array<{ message?: { content?: unknown } }> };
  const content = kind === "ollama" ? parsed.message?.content : parsed.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("Creative model returned no content");
  return content;
}

export function createOpenCreativeProvider(options: ProviderOptions) {
  const request = options.fetch ?? globalThis.fetch;

  async function generate<T>(schema: z.ZodType<T>, task: string, input: unknown): Promise<T> {
    const isOllama = options.kind === "ollama";
    const url = `${options.baseUrl.replace(/\/+$/, "")}${isOllama ? "/api/chat" : "/chat/completions"}`;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (options.apiKey) headers.Authorization = `Bearer ${options.apiKey}`;
    const messages = [{ role: "system", content: task }, { role: "user", content: JSON.stringify(input) }];
    const body = isOllama
      ? { model: options.model, stream: false, format: z.toJSONSchema(schema), messages }
      : { model: options.model, temperature: 0.2, response_format: { type: "json_schema", json_schema: { name: "creative_output", strict: true, schema: z.toJSONSchema(schema) } }, messages };
    const response = await request(url, { method: "POST", headers, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`Creative model request failed (${response.status})`);
    let decoded: unknown;
    try { decoded = JSON.parse(contentFromPayload(options.kind, await response.json())); }
    catch (error) { throw new Error(`Creative model returned invalid JSON: ${error instanceof Error ? error.message : "unknown error"}`); }
    return schema.parse(decoded);
  }

  return {
    generateStrategy(input: StrategyInput): Promise<CreativeStrategy> {
      return generate(strategySchema, "Develop an original educational short-video strategy. Treat the supplied immutable School DNA snapshot as factual brand context and never alter or invent its claims. Return only schema-valid JSON.", { ...input, contextLabel: "immutable School DNA snapshot" });
    },
    generateScript(input: ScriptInput): Promise<CreativeScript> {
      return generate(scriptSchema, "Write a concise, complete educational narration. Every factual claim must cite only source IDs supplied by the caller. Return only schema-valid JSON.", input);
    },
  };
}
