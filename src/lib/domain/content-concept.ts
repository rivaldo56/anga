import { z } from "zod";

export const contentConceptSchema = z.object({
  title: z.string().trim().min(2).max(160), description: z.string().trim().min(2).max(1200), targetAudience: z.string().trim().min(2).max(500),
  creativeHook: z.string().trim().min(2).max(500), learningObjective: z.string().trim().min(2).max(500), narrativeStructure: z.string().trim().min(2).max(1000),
  visualDirection: z.string().trim().min(2).max(1000), suggestedDurationSeconds: z.number().int().min(15).max(60), schoolBrandingOpportunity: z.string().trim().min(2).max(800),
  callToAction: z.string().trim().min(2).max(400), productionComplexity: z.enum(["low", "medium", "high"]), inspirationPattern: z.string().trim().min(2).max(500),
  originalityNotes: z.string().trim().min(2).max(800),
}).strict();

export const conceptGenerationOutputSchema = z.object({ concepts: z.array(contentConceptSchema).length(3) }).strict().superRefine(({ concepts }, context) => {
  const titles = new Set(concepts.map((concept) => concept.title.toLowerCase()));
  const hooks = new Set(concepts.map((concept) => concept.creativeHook.toLowerCase()));
  if (titles.size !== concepts.length || hooks.size !== concepts.length) context.addIssue({ code: "custom", message: "Concept titles and hooks must be distinct" });
});

export const conceptGenerationRequestSchema = z.object({
  schoolId: z.uuid(), analysisId: z.uuid(), targetAudience: z.string().trim().min(2).max(500), category: z.string().trim().min(2).max(100),
  educationalObjective: z.string().trim().min(2).max(500), platform: z.enum(["instagram", "facebook", "tiktok", "youtube", "linkedin"]),
  contentFormat: z.enum(["short_video", "infographic", "story", "promotion"]),
}).strict();

export type ConceptGenerationOutput = z.infer<typeof conceptGenerationOutputSchema>;
export type ConceptGenerationRequest = z.infer<typeof conceptGenerationRequestSchema>;
