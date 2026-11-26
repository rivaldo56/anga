import "server-only";
import { z } from "zod";

const visualAssessmentSchema = z.object({
  passed: z.boolean(), score: z.number().min(0).max(100), issues: z.array(z.string()).max(12), description: z.string(),
}).strict();

export type VisualAssessment = z.infer<typeof visualAssessmentSchema> & { modelId: string };

function extractJson(value: string) {
  const fenced = value.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  if (fenced) return fenced;
  const start = value.indexOf("{"); const end = value.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Visual QC model returned no JSON object");
  return value.slice(start, end + 1);
}

export class OpenVisualQualityJudge {
  constructor(private readonly options: { baseUrl: string; token?: string; fetch?: typeof globalThis.fetch }) {}

  async inspect(input: { bytes: Uint8Array; checksum: string; expectedVisual: string; visualStyle: string; sceneNumber: number }): Promise<VisualAssessment> {
    const prompt = `You are the visual quality controller for an educational school video. Inspect this generated frame for scene ${input.sceneNumber}. Expected visual: ${input.expectedVisual}. Selected style: ${input.visualStyle}. Reject irrelevant imagery, malformed objects or anatomy, corrupted logos or lettering, incoherent composition, severe blur, obvious generation artifacts, or a frame that does not communicate the expected idea. Do not reward visual polish when the subject is wrong. Return only strict JSON with exactly: {"passed":boolean,"score":number from 0 to 100,"issues":string array,"description":string}. A passing score must be at least 75.`;
    const response = await (this.options.fetch ?? globalThis.fetch)(`${this.options.baseUrl.replace(/\/+$/, "")}/v1/vision/inspect`, {
      method: "POST", headers: { "content-type": "application/json", ...(this.options.token ? { authorization: `Bearer ${this.options.token}` } : {}) },
      body: JSON.stringify({ image: { contentType: "image/jpeg", dataBase64: Buffer.from(input.bytes).toString("base64"), checksum: input.checksum }, prompt }),
    });
    if (!response.ok) throw new Error(`Visual QC worker failed (${response.status})`);
    const payload = await response.json() as { modelId?: unknown; text?: unknown };
    if (typeof payload.modelId !== "string" || typeof payload.text !== "string") throw new Error("Visual QC worker returned an invalid response");
    const assessment = visualAssessmentSchema.parse(JSON.parse(extractJson(payload.text)));
    return { ...assessment, passed: assessment.passed && assessment.score >= 75, modelId: payload.modelId };
  }
}
