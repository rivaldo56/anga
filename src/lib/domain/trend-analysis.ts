import { z } from "zod";

const score = z.number().min(0).max(100);
export const scoreDimensionsSchema = z.object({
  hookStrength: score,
  audienceRelevance: score,
  storytelling: score,
  visualAppeal: score,
  educationalValue: score,
  repeatability: score,
  schoolAdaptability: score,
}).strict();

export type ScoreDimensions = z.infer<typeof scoreDimensionsSchema>;

export const analysisOutputSchema = z.object({
  observedEvidence: z.object({
    title: z.string().min(1),
    description: z.string().nullable(),
    publicationDate: z.string().nullable(),
    durationSeconds: z.number().nonnegative().nullable(),
    engagementSignals: z.record(z.string(), z.number().nonnegative()),
  }).strict(),
  interpretation: z.object({
    hook: z.string().min(2).max(800), audience: z.string().min(2).max(500), contentType: z.string().min(2).max(160), topic: z.string().min(2).max(240),
    format: z.string().min(2).max(240), narrative: z.string().min(2).max(1600), visualStyle: z.string().min(2).max(1200), audio: z.string().min(2).max(800),
    emotionalTriggers: z.array(z.string().min(1).max(160)).min(1).max(12), educationalValue: z.string().min(2).max(1200), reusablePatterns: z.array(z.string().min(1).max(500)).min(1).max(12),
  }).strict(),
  risks: z.array(z.string().min(1).max(500)).max(12),
  scores: scoreDimensionsSchema,
}).strict();

export type AnalysisOutput = z.infer<typeof analysisOutputSchema>;

export function calculateOpportunityScore(input: ScoreDimensions): number {
  const dimensions = scoreDimensionsSchema.parse(input);
  const total = dimensions.hookStrength * 0.2 + dimensions.audienceRelevance * 0.15 + dimensions.storytelling * 0.15
    + dimensions.visualAppeal * 0.15 + dimensions.educationalValue * 0.15 + dimensions.repeatability * 0.1 + dimensions.schoolAdaptability * 0.1;
  return Math.round(total * 10) / 10;
}
