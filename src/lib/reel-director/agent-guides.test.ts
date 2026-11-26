import { describe, expect, it } from "vitest";
import { AGENT_GUIDES, STAGE_AGENT, agentReceipt } from "./agent-guides";
import { PRODUCTION_STAGE_ORDER } from "./manifest";

describe("Reel Director agent guides", () => {
  it("assigns every substantive production stage to a versioned guide", () => {
    const substantive = PRODUCTION_STAGE_ORDER.filter((stage) => !["request", "user_approval"].includes(stage));
    expect(Object.keys(STAGE_AGENT).sort()).toEqual([...substantive].sort());
    for (const stage of substantive) {
      const receipt = agentReceipt(stage);
      expect(receipt.guideVersion).toMatch(/^\d+\.\d+\.\d+$/);
      expect(receipt.nonNegotiables.length).toBeGreaterThanOrEqual(3);
      expect(receipt.sources.length).toBeGreaterThan(0);
    }
  });

  it("makes duration and semantic motion non-negotiable for the responsible agents", () => {
    expect(AGENT_GUIDES.script_writer.nonNegotiables.join(" ")).toMatch(/target duration/i);
    expect(AGENT_GUIDES.video_director.nonNegotiables.join(" ")).toMatch(/narration|semantic/i);
    expect(AGENT_GUIDES.quality_controller.nonNegotiables.join(" ")).toMatch(/cut|watch/i);
  });
});
