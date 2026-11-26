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
    tagline: "Airy display typography paired with an arched learner frame",
  },
  {
    id: "community_frame",
    name: "Community Circle",
    category: "admissions",
    usesPhoto: true,
    tagline: "Upward student circle photo, top crest & soft focus card",
  },
  {
    id: "aurora_spotlight",
    name: "Aurora Spotlight",
    category: "admissions",
    usesPhoto: false,
    tagline: "Luminous gradient backdrop framing a centered showcase card",
  },
  {
    id: "admissions_split_arch",
    name: "Split Arch Admissions",
    category: "admissions",
    usesPhoto: true,
    tagline: "Balanced 50/50 split with arched portrait & clear enrollment copy",
  },
  {
    id: "admissions_open_house",
    name: "Open House Invitation",
    category: "admissions",
    usesPhoto: true,
    tagline: "Warm ivory editorial invite with inset campus photo & tour CTA",
  },

  // Campus & Prospectus (5)
  {
    id: "campus_prospectus",
    name: "Campus Prospectus",
    category: "prospectus",
    usesPhoto: true,
    tagline: "Curved campus hero, 3 spacious pillars & clean contact bar",
  },
  {
    id: "editorial_magazine",
    name: "Editorial Prospectus",
    category: "prospectus",
    usesPhoto: false,
    tagline: "Warm ivory paper paired with a bold brand colour column",
  },
  {
    id: "heritage_crest",
    name: "Heritage Crest",
    category: "prospectus",
    usesPhoto: false,
    tagline: "Double-bordered academic frame with ribbon and crest badge",
  },
  {
    id: "prospectus_duotone",
    name: "Modern Campus Folio",
    category: "prospectus",
    usesPhoto: true,
    tagline: "Clean Swiss campus frame above three numbered highlights",
  },
  {
    id: "prospectus_pillars_grid",
    name: "Academic Pillars Card",
    category: "prospectus",
    usesPhoto: false,
    tagline: "Structured prospectus showcasing facilities and curriculum",
  },

  // Why Choose Us (5)
  {
    id: "why_choose_us",
    name: "Why Choose Us Steps",
    category: "features",
    usesPhoto: true,
    tagline: "Clear learner portrait beside four ascending school pillars",
  },
  {
    id: "bauhaus_grid",
    name: "Bauhaus Geometric",
    category: "features",
    usesPhoto: false,
    tagline: "Architectural colour tiles and crisp circular motifs",
  },
  {
    id: "features_checklist",
    name: "Parent Promise Checklist",
    category: "features",
    usesPhoto: true,
    tagline: "Editorial split highlighting four numbered parent advantages",
  },
  {
    id: "features_spotlight_quote",
    name: "Academic Excellence Card",
    category: "features",
    usesPhoto: false,
    tagline: "Minimal serif manifesto spotlighting core school strengths",
  },
  {
    id: "features_stem_mosaic",
    name: "Discovery Lab Showcase",
    category: "features",
    usesPhoto: true,
    tagline: "Focused science lab photography with clean facility tags",
  },

  // Student Life & Events (5)
  {
    id: "student_celebration",
    name: "Celebration Backdrop",
    category: "events",
    usesPhoto: true,
    tagline: "Full-bleed outdoor photo, sky scrim & serif greeting",
  },
  {
    id: "kinetic_poster",
    name: "Kinetic Poster",
    category: "events",
    usesPhoto: false,
    tagline: "Offset poster card with energetic campaign highlights",
  },
  {
    id: "warm_storybook",
    name: "Storybook Discovery",
    category: "events",
    usesPhoto: false,
    tagline: "Sunlit organic shapes crafted for warm family storytelling",
  },
  {
    id: "events_gala_evening",
    name: "Gala & Showcase Night",
    category: "events",
    usesPhoto: false,
    tagline: "Distinguished dark evening frame with gold accents & programme bar",
  },
  {
    id: "events_cultural_day",
    name: "Cultural & Arts Showcase",
    category: "events",
    usesPhoto: true,
    tagline: "Circular event spotlight with bold diagonal accent band",
  },

  // Fun Day & Activities (5)
  {
    id: "fun_day_fiesta",
    name: "Annual Fun Day Fiesta",
    category: "fun_day",
    usesPhoto: true,
    tagline: "Vibrant outdoor celebration with activity schedule highlights",
  },
  {
    id: "sports_field_day",
    name: "Sports & Field Day",
    category: "fun_day",
    usesPhoto: true,
    tagline: "Crisp athletic poster with bold track stripe & game highlights",
  },
  {
    id: "stem_robotics_fair",
    name: "STEAM & Maker Fair",
    category: "fun_day",
    usesPhoto: true,
    tagline: "Discovery lab photo paired with modular hands-on activity blocks",
  },
  {
    id: "arts_crafts_camp",
    name: "Creative Holiday Camp",
    category: "fun_day",
    usesPhoto: false,
    tagline: "Playful colour blocks and breathable cards for camp activities",
  },
  {
    id: "weekend_club_carnival",
    name: "Clubs & Carnival Day",
    category: "fun_day",
    usesPhoto: false,
    tagline: "Energetic carnival card featuring clubs, games & family invite",
  },

  // Hiring & Careers (5)
  {
    id: "hiring_we_want_you",
    name: "We're Hiring Educators",
    category: "hiring",
    usesPhoto: true,
    tagline: "Warm campus culture photo with clear WE'RE HIRING spotlight",
  },
  {
    id: "hiring_faculty_call",
    name: "Faculty Open Call",
    category: "hiring",
    usesPhoto: false,
    tagline: "Clean Swiss recruitment brief with open roles & apply strip",
  },
  {
    id: "hiring_leadership_brief",
    name: "Academic Leadership Brief",
    category: "hiring",
    usesPhoto: false,
    tagline: "Executive dark-slate career poster with serif display heading",
  },
  {
    id: "hiring_campus_careers",
    name: "Grow With Our Campus",
    category: "hiring",
    usesPhoto: true,
    tagline: "Arched campus frame highlighting educator culture & benefits",
  },
  {
    id: "hiring_apply_today_card",
    name: "Quick-Apply Role Card",
    category: "hiring",
    usesPhoto: false,
    tagline: "High-contrast social career card with role list & contact CTA",
  },

  // Announcements (5)
  {
    id: "announcement_official_notice",
    name: "Official School Notice",
    category: "announcements",
    usesPhoto: false,
    tagline: "Authoritative crest letterhead with crisp border & parent memo",
  },
  {
    id: "announcement_term_dates",
    name: "Term Dates & Calendar",
    category: "announcements",
    usesPhoto: false,
    tagline: "Structured two-panel calendar notice with key term milestones",
  },
  {
    id: "announcement_urgent_banner",
    name: "Important Parent Update",
    category: "announcements",
    usesPhoto: false,
    tagline: "High-clarity colour-blocked alert with bold headline & action",
  },
  {
    id: "announcement_achievement",
    name: "School Milestone & Pride",
    category: "announcements",
    usesPhoto: true,
    tagline: "Student celebration frame spotlighting awards & milestones",
  },
  {
    id: "announcement_newsletter",
    name: "Monthly Campus Digest",
    category: "announcements",
    usesPhoto: true,
    tagline: "Editorial digest pairing sunlit campus photo & key updates",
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
