import { describe, expect, it } from "vitest";
import { createBuiltInDesignPlan } from "./local-plan";

describe("createBuiltInDesignPlan", () => {
  it("creates a zero-credit plan with the selected format and exact copy", () => {
    const plan = createBuiltInDesignPlan({
      title: "Admissions",
      deliverable: "instagram_square",
      copyText: "Applications open",
    });

    expect(plan.totalCredits).toBe(0);
    expect(plan.nodes.map((node) => node.tool)).toEqual(["school_dna_template", "browser_canvas_export"]);
    expect(plan.notes.join(" ")).toContain("Applications open");
    expect(plan.notes.join(" ")).toContain("1080 × 1080");
  });
});
