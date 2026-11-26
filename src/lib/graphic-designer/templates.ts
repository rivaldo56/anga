import { z } from "zod";
import { contentConceptSchema } from "@/lib/domain/content-concept";

export const GRAPHIC_DESIGN_TEMPLATES = [
  { id: "instagram_square", label: "Instagram square", width: 1080, height: 1080, requiredFields: ["title", "brief"] },
  { id: "instagram_portrait", label: "Instagram portrait", width: 1080, height: 1350, requiredFields: ["title", "brief"] },
  { id: "story", label: "Story", width: 1080, height: 1920, requiredFields: ["title", "brief"] },
  { id: "landscape_banner", label: "Landscape banner", width: 1200, height: 628, requiredFields: ["title", "brief"] },
  { id: "a4_flyer", label: "A4 flyer", width: 2480, height: 3508, requiredFields: ["title", "brief"] },
] as const;

const conceptHandoffSchema = z.object({
  schoolId: z.uuid(),
  concept: contentConceptSchema,
}).strict();

export type ConceptGraphicPrefill = {
  schoolId: string;
  title: string;
  deliverable: (typeof GRAPHIC_DESIGN_TEMPLATES)[number]["id"];
  brief: string;
  copyText: string;
};

export function createConceptGraphicPrefill(input: unknown, availableSchoolIds: readonly string[]): ConceptGraphicPrefill {
  const { schoolId, concept } = conceptHandoffSchema.parse(input);
  if (!availableSchoolIds.includes(schoolId)) throw new Error("The concept school is not available");

  return {
    schoolId,
    title: concept.title.slice(0, 120),
    deliverable: "instagram_square",
    brief: [
      concept.description,
      `Audience: ${concept.targetAudience}`,
      `Visual direction: ${concept.visualDirection}`,
      `School branding: ${concept.schoolBrandingOpportunity}`,
    ].join("\n\n").slice(0, 4000),
    copyText: `${concept.creativeHook}\n${concept.callToAction}`.slice(0, 2000),
  };
}
