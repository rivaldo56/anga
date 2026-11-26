import { describe, expect, it } from "vitest";
import { extractDesignPlan } from "./plan";

describe("extractDesignPlan", () => {
  it("returns the provider's bounded approval plan", () => {
    expect(extractDesignPlan([{ id: "event-1", type: "plan_propose", payload: {
      title: "Admissions launch",
      total_credits: 12,
      nodes: [{ id: "hero", tool: "generate_image", label: "Square admissions post", depends: [], est_credits: 12 }],
      notes: ["Uses the approved school palette"],
    } }])).toEqual({
      title: "Admissions launch",
      totalCredits: 12,
      nodes: [{ id: "hero", tool: "generate_image", label: "Square admissions post", dependsOn: [], estimatedCredits: 12 }],
      notes: ["Uses the approved school palette"],
    });
  });

  it("rejects missing, cyclic or excessive plans", () => {
    expect(() => extractDesignPlan([])).toThrow(/plan/i);
    expect(() => extractDesignPlan([{ id: "event-1", type: "plan_propose", payload: {
      title: "Bad plan", total_credits: 1,
      nodes: [{ id: "a", tool: "generate_image", depends: ["b"] }, { id: "b", tool: "generate_image", depends: ["a"] }],
    } }])).toThrow(/plan/i);
    expect(() => extractDesignPlan([{ id: "event-1", type: "plan_propose", payload: {
      title: "Too expensive", total_credits: 100_001, nodes: [{ id: "a", tool: "generate_image", depends: [] }],
    } }])).toThrow(/plan/i);
  });
});
