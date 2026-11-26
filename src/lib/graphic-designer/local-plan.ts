import type { GraphicDesignPlan } from "./plan";

const dimensions = {
  instagram_square: "1080 × 1080",
  instagram_portrait: "1080 × 1350",
  story: "1080 × 1920",
  landscape_banner: "1200 × 628",
  a4_flyer: "2480 × 3508",
} as const;

export function createBuiltInDesignPlan(input: {
  title: string;
  deliverable: keyof typeof dimensions;
  copyText: string;
}): GraphicDesignPlan {
  return {
    title: `${input.title} built-in branded design`,
    totalCredits: 0,
    nodes: [
      { id: "compose", tool: "school_dna_template", label: "Compose with School DNA", dependsOn: [], estimatedCredits: 0 },
      { id: "export", tool: "browser_canvas_export", label: `Export ${dimensions[input.deliverable]}`, dependsOn: ["compose"], estimatedCredits: 0 },
    ],
    notes: [
      `Output size: ${dimensions[input.deliverable]}.`,
      input.copyText ? `Exact copy: ${input.copyText}` : "No required copy was supplied.",
      "This built-in path runs in Anga and does not call or charge an image provider.",
    ],
  };
}
