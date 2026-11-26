import { z } from "zod";
import { schoolDesignDNASchema, type SchoolDesignDNA } from "@/lib/domain/graphic-design";

const optionalText = (maximum: number) => z.string().trim().max(maximum).nullish().transform((value) => value || null);
const optionalColour = z.union([z.literal(""), z.string().regex(/^#[0-9a-fA-F]{6}$/)]).nullish().transform((value) => value || null);

const schoolRecordSchema = z.object({
  id: z.string({ error: "School ID is required" }).pipe(z.uuid({ error: "School ID must be a UUID" })),
  name: z.string({ error: "School name is required" }).trim().min(2, "School name is required").max(120),
  description: optionalText(1000),
  logo_url: optionalText(1024),
  updated_at: z.string({ error: "Source update time is required" }).pipe(z.iso.datetime({ offset: true, error: "Source update time must be a timestamp" })),
  brand_profile: z.object({
    primaryColour: optionalColour,
    secondaryColour: optionalColour,
    typography: optionalText(120),
    communicationTone: optionalText(500),
    targetParentDemographic: optionalText(1000),
    contentPreferences: optionalText(1000),
  }).strip().optional(),
  contact_information: z.object({ location: optionalText(240) }).strip().optional(),
  education_profile: z.object({
    curriculum: optionalText(500),
    philosophy: optionalText(1000),
    ageGroups: optionalText(500),
    facilities: optionalText(1000),
    extracurriculars: optionalText(1000),
    uniqueSellingPoints: optionalText(1500),
    admissionsInformation: optionalText(1500),
  }).strip().optional(),
}).strip();

export function createSchoolDesignDNA(school: unknown): SchoolDesignDNA {
  const parsed = schoolRecordSchema.parse(school);

  return schoolDesignDNASchema.parse({
    schemaVersion: 1,
    schoolId: parsed.id,
    schoolName: parsed.name,
    sourceUpdatedAt: parsed.updated_at,
    logoStoragePath: parsed.logo_url,
    visualStyle: {
      primaryColour: parsed.brand_profile?.primaryColour ?? null,
      secondaryColour: parsed.brand_profile?.secondaryColour ?? null,
      typography: parsed.brand_profile?.typography ?? null,
    },
    audience: {
      communicationTone: parsed.brand_profile?.communicationTone ?? null,
      targetParentDemographic: parsed.brand_profile?.targetParentDemographic ?? null,
      contentPreferences: parsed.brand_profile?.contentPreferences ?? null,
    },
    education: {
      curriculum: parsed.education_profile?.curriculum ?? null,
      philosophy: parsed.education_profile?.philosophy ?? null,
      ageGroups: parsed.education_profile?.ageGroups ?? null,
      facilities: parsed.education_profile?.facilities ?? null,
      extracurriculars: parsed.education_profile?.extracurriculars ?? null,
    },
    claims: {
      description: parsed.description,
      location: parsed.contact_information?.location ?? null,
      uniqueSellingPoints: parsed.education_profile?.uniqueSellingPoints ?? null,
      admissionsInformation: parsed.education_profile?.admissionsInformation ?? null,
    },
  });
}
