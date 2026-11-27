import { z } from "zod";
import { contentConceptSchema } from "@/lib/domain/content-concept";

export const GRAPHIC_DESIGN_TEMPLATES = [
  { id: "instagram_square", label: "Instagram square", width: 1080, height: 1080, requiredFields: ["title", "brief"] },
  { id: "instagram_portrait", label: "Instagram portrait", width: 1080, height: 1350, requiredFields: ["title", "brief"] },
  { id: "story", label: "Story", width: 1080, height: 1920, requiredFields: ["title", "brief"] },
  { id: "landscape_banner", label: "Landscape banner", width: 1200, height: 628, requiredFields: ["title", "brief"] },
  { id: "a4_flyer", label: "A4 flyer", width: 2480, height: 3508, requiredFields: ["title", "brief"] },
] as const;

export const GRAPHIC_DESIGN_CATEGORIES = [
  { id: "all", label: "All Templates" },
  { id: "admissions", label: "Admissions" },
  { id: "prospectus", label: "Campus & Prospectus" },
  { id: "features", label: "Why Choose Us" },
  { id: "events", label: "Student Life & Events" },
  { id: "fun_day", label: "Fun Day & Activities" },
  { id: "hiring", label: "Hiring & Careers" },
  { id: "announcements", label: "Announcements" },
] as const;

export type GraphicDesignCategoryId = (typeof GRAPHIC_DESIGN_CATEGORIES)[number]["id"];

export const CURATED_SCHOOL_PHOTOS = [
  {
    id: "campus-hero",
    label: "Sunlit School Campus",
    src: "/templates/campus-hero.jpg",
    category: "prospectus",
  },
  {
    id: "classroom-lab",
    label: "Science & Discovery Lab",
    src: "/templates/classroom-lab.jpg",
    category: "features",
  },
  {
    id: "students-circle",
    label: "Student Community Circle",
    src: "/templates/students-circle.jpg",
    category: "admissions",
  },
  {
    id: "student-celebration",
    label: "Student Celebration",
    src: "/templates/student-celebration.jpg",
    category: "events",
  },
  {
    id: "learner-portrait",
    label: "Confident Student Portrait",
    src: "/templates/learner-portrait.jpg",
    category: "admissions",
  },
] as const;

export const GRAPHIC_DESIGN_STYLES = [
  // Admissions (5)
  {
    id: "bold_admissions",
    name: "Bold Type Admissions",
    category: "admissions",
    usesPhoto: true,
    tagline: "Bold oversized type, a portrait arch and a contrasting admission ribbon",
  },
  {
    id: "community_frame",
    name: "Community Circle",
    category: "admissions",
    usesPhoto: true,
    tagline: "Full-bleed community photograph with a quiet central editorial window",
  },
  {
    id: "aurora_spotlight",
    name: "Aurora Spotlight",
    category: "admissions",
    usesPhoto: false,
    tagline: "Oversized luminous circles and bold typography on a deep brand field",
  },
  {
    id: "admissions_split_arch",
    name: "Split Arch Admissions",
    category: "admissions",
    usesPhoto: true,
    tagline: "Architectural colour split with a tall arched student portrait",
  },
  {
    id: "admissions_open_house",
    name: "Open House Invitation",
    category: "admissions",
    usesPhoto: true,
    tagline: "Centered invitation typography above an asymmetric campus photograph",
  },

  // Campus & Prospectus (5)
  {
    id: "campus_prospectus",
    name: "Campus Prospectus",
    category: "prospectus",
    usesPhoto: true,
    tagline: "Wide campus photograph with an overlapping editorial title panel",
  },
  {
    id: "editorial_magazine",
    name: "Editorial Prospectus",
    category: "prospectus",
    usesPhoto: false,
    tagline: "Warm paper, a typographic brand spine and generous editorial spacing",
  },
  {
    id: "heritage_crest",
    name: "Heritage Crest",
    category: "prospectus",
    usesPhoto: false,
    tagline: "Fine double rules, a centered crest and classic academic typography",
  },
  {
    id: "prospectus_duotone",
    name: "Modern Campus Folio",
    category: "prospectus",
    usesPhoto: true,
    tagline: "Asymmetric campus photograph with a bold numbered folio panel",
  },
  {
    id: "prospectus_pillars_grid",
    name: "Academic Pillars Card",
    category: "prospectus",
    usesPhoto: false,
    tagline: "Three staggered architectural columns and large numbered highlights",
  },

  // Why Choose Us (5)
  {
    id: "why_choose_us",
    name: "Why Choose Us Steps",
    category: "features",
    usesPhoto: true,
    tagline: "Four ascending brand-colour steps beside an arched student portrait",
  },
  {
    id: "bauhaus_grid",
    name: "Bauhaus Geometric",
    category: "features",
    usesPhoto: false,
    tagline: "Geometric circle and arch balanced with a numbered editorial list",
  },
  {
    id: "features_checklist",
    name: "Parent Promise Checklist",
    category: "features",
    usesPhoto: true,
    tagline: "Full-height learner photograph beside a clean numbered promise column",
  },
  {
    id: "features_spotlight_quote",
    name: "Academic Excellence Card",
    category: "features",
    usesPhoto: false,
    tagline: "An oversized quotation mark and expressive serif school manifesto",
  },
  {
    id: "features_stem_mosaic",
    name: "Discovery Lab Showcase",
    category: "features",
    usesPhoto: true,
    tagline: "Asymmetric laboratory photo mosaic with a contrasting caption tile",
  },

  // Student Life & Events (5)
  {
    id: "student_celebration",
    name: "Celebration Backdrop",
    category: "events",
    usesPhoto: true,
    tagline: "Immersive celebration photograph with a cinematic lower headline",
  },
  {
    id: "kinetic_poster",
    name: "Kinetic Poster",
    category: "events",
    usesPhoto: false,
    tagline: "Oversized athletic type and a slanted stripe on a vivid brand field",
  },
  {
    id: "warm_storybook",
    name: "Storybook Discovery",
    category: "events",
    usesPhoto: false,
    tagline: "Warm serif storytelling with a soft arch and a quiet circular sun",
  },
  {
    id: "events_gala_evening",
    name: "Gala & Showcase Night",
    category: "events",
    usesPhoto: false,
    tagline: "A fine architectural arch frames centered evening invitation typography",
  },
  {
    id: "events_cultural_day",
    name: "Cultural & Arts Showcase",
    category: "events",
    usesPhoto: true,
    tagline: "A circular event photograph balances large expressive display type",
  },

  // Fun Day & Activities (5)
  {
    id: "fun_day_fiesta",
    name: "Annual Fun Day Fiesta",
    category: "fun_day",
    usesPhoto: true,
    tagline: "A generous celebration arch beside an open numbered activity list",
  },
  {
    id: "sports_field_day",
    name: "Sports & Field Day",
    category: "fun_day",
    usesPhoto: true,
    tagline: "Athletic track stripes, oversized type and a full-height action photo",
  },
  {
    id: "stem_robotics_fair",
    name: "STEAM & Maker Fair",
    category: "fun_day",
    usesPhoto: true,
    tagline: "Wide laboratory photograph and an overlapping maker-fair caption",
  },
  {
    id: "arts_crafts_camp",
    name: "Creative Holiday Camp",
    category: "fun_day",
    usesPhoto: false,
    tagline: "Playful geometric accents with oversized type and an open editorial list",
  },
  {
    id: "weekend_club_carnival",
    name: "Clubs & Carnival Day",
    category: "fun_day",
    usesPhoto: false,
    tagline: "A bold carnival arch encloses a centered, high-energy invitation",
  },

  // Hiring & Careers (5)
  {
    id: "hiring_we_want_you",
    name: "We're Hiring Educators",
    category: "hiring",
    usesPhoto: true,
    tagline: "A dark recruitment column beside full-height classroom photography",
  },
  {
    id: "hiring_faculty_call",
    name: "Faculty Open Call",
    category: "hiring",
    usesPhoto: false,
    tagline: "Swiss recruitment typography with a bold plus and clear ruled details",
  },
  {
    id: "hiring_leadership_brief",
    name: "Academic Leadership Brief",
    category: "hiring",
    usesPhoto: false,
    tagline: "A fine vertical accent and elegant serif type for academic leadership",
  },
  {
    id: "hiring_campus_careers",
    name: "Grow With Our Campus",
    category: "hiring",
    usesPhoto: true,
    tagline: "A tall architectural campus photograph beside quiet career typography",
  },
  {
    id: "hiring_apply_today_card",
    name: "Quick-Apply Role Card",
    category: "hiring",
    usesPhoto: false,
    tagline: "Direct oversized recruitment typography with a contrasting action strip",
  },

  // Announcements (5)
  {
    id: "announcement_official_notice",
    name: "Official School Notice",
    category: "announcements",
    usesPhoto: false,
    tagline: "Centered school letterhead and calm serif typography for formal notices",
  },
  {
    id: "announcement_term_dates",
    name: "Term Dates & Calendar",
    category: "announcements",
    usesPhoto: false,
    tagline: "A dark calendar spine beside a spacious ruled information column",
  },
  {
    id: "announcement_urgent_banner",
    name: "Important Parent Update",
    category: "announcements",
    usesPhoto: false,
    tagline: "A prominent alert mark and high-contrast action band for parent updates",
  },
  {
    id: "announcement_achievement",
    name: "School Milestone & Pride",
    category: "announcements",
    usesPhoto: true,
    tagline: "An arched celebration photograph with a small milestone medallion",
  },
  {
    id: "announcement_newsletter",
    name: "Monthly Campus Digest",
    category: "announcements",
    usesPhoto: true,
    tagline: "Newspaper-style masthead above asymmetric campus photography and notes",
  },
] as const;

export type GraphicDesignStyleId = (typeof GRAPHIC_DESIGN_STYLES)[number]["id"];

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
