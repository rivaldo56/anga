import "server-only";
import { ArtifactStore } from "./artifact-store";
import type { ProductionManifest, ProductionStage } from "./manifest";

export type ReviewSection = { heading: string; body?: string; bullets?: string[] };
export type StageReview = { summary: string; facts?: Array<{ label: string; value: string }>; sections: ReviewSection[] };
export type ProductionReviews = Partial<Record<ProductionStage, StageReview>>;

type JsonObject = Record<string, unknown>;
const text = (value: unknown) => typeof value === "string" ? value : "";
const number = (value: unknown) => typeof value === "number" ? value : 0;
const strings = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const seconds = (value: unknown) => {
  const duration = number(value);
  return Number.isInteger(duration) ? `${duration}s` : `${duration.toFixed(1)}s`;
};

async function readJson(artifacts: ArtifactStore, manifest: ProductionManifest, artifactPath: string) {
  try { return await artifacts.readJson<JsonObject>(manifest.ownerId, manifest.projectId, artifactPath); }
  catch { return null; }
}

export async function loadProductionReviews(manifest: ProductionManifest, artifacts = new ArtifactStore()): Promise<ProductionReviews> {
  const reviews: ProductionReviews = {
    request: { summary: "Original production request", facts: [
      { label: "Topic", value: manifest.topic }, { label: "Audience", value: manifest.targetAudience },
      { label: "Format", value: `${manifest.targetDuration}s · ${manifest.aspectRatio} · ${manifest.targetPlatform}` },
    ], sections: [] },
  };
  const [research, strategy, script, creative, storyboard, gpu, visual, shotQc, regeneration, voice, finalQc, delivery] = await Promise.all([
    readJson(artifacts, manifest, "research/research.json"), readJson(artifacts, manifest, "strategy/content_brief.json"),
    readJson(artifacts, manifest, "script/script.json"), readJson(artifacts, manifest, "creative/creative_brief.json"),
    readJson(artifacts, manifest, "storyboard/storyboard.json"), readJson(artifacts, manifest, "colab/colab_job.json"),
    readJson(artifacts, manifest, "assets/visual_assets.json"), readJson(artifacts, manifest, "quality/shot-qc.json"),
    readJson(artifacts, manifest, "quality/regeneration.json"), readJson(artifacts, manifest, "audio/voiceover.json"),
    readJson(artifacts, manifest, "quality/final-qc.json"), readJson(artifacts, manifest, "delivery/delivery.json"),
  ]);
  if (research) reviews.research = { summary: text(research.summary) || "Research collected", facts: [{ label: "Confidence", value: text(research.confidence) || "Not recorded" }], sections: [{ heading: "Verified claims", bullets: Array.isArray(research.verifiedClaims) ? research.verifiedClaims.map((claim) => text((claim as JsonObject).claim)).filter(Boolean) : [] }, { heading: "Sources", bullets: Array.isArray(research.sources) ? research.sources.map((source) => `${text((source as JsonObject).title)} — ${text((source as JsonObject).url)}`) : [] }] };
  if (strategy) reviews.content_strategy = { summary: text(strategy.selectedHook) || "Content direction selected", facts: [{ label: "CTA", value: text(strategy.cta) }], sections: [{ heading: "Hook options", bullets: Array.isArray(strategy.hooks) ? strategy.hooks.map((hook) => `${text((hook as JsonObject).text)} (${number((hook as JsonObject).score)}/100)`) : [] }] };
  if (script) reviews.script = { summary: "Narration and timing", facts: [{ label: "Attribution", value: text(script.attribution) }], sections: [{ heading: "Narration", body: text(script.narration) }] };
  if (creative) reviews.creative_brief = { summary: text(creative.visualStyle) || "Creative direction", facts: [{ label: "Mood", value: text(creative.mood) }, { label: "Pacing", value: text(creative.pacing) }], sections: [{ heading: "Palette", bullets: strings(creative.palette) }] };
  if (storyboard) {
    const shots = Array.isArray(storyboard.shots) ? storyboard.shots as JsonObject[] : [];
    reviews.storyboard = { summary: `${shots.length} planned scenes`, sections: shots.map((shot) => ({ heading: `Scene ${number(shot.sceneNumber)} · ${seconds(shot.durationSeconds)}`, body: [text(shot.narration), text(shot.visualDescription)].filter(Boolean).join("\n") })) };
    reviews.user_approval = { summary: "Approve the script and storyboard shown above", sections: [] };
  }
  if (gpu) reviews.gpu_preflight = { summary: text(gpu.note) || "Compute route checked", facts: [{ label: "GPU required", value: gpu.gpuRequired ? "Yes" : "No" }], sections: [] };
  if (visual) reviews.asset_generation = { summary: text(visual.note) || "Visual assets prepared", facts: [{ label: "Route", value: text(visual.route) }], sections: [] };
  if (shotQc) reviews.shot_quality_control = { summary: `Technical readiness ${number(shotQc.score)}/100`, facts: [{ label: "Action", value: text(shotQc.action) }], sections: [{ heading: "Technical issues", bullets: strings(shotQc.issues) }, { heading: "Creative review", body: "This check confirms files and layout metadata only. Human or configured vision-model review is still required for brand fit, factual accuracy and visual quality." }] };
  if (regeneration) reviews.regeneration = { summary: text(regeneration.reason) || "Regeneration decision recorded", sections: [] };
  if (voice) reviews.voiceover = { summary: "Narration generated", facts: [{ label: "Provider", value: text(voice.provider) }, { label: "Licence", value: text(voice.licence) }], sections: [] };
  if (manifest.productionStages.subtitles.artifactPaths.length) reviews.subtitles = { summary: "Timed captions generated", facts: [{ label: "File", value: manifest.productionStages.subtitles.artifactPaths[0] }], sections: [] };
  if (manifest.productionStages.video_assembly.artifactPaths.length) reviews.video_assembly = { summary: "Previewable MP4 assembled", sections: [] };
  if (finalQc) reviews.final_quality_control = { summary: finalQc.valid ? "Final media passed validation" : "Final media needs attention", facts: [{ label: "Duration", value: `${number(finalQc.duration)}s` }, { label: "Resolution", value: `${number((finalQc.video as JsonObject)?.width)}×${number((finalQc.video as JsonObject)?.height)}` }], sections: [] };
  if (delivery) reviews.final_delivery = { summary: "Final Reel prepared for review and download", facts: [{ label: "Output", value: text(delivery.outputPath) }], sections: [] };
  return reviews;
}
