import { z } from "zod";

const optionalText = (maximum: number) => z.string().max(maximum).nullable();
const optionalColour = z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable();

export const schoolDesignDNASchema = z.object({
  schemaVersion: z.literal(1),
  schoolId: z.uuid(),
  schoolName: z.string().min(2).max(120),
  sourceUpdatedAt: z.iso.datetime({ offset: true }),
  logoStoragePath: optionalText(1024),
  visualStyle: z.object({
    primaryColour: optionalColour,
    secondaryColour: optionalColour,
    typography: optionalText(120),
  }).strict().readonly(),
  audience: z.object({
    communicationTone: optionalText(500),
    targetParentDemographic: optionalText(1000),
    contentPreferences: optionalText(1000),
  }).strict().readonly(),
  education: z.object({
    curriculum: optionalText(500),
    philosophy: optionalText(1000),
    ageGroups: optionalText(500),
    facilities: optionalText(1000),
    extracurriculars: optionalText(1000),
  }).strict().readonly(),
  claims: z.object({
    description: optionalText(1000),
    location: optionalText(240),
    uniqueSellingPoints: optionalText(1500),
    admissionsInformation: optionalText(1500),
  }).strict().readonly(),
}).strict().readonly();

export type SchoolDesignDNA = z.infer<typeof schoolDesignDNASchema>;
