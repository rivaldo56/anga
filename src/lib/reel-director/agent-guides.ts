import type { ProductionStage } from "./manifest";

type AgentGuide = {
  version: string;
  role: string;
  sources: string[];
  nonNegotiables: string[];
};

const INSTAGRAM_SKILLS = "Instagram Agent Skills d03c56bb598be770c60b201f94237e5d1a4268a6";
const HIGGSFIELD_PLAYBOOK = "Higgsfield Content Pipeline 04fa29f38eed0c7e0989ead7fc962d5a1cc05409";
const OPEN_HIGGSFIELD = "Open Higgsfield Skills 5a1a2d492540d349a2d84d413e4b71f88aa94519";

export const AGENT_GUIDES = {
  researcher: { version: "1.0.0", role: "Content Research Agent", sources: [INSTAGRAM_SKILLS], nonNegotiables: ["Use attributable sources.", "Separate verified claims from interpretation.", "Never fabricate URLs or trend evidence."] },
  strategist: { version: "1.0.0", role: "Content Strategist", sources: [INSTAGRAM_SKILLS], nonNegotiables: ["Generate and score multiple hooks.", "Open with tension, result, or visual proof.", "Optimize for retention without engagement bait."] },
  script_writer: { version: "1.0.0", role: "Script Writer", sources: [INSTAGRAM_SKILLS], nonNegotiables: ["Write to the configured target duration and calibrated voice pace.", "Reserve time for the payoff and complete ending.", "Every spoken beat must have a filmable visual action."] },
  video_director: { version: "1.0.0", role: "Creative and Video Director", sources: [HIGGSFIELD_PLAYBOOK, OPEN_HIGGSFIELD], nonNegotiables: ["Direct motion from narration semantics, not scene number.", "Specify subject action, background action, camera intent, continuity, transition, and negative constraints.", "Reject repeated generic drift and static-photo movement."] },
  production_operator: { version: "1.0.0", role: "Video Production Agent", sources: [OPEN_HIGGSFIELD], nonNegotiables: ["Preflight the selected route and dependencies.", "Checkpoint every completed asset and keep stages resumable.", "Never report a GPU or model integration as active when it was skipped."] },
  audio_editor: { version: "1.0.0", role: "Voice and Subtitle Editor", sources: [OPEN_HIGGSFIELD], nonNegotiables: ["Fit the complete narration inside the hard timeline.", "Keep captions synchronized to the fitted audio.", "Protect an audible ending hold; never trim spoken words."] },
  quality_controller: { version: "1.0.0", role: "Quality Control Agent", sources: [INSTAGRAM_SKILLS, HIGGSFIELD_PLAYBOOK, OPEN_HIGGSFIELD], nonNegotiables: ["Reject any cut-off narration or caption.", "Ask whether the opening and visual progression are worth watching.", "Reject blank, static, repetitive, irrelevant, or technically invalid output."] },
} as const satisfies Record<string, AgentGuide>;

export type AgentGuideId = keyof typeof AGENT_GUIDES;

export const STAGE_AGENT: Partial<Record<ProductionStage, AgentGuideId>> = {
  research: "researcher",
  content_strategy: "strategist",
  script: "script_writer",
  creative_brief: "video_director",
  storyboard: "video_director",
  gpu_preflight: "production_operator",
  asset_generation: "production_operator",
  shot_quality_control: "quality_controller",
  regeneration: "production_operator",
  voiceover: "audio_editor",
  subtitles: "audio_editor",
  video_assembly: "production_operator",
  final_quality_control: "quality_controller",
  final_delivery: "production_operator",
};

export function agentReceipt(stage: ProductionStage) {
  const agentId = STAGE_AGENT[stage];
  if (!agentId) throw new Error(`No agent guide is assigned to ${stage}`);
  const guide = AGENT_GUIDES[agentId];
  return { agentId, role: guide.role, guideVersion: guide.version, sources: [...guide.sources], nonNegotiables: [...guide.nonNegotiables] };
}
