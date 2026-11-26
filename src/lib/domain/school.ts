import { z } from "zod";

const optionalUrl = z.union([
  z.literal(""),
  z.url().refine((value) => value.startsWith("https://") || value.startsWith("http://"), "Use an http or https URL"),
]);
const hexColour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex colour");

export const schoolInputSchema = z.object({
  name: z.string().trim().min(2, "School name is required").max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens").max(80),
  description: z.string().trim().max(1000).default(""),
  logoUrl: optionalUrl.default(""),
  primaryColour: hexColour,
  secondaryColour: hexColour,
  typography: z.string().trim().max(120).default(""),
  location: z.string().trim().max(240).default(""),
  contactEmail: z.union([z.literal(""), z.email()]).default(""),
  contactPhone: z.string().trim().max(40).default(""),
  websiteUrl: optionalUrl.default(""),
  curriculum: z.string().trim().max(500).default(""),
  philosophy: z.string().trim().max(1000).default(""),
  ageGroups: z.string().trim().max(500).default(""),
  facilities: z.string().trim().max(1000).default(""),
  extracurriculars: z.string().trim().max(1000).default(""),
  uniqueSellingPoints: z.string().trim().max(1500).default(""),
  admissionsInformation: z.string().trim().max(1500).default(""),
  communicationTone: z.string().trim().min(2, "Brand personality is required").max(500),
  targetParentDemographic: z.string().trim().min(2, "Target audience is required").max(1000),
  contentPreferences: z.string().trim().max(1000).default(""),
}).refine((value) => value.primaryColour.toLowerCase() !== value.secondaryColour.toLowerCase(), {
  message: "Brand colours must be different",
  path: ["secondaryColour"],
});

export type SchoolInput = z.infer<typeof schoolInputSchema>;

export function slugifySchoolName(name: string): string {
  return name.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function parseSchoolForm(formData: FormData): SchoolInput {
  const value = Object.fromEntries(formData.entries());
  return schoolInputSchema.parse(value);
}
