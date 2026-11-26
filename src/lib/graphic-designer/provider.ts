import { z } from "zod";

const idSchema = z.string().trim().min(1).max(200);
const schoolDnaSchema = z.record(z.string(), z.unknown());

export const createSessionInputSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
}).strict();

export const planRequestSchema = z.object({
  brief: z.string().trim().min(10).max(4_000),
  deliverable: z.enum(["instagram_square", "instagram_portrait", "story", "landscape_banner", "a4_flyer"]),
  copyText: z.string().trim().max(2_000),
  schoolDnaSnapshot: schoolDnaSchema,
}).strict();

export const referenceUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255).refine((value) => !/[\\/]/.test(value), "Invalid file name"),
  mimeType: z.string().regex(/^image\/[a-z0-9.+-]+$/i),
  data: z.instanceof(Uint8Array).refine((value) => value.byteLength > 0 && value.byteLength <= 20 * 1024 * 1024),
}).strict();

export const editRequestSchema = z.object({
  instructions: z.string().trim().min(3).max(2_000),
  assetLabels: z.array(idSchema).min(1).max(14),
}).strict();

export type CreateSessionInput = z.infer<typeof createSessionInputSchema>;
export type GraphicDesignPlanRequest = z.infer<typeof planRequestSchema>;
export type GraphicDesignReferenceUpload = z.infer<typeof referenceUploadSchema>;
export type GraphicDesignEditRequest = z.infer<typeof editRequestSchema>;

export type GraphicDesignSession = { id: string; name?: string };
export type GraphicDesignJobReference = { jobId: string };
export type GraphicDesignJobStatus = { id: string; status: string; error?: string | null };
export type GraphicDesignEvent = { id: string; type: string; jobId?: string; payload: Record<string, unknown> };
export type GraphicDesignEventPage = { events: GraphicDesignEvent[]; cursor?: string; done: boolean };
export type GraphicDesignAsset = { label: string; url: string; kind: "image" | "video" | "audio"; sourceTool?: string | null };

export interface GraphicDesignProvider {
  readonly name: "muapi";
  createSession(input: CreateSessionInput): Promise<GraphicDesignSession>;
  proposePlan(sessionId: string, input: GraphicDesignPlanRequest): Promise<GraphicDesignJobReference>;
  startApprovedJob(jobId: string): Promise<void>;
  getJobStatus(jobId: string): Promise<GraphicDesignJobStatus>;
  getJobEvents(jobId: string, cursor?: string): Promise<GraphicDesignEventPage>;
  listAssets(sessionId: string): Promise<GraphicDesignAsset[]>;
  uploadReference(sessionId: string, input: GraphicDesignReferenceUpload): Promise<GraphicDesignAsset>;
  requestEdit(sessionId: string, input: GraphicDesignEditRequest): Promise<GraphicDesignJobReference>;
}

export class ProviderConfigurationError extends Error {
  override name = "ProviderConfigurationError";
}

export class ProviderRequestError extends Error {
  override name = "ProviderRequestError";
}

export class ProviderResponseError extends Error {
  override name = "ProviderResponseError";
}

export class ProviderTimeoutError extends Error {
  override name = "ProviderTimeoutError";
}

export function parseProviderRequest<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ProviderRequestError("Invalid graphic design provider request");
  return parsed.data;
}

export function parseProviderId(value: unknown): string {
  return parseProviderRequest(idSchema, value);
}
