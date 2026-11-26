import "server-only";
import { productionManifestSchema, type ProductionManifest } from "./manifest";
import type { StageHandlers } from "./pipeline";
import { MediaWikiResearchProvider, type TopicResearch } from "./providers/topic-research";
import { PiperTtsProvider } from "./providers/piper-tts";
import { FfmpegWorker } from "./workers/ffmpeg";
import { buildTimedCaptions, captionsToSrt } from "./captions";
import { evaluateCreativeQuality } from "./creative-quality";
import { directShot } from "./director";
import { agentReceipt } from "./agent-guides";
import { evaluateSemanticQuality, type SemanticJudge } from "./semantic-quality";
import { createOpenCreativeProvider } from "./providers/open-creative";
import { OpenMediaWorker } from "./workers/open-media";
import { OpenVisualQualityJudge } from "./visual-quality";

type ResearchProvider = { research(topic: string): Promise<TopicResearch> };
type OpenCreativeProvider = ReturnType<typeof createOpenCreativeProvider>;
type MediaWorker = Pick<OpenMediaWorker, "submit" | "poll" | "download">;
type LocalStageOptions = { researchProvider?: ResearchProvider; voiceProvider?: PiperTtsProvider; ffmpegWorker?: FfmpegWorker; semanticJudge?: SemanticJudge; creativeProvider?: OpenCreativeProvider; mediaWorker?: MediaWorker; visualJudge?: OpenVisualQualityJudge };
export const OPEN_VIDEO_MODELS = ["Wan-AI/Wan2.2-TI2V-5B", "Lightricks/LTX-Video-0.9.8-13B-distilled"] as const;

export type ContentBrief = {
  hooks: Array<{ text: string; score: number; rationale: string }>;
  selectedHook: string; targetAudience: string; idealDuration: number; cta: string; sourceUrl: string; limitations: string[];
};
export type ScriptDocument = { title: string; narration: string; sourceUrl: string; attribution: string; factualClaims?: Array<{ claim: string; sourceIds: string[] }>; segments: Array<{ start: number; end: number; text: string }> };

function cleanText(value: string, max = 360) {
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function splitForVisualBeats(sentence: string, maximumWords = 20) {
  const words = sentence.split(/\s+/).filter(Boolean);
  if (words.length <= maximumWords) return [sentence];
  return Array.from({ length: Math.ceil(words.length / maximumWords) }, (_, index) => words.slice(index * maximumWords, (index + 1) * maximumWords).join(" "));
}

function segmentsForNarration(narration: string, duration: number) {
  const raw = (narration.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [narration])
    .flatMap((sentence) => splitForVisualBeats(sentence));
  const sentences = raw.reduce<string[]>((result, sentence) => {
    const previous = result.at(-1);
    return previous && previous.split(/\s+/).length < 4 ? [...result.slice(0, -1), `${previous} ${sentence}`] : [...result, sentence];
  }, []);
  const totalWords = Math.max(1, sentences.reduce((sum, sentence) => sum + sentence.split(/\s+/).length, 0));
  let cursor = 0;
  return sentences.map((sentence, index) => {
    const start = cursor;
    cursor = index === sentences.length - 1 ? duration : cursor + duration * sentence.split(/\s+/).length / totalWords;
    return { start: Math.round(start * 10) / 10, end: Math.round(cursor * 10) / 10, text: sentence };
  });
}

function applyManifestPatch(manifest: ProductionManifest, patch: Partial<Pick<ProductionManifest, "shots" | "assets" | "modelsUsed" | "qualityReports" | "outputPath">>) {
  return productionManifestSchema.parse({ ...manifest, ...patch, updatedAt: new Date().toISOString() });
}

function makeBrief(manifest: ProductionManifest, research: TopicResearch): ContentBrief {
  const subject = /rain/i.test(manifest.topic) ? "rain" : manifest.topic.replace(/^(explain|show|teach)\s+/i, "").split(/\s+/).slice(0, 7).join(" ");
  const candidates = /rain/i.test(subject) ? [
    "Freeze! That raindrop may have been ocean water yesterday.", "Wait—how did the ocean get into the sky without wings?",
    "Look up: that cloud is running an invisible water factory.", "Why do some clouds rain while others float away?", "Follow one drop through the water cycle.",
  ] : [`Wait—think you know ${subject}? Most people miss this.`, `Watch ${subject} make sense in ${manifest.targetDuration} seconds.`, `The simple science behind ${subject}.`, `Can you explain ${subject} to a child?`, `One everyday clue that reveals ${subject}.`];
  const hooks = candidates.map((text, index) => ({ text, score: 90 - index * 3, rationale: "Heuristic score based on clarity, curiosity and audience relevance; it does not predict views." }));
  return { hooks, selectedHook: hooks[0].text, targetAudience: manifest.targetAudience, idealDuration: manifest.targetDuration,
    cta: "Save this explainer and share what you want to learn next.", sourceUrl: research.sources[0].url, limitations: research.limitations };
}

export function buildScriptDocument(manifest: ProductionManifest, research: TopicResearch, brief: ContentBrief): ScriptDocument {
  // The configured Piper voice reads this style at about 185-195 words per minute.
  // Match that pace at script creation instead of padding a short read with silence.
  const targetWords = Math.max(12, Math.round((manifest.targetDuration - 1.5) * (manifest.targetDuration <= 20 ? 2.35 : 2.15)));
  const hook = cleanText(brief.selectedHook, 120);
  const cta = cleanText(brief.cta, 100);
  const rainOpening = [
    brief.selectedHook,
    "So how did the ocean get into the sky without wings?",
  ];
  const rainBody = [
    "The Sun hits oceans, lakes and puddles like an invisible launch button.",
    "Water molecules speed up, escape as invisible vapour, and race upward with warm air.",
    "But then the sky turns cold. The vapour grabs tiny particles and snaps back into microscopic droplets.",
    "Billions crowd together. That is a cloud: not a floating sponge, but a huge swarm of water.",
    "Here’s the problem: every tiny droplet is too light to fall, so rising air keeps it floating.",
    "The droplets collide. They stick, grow, wobble, and crash into even more droplets.",
    "Every collision makes the drop heavier while the cloud tries to keep it in the air.",
    "Then the balance breaks. The moment a drop gets too heavy, gravity says, mine.",
    "It plunges, joins other drops on the way down, and suddenly: rain.",
    "Some drops vanish back into vapour. Others splash into rivers, soil, leaves and lakes.",
    "Plants drink it, rivers carry it, and underground water quietly travels back toward the ocean.",
    "Then sunlight hits the reset button and launches the same water into the sky again.",
    "Sky, ground, ocean, repeat. One endless chase powered by sunlight and gravity.",
  ];
  const rainClosing = [
    "Next time rain taps your face, remember: you just met a tiny world traveller.",
    brief.cta,
  ];
  const rainSelection = [...rainOpening];
  for (const sentence of rainBody) {
    const nextCount = [...rainSelection, sentence, ...rainClosing].join(" ").split(/\s+/).length;
    if (nextCount > targetWords * 1.04) break;
    rainSelection.push(sentence);
  }
  rainSelection.push(...rainClosing);
  const moonNarration = "Why does the Moon seem to change shape? It is not Earth’s shadow, and the Moon does not make its own light. Half of the Moon is always illuminated by the Sun. What changes is how much of that bright half we can see from Earth. At new moon, the Moon is between Earth and the Sun, so the lit side faces away from us. As the Moon moves along its orbit, a thin waxing crescent appears and grows. At first quarter, we see half of the visible disk lit. It keeps growing through waxing gibbous until the Moon reaches the far side of Earth and the lit half faces us: a full moon. Then the pattern reverses. The bright area shrinks through waning gibbous, last quarter, and waning crescent before returning to new moon. Earth’s shadow only covers the Moon during a lunar eclipse, not during ordinary phases. One full phase cycle takes about twenty-nine and a half days. Moon phases come from sunlight, the Moon’s orbit, and our changing viewing angle from Earth.";
  if (/moon/i.test(manifest.topic) && /phase/i.test(manifest.topic)) {
    return { title: manifest.title, narration: moonNarration, sourceUrl: brief.sourceUrl, attribution: `Source: ${research.sources[0].title} — ${brief.sourceUrl}`, segments: segmentsForNarration(moonNarration, manifest.targetDuration) };
  }
  const available = (/rain/i.test(manifest.topic) ? rainSelection.join(" ") : research.summary.replace(/\s+/g, " ").trim()).split(" ");
  const bodyWordTarget = Math.max(12, targetWords - hook.split(" ").length - cta.split(" ").length);
  const sourceSummary = (/rain/i.test(manifest.topic) ? available : available.slice(0, bodyWordTarget)).join(" ").replace(/\s+([,.!?;:])/g, "$1");
  const narration = /rain/i.test(manifest.topic) ? sourceSummary : `${hook} ${sourceSummary} ${cta}`;
  const segments = segmentsForNarration(narration, manifest.targetDuration);
  return { title: manifest.title, narration, sourceUrl: brief.sourceUrl, attribution: `Source: ${research.sources[0].title} — ${brief.sourceUrl}`, segments };
}

export function createLocalStageHandlers(options: LocalStageOptions = {}): StageHandlers {
  const researchProvider = options.researchProvider ?? new MediaWikiResearchProvider();
  const voiceProvider = options.voiceProvider ?? new PiperTtsProvider();
  const ffmpeg = options.ffmpegWorker ?? new FfmpegWorker();
  return {
    research: async ({ manifest, artifactStore }) => {
      const research = { ...await researchProvider.research(manifest.topic), agent: agentReceipt("research") };
      const artifact = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "research/research.json", research);
      return { artifactPaths: [artifact.path] };
    },
    content_strategy: async ({ manifest, artifactStore }) => {
      const research = await artifactStore.readJson<TopicResearch>(manifest.ownerId, manifest.projectId, "research/research.json");
      const fallback = makeBrief(manifest, research);
      const generated = options.creativeProvider ? await options.creativeProvider.generateStrategy({
        topic: manifest.topic, targetAudience: manifest.targetAudience,
        schoolDnaSnapshot: manifest.productionBrief?.school ?? {},
      }) : null;
      const brief = { ...fallback,
        ...(generated ? {
          hooks: generated.hooks.map((text, index) => ({ text, score: 90 - index * 3, rationale: "Open-weight creative candidate; human approval required." })),
          selectedHook: generated.selectedHook, cta: generated.callToAction, narrativeAngle: generated.narrativeAngle,
        } : { degradedMode: "deterministic_strategy_fallback" }),
        agent: agentReceipt("content_strategy") };
      const artifact = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "strategy/content_brief.json", brief);
      return { artifactPaths: [artifact.path] };
    },
    script: async ({ manifest, artifactStore }) => {
      const [research, brief] = await Promise.all([
        artifactStore.readJson<TopicResearch>(manifest.ownerId, manifest.projectId, "research/research.json"),
        artifactStore.readJson<ContentBrief>(manifest.ownerId, manifest.projectId, "strategy/content_brief.json"),
      ]);
      const generated = options.creativeProvider ? await options.creativeProvider.generateScript({
        topic: manifest.topic, targetAudience: manifest.targetAudience, sourceIds: research.sources.map((source) => source.url),
      }) : null;
      const script = generated ? {
        title: generated.title, narration: generated.narration, sourceUrl: brief.sourceUrl,
        attribution: `Sources: ${research.sources.map((source) => `${source.title} — ${source.url}`).join("; ")}`,
        factualClaims: generated.factualClaims,
        segments: segmentsForNarration(generated.narration, manifest.targetDuration),
      } : buildScriptDocument(manifest, research, brief);
      const json = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "script/script.json", { ...script, agent: agentReceipt("script") });
      const markdown = await artifactStore.writeText(manifest.ownerId, manifest.projectId, "script/script.md", `# ${manifest.title}\n\n${script.narration}\n\n${script.attribution}\n`);
      return { artifactPaths: [json.path, markdown.path] };
    },
    creative_brief: async ({ manifest, artifactStore }) => {
      const styleDirection = {
        cinematic: { palette: ["#050913", "#12395b", "#ffbf69"], mood: "dramatic, immersive and emotionally paced", camera: "cinematic push-ins, parallax depth and motivated light sweeps" },
        whiteboard: { palette: ["#fffdf7", "#18323a", "#ee675c"], mood: "clear, curious and hand-crafted", camera: "marker-draw reveals, guided pans and diagram transformations" },
        minimal: { palette: ["#f4f7f6", "#18323a", "#0f766e"], mood: "clean, confident and focused", camera: "precise scale changes, negative space and restrained transitions" },
        illustrated: { palette: ["#071f2c", "#5cc8ff", "#f7c85b", "#7ee1d2"], mood: "curious, energetic and playful", camera: "independent character bounce, accent drift and animated scene transitions" },
      }[manifest.visualStyle];
      const brief = { agent: agentReceipt("creative_brief"), visualStyle: manifest.visualStyle, palette: styleDirection.palette, mood: styleDirection.mood,
        pacing: "a new animated visual beat every three to five seconds", cameraMovement: styleDirection.camera, continuity: "consistent visual system, palette and source attribution", route: "open_model_video" };
      const artifact = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "creative/creative_brief.json", brief);
      return { artifactPaths: [artifact.path] };
    },
    storyboard: async ({ manifest, artifactStore }) => {
      const [script, research, brief] = await Promise.all([
        artifactStore.readJson<ScriptDocument>(manifest.ownerId, manifest.projectId, "script/script.json"),
        artifactStore.readJson<TopicResearch>(manifest.ownerId, manifest.projectId, "research/research.json"),
        artifactStore.readJson<ContentBrief>(manifest.ownerId, manifest.projectId, "strategy/content_brief.json"),
      ]);
      const shots = script.segments.map((segment, index) => {
        const direction = directShot(segment.text, index + 1, script.segments.length, { topic: manifest.topic, visualStyle: manifest.visualStyle });
        return ({
        id: `shot-${index + 1}`, sceneNumber: index + 1, durationSeconds: segment.end - segment.start, narration: segment.text,
        visualDescription: direction.visualDescription, imagePrompt: direction.imagePrompt, videoPrompt: direction.videoPrompt,
        cameraAngle: direction.motionPreset === "condense" ? "macro illustration" : "cinematic editorial illustration", cameraMovement: direction.cameraMovement, lighting: "bright dimensional graphic lighting with motivated direction",
        environment: "continuous topic-aware illustrated world", subject: segment.text, composition: "one dominant visual idea above a caption-safe lower third", transition: direction.transition,
        soundEffects: [], musicCues: [], aspectRatio: manifest.aspectRatio, modelId: OPEN_VIDEO_MODELS[0], status: "pending" as const,
        outputFile: null, generationAttempts: 0, qualityScore: null, errors: [], retryHistory: [],
      }); });
      const artifact = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "storyboard/storyboard.json", { agent: agentReceipt("storyboard"), shots, editable: true });
      const preproduction = evaluateCreativeQuality({
        topic: manifest.topic, sourceTitle: research.sources[0].title, sourceSummary: research.summary,
        visualRoute: "open_model_video", sceneCount: shots.length, motionLayerCount: shots.length,
        voiceProvider: "piper-preflight", targetDuration: manifest.targetDuration, audioDuration: manifest.targetDuration * 0.96,
        captionEnd: manifest.targetDuration * 0.96, videoDuration: manifest.targetDuration, maximumCaptionWords: 6,
        videoValid: true, frameDifferenceScore: 0.35, darkFrameRatio: 0, selectedHook: brief.selectedHook,
        narration: script.narration, shotDurations: shots.map((shot) => shot.durationSeconds),
      });
      const quality = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "quality/preproduction-qc.json", { agent: agentReceipt("storyboard"), ...preproduction });
      const restartFrom = preproduction.restartFrom;
      if (!preproduction.passed && restartFrom && ["research", "content_strategy", "script"].includes(restartFrom)) {
        return { artifactPaths: [artifact.path, quality.path], manifest: applyManifestPatch(manifest, { shots }), restartFrom, restartReason: preproduction.issues.join(" | ").slice(0, 100) };
      }
      return { artifactPaths: [artifact.path, quality.path], manifest: applyManifestPatch(manifest, { shots }) };
    },
    gpu_preflight: async ({ manifest, artifactStore }) => {
      const artifact = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "colab/colab_job.json", {
        agent: agentReceipt("gpu_preflight"), projectId: manifest.projectId, status: options.mediaWorker ? "open_media_worker_ready" : "open_media_worker_missing", gpuRequired: true,
        modelIds: [...OPEN_VIDEO_MODELS],
        note: options.mediaWorker ? "Wan generates each approved shot first; LTX retries any rejected shot. Every clip is checksum-verified before assembly." : "The open video model worker is required; static graphics fallback is disabled.",
      });
      return options.mediaWorker ? { artifactPaths: [artifact.path] } : { artifactPaths: [artifact.path], skipReason: "open_media_worker_not_configured" };
    },
    asset_generation: async ({ manifest, artifactStore }) => {
      const variant = manifest.recoveryFlags.filter((flag) => flag.startsWith("creative_retry:")).length;
      if (options.mediaWorker) {
        const checkpoint = await artifactStore.readJson<{ route?: string; variant?: number; completedScenes?: string[] }>(manifest.ownerId, manifest.projectId, "assets/generation-checkpoint.json").catch(() => null);
        const reusableScenes = checkpoint?.route === "open_model_video" && checkpoint.variant === variant
          ? new Set(checkpoint.completedScenes ?? [])
          : new Set<string>();
        const clips = [];
        const usedModels = new Set<string>();
        for (const shot of manifest.shots) {
          const clipPath = `assets/generated/scene-${shot.sceneNumber}.mp4`;
          if (reusableScenes.has(clipPath) && await artifactStore.exists(manifest.ownerId, manifest.projectId, clipPath)) {
            const reusable = await artifactStore.describe(manifest.ownerId, manifest.projectId, clipPath);
            if (reusable.bytes >= 10_000) {
              clips.push(reusable);
              await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "assets/generation-checkpoint.json", { route: "open_model_video", variant, completedScenes: clips.map((clip) => clip.path), totalScenes: manifest.shots.length, updatedAt: new Date().toISOString() });
              continue;
            }
          }
          let bytes: Uint8Array | undefined;
          let lastError: unknown;
          for (const modelId of OPEN_VIDEO_MODELS) {
            try {
              const submitted = await options.mediaWorker.submit({
                idempotencyKey: `${manifest.projectId}.${shot.id}.${variant}.${modelId.includes("LTX") ? "ltx" : "wan"}`,
                modelId, revision: "main",
                prompt: `${shot.videoPrompt} Visual style: ${manifest.visualStyle}. Vertical educational short, continuous meaningful subject and camera motion, no captions, no watermark, no static frame.`,
                seed: 10_000 + shot.sceneNumber + variant * 100, inputs: [],
                budget: { maxGpuSeconds: Math.max(60, Math.ceil(shot.durationSeconds * 30)), maxOutputBytes: 100_000_000 },
              });
              const completed = await options.mediaWorker.poll(submitted.jobId);
              bytes = await options.mediaWorker.download(submitted.jobId, completed.result);
              usedModels.add(modelId);
              break;
            } catch (error) { lastError = error; }
          }
          if (!bytes) throw lastError instanceof Error ? lastError : new Error("All open video models failed");
          clips.push(await artifactStore.writeBytes(manifest.ownerId, manifest.projectId, clipPath, bytes));
          await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "assets/generation-checkpoint.json", { route: "open_model_video", variant, completedScenes: clips.map((clip) => clip.path), totalScenes: manifest.shots.length, updatedAt: new Date().toISOString() });
        }
        const metadata = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "assets/visual_assets.json", { agent: agentReceipt("asset_generation"), route: "open_model_video", visualStyle: manifest.visualStyle, generated: true, sceneCount: clips.length, motionLayerCount: 0, modelIds: [...usedModels], variant });
        const assets = clips.map((artifact) => ({ id: crypto.randomUUID(), type: "generated_video", path: artifact.path, checksum: artifact.checksum }));
        return { artifactPaths: [...clips.map((artifact) => artifact.path), metadata.path], manifest: applyManifestPatch(manifest, { assets: [...manifest.assets.filter((asset) => asset.type !== "motion_layer" && asset.type !== "generated_video"), ...assets], modelsUsed: [...manifest.modelsUsed, ...[...usedModels].map((id) => ({ id, task: "video_generation" as const, licence: id.startsWith("Wan-AI/") ? "Apache-2.0" : "Open weights" }))] }) };
      }
      throw new Error("Open video model worker is required; static graphics fallback is disabled");
    },
    shot_quality_control: async ({ manifest, artifactStore }) => {
      const generatedClips = manifest.assets.filter((asset) => asset.type === "generated_video");
      const sceneAssets = manifest.assets.filter((asset) => asset.type === "motion_layer");
      const hasGeneratedRoute = generatedClips.length === manifest.shots.length;
      const issues = !hasGeneratedRoute && sceneAssets.length < manifest.shots.length * 3 ? ["Every shot requires a generated clip or background, subject and accent motion layers."] : [];
      let visualAssessment = null;
      const qcArtifacts: string[] = [];
      if (hasGeneratedRoute && options.visualJudge) {
        const frames = [];
        for (const shot of manifest.shots) {
          const clip = generatedClips.find((asset) => asset.path.endsWith(`scene-${shot.sceneNumber}.mp4`));
          if (!clip) throw new Error(`Generated clip is missing for scene ${shot.sceneNumber}`);
          const frame = await ffmpeg.extractQcFrame(manifest, artifactStore, clip.path, `quality/frames/scene-${shot.sceneNumber}.jpg`, Math.min(1.7, shot.durationSeconds / 2));
          frames.push(frame);
          qcArtifacts.push(frame.path);
        }
        const sheet = await ffmpeg.createContactSheet(manifest, artifactStore, frames.map((frame) => frame.path), "quality/generated-scenes-contact-sheet.jpg");
        qcArtifacts.push(sheet.path);
        const bytes = await artifactStore.readBytes(manifest.ownerId, manifest.projectId, sheet.path);
        visualAssessment = await options.visualJudge.inspect({ bytes, checksum: sheet.checksum, visualStyle: manifest.visualStyle, sceneNumber: 0, expectedVisual: manifest.shots.map((shot) => `Panel ${shot.sceneNumber}: ${shot.visualDescription}`).join(" | ") });
        if (!visualAssessment.passed) issues.push(...visualAssessment.issues.map((issue) => `Visual model QC: ${issue}`));
      }
      const report = { agent: agentReceipt("shot_quality_control"), scope: "technical_and_visual_readiness", score: visualAssessment ? visualAssessment.score : issues.length ? 40 : 88, issues, action: issues.length ? "regenerate" : "accept", checks: [hasGeneratedRoute ? "generated-video clip count and checksum" : "motion-layer file count", ...(visualAssessment ? ["Qwen3-VL contact-sheet inspection"] : [])], visualAssessment, creativeReviewRequired: true };
      const artifact = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "quality/shot-qc.json", report);
      const patched = applyManifestPatch(manifest, { qualityReports: [...manifest.qualityReports, { scope: "shots", score: report.score, issues: report.issues, action: report.action }], modelsUsed: visualAssessment ? [...manifest.modelsUsed, { id: visualAssessment.modelId, task: "visual_quality_control", licence: "Apache-2.0" }] : manifest.modelsUsed });
      if (issues.length) return { artifactPaths: [...qcArtifacts, artifact.path], manifest: patched, restartFrom: "asset_generation", restartReason: issues.join(" | ").slice(0, 100) };
      return { artifactPaths: [...qcArtifacts, artifact.path], manifest: patched };
    },
    regeneration: async ({ manifest, artifactStore }) => {
      const artifact = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "quality/regeneration.json", { agent: agentReceipt("regeneration"), required: false, reason: "Shot QC passed." });
      return { artifactPaths: [artifact.path], skipReason: "shot_qc_passed_no_regeneration_needed" };
    },
    voiceover: async ({ manifest, artifactStore }) => {
      const script = await artifactStore.readJson<ScriptDocument>(manifest.ownerId, manifest.projectId, "script/script.json");
      if (!voiceProvider.isConfigured()) throw new Error("Natural Piper narration is required; the low-quality fallback is disabled");
      await voiceProvider.synthesize(manifest, artifactStore, script.narration, "audio/voiceover-raw.wav");
      const fitted = await ffmpeg.fitNarrationToTimeline(manifest, artifactStore, "audio/voiceover-raw.wav", "audio/voiceover.wav");
      const artifact = await artifactStore.describe(manifest.ownerId, manifest.projectId, "audio/voiceover.wav");
      const provider = "piper-lessac-medium";
      const licence = voiceProvider.modelLicence!;
      const metadata = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "audio/voiceover.json", { agent: agentReceipt("voiceover"), provider, licence, openSource: true, ...fitted, targetDuration: manifest.targetDuration });
      return { artifactPaths: [artifact.path, metadata.path], manifest: applyManifestPatch(manifest, { modelsUsed: [...manifest.modelsUsed, { id: provider, task: "voiceover", licence }] }) };
    },
    subtitles: async ({ manifest, artifactStore }) => {
      const script = await artifactStore.readJson<ScriptDocument>(manifest.ownerId, manifest.projectId, "script/script.json");
      const voice = manifest.productionStages.voiceover.artifactPaths.find((item) => item.endsWith(".wav"));
      if (!voice) throw new Error("Narration audio is required before caption timing");
      const audioDuration = await ffmpeg.audioDuration(manifest, artifactStore, voice);
      const cues = buildTimedCaptions(script.narration, audioDuration);
      const artifact = await artifactStore.writeText(manifest.ownerId, manifest.projectId, "captions/captions.srt", captionsToSrt(cues));
      const timing = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "captions/timing.json", { agent: agentReceipt("subtitles"), audioDuration, captionEnd: cues.at(-1)?.end ?? 0, maximumCaptionWords: Math.max(...cues.map((cue) => cue.words.length)) });
      return { artifactPaths: [artifact.path, timing.path] };
    },
    video_assembly: async ({ manifest, artifactStore }) => {
      const voice = manifest.productionStages.voiceover.status === "completed" ? manifest.productionStages.voiceover.artifactPaths.find((item) => item.endsWith(".wav")) : undefined;
      const generatedClips = manifest.shots.map((shot) => manifest.assets.find((asset) => asset.type === "generated_video" && asset.path.endsWith(`scene-${shot.sceneNumber}.mp4`))?.path ?? "");
      if (generatedClips.every(Boolean)) {
        const artifact = await ffmpeg.renderGeneratedClips(manifest, artifactStore, generatedClips, "captions/captions.srt", "render/final.mp4", voice);
        return { artifactPaths: [artifact.path], manifest: applyManifestPatch(manifest, { assets: [...manifest.assets, { id: crypto.randomUUID(), type: "video", path: artifact.path, checksum: artifact.checksum }] }) };
      }
      throw new Error("Generated model clips are missing; static graphics assembly is disabled");
    },
    final_quality_control: async ({ manifest, artifactStore }) => {
      const inspection = await ffmpeg.inspect(manifest, artifactStore, "render/final.mp4");
      const [research, brief, script, visual, voice, timing, frameDifferenceScore, darkFrameRatio] = await Promise.all([
        artifactStore.readJson<TopicResearch>(manifest.ownerId, manifest.projectId, "research/research.json"),
        artifactStore.readJson<ContentBrief>(manifest.ownerId, manifest.projectId, "strategy/content_brief.json"),
        artifactStore.readJson<ScriptDocument>(manifest.ownerId, manifest.projectId, "script/script.json"),
        artifactStore.readJson<{ route: string; sceneCount: number; motionLayerCount: number }>(manifest.ownerId, manifest.projectId, "assets/visual_assets.json"),
        artifactStore.readJson<{ provider: string }>(manifest.ownerId, manifest.projectId, "audio/voiceover.json"),
        artifactStore.readJson<{ audioDuration: number; captionEnd: number; maximumCaptionWords: number }>(manifest.ownerId, manifest.projectId, "captions/timing.json"),
        ffmpeg.frameDifferenceScore(manifest, artifactStore, "render/final.mp4"),
        ffmpeg.darkFrameRatio(manifest, artifactStore, "render/final.mp4"),
      ]);
      const creative = evaluateCreativeQuality({ topic: manifest.topic, sourceTitle: research.sources[0].title, sourceSummary: research.summary, visualRoute: visual.route, sceneCount: visual.sceneCount, motionLayerCount: visual.motionLayerCount, voiceProvider: voice.provider, targetDuration: manifest.targetDuration, audioDuration: timing.audioDuration, captionEnd: timing.captionEnd, videoDuration: inspection.duration, maximumCaptionWords: timing.maximumCaptionWords, videoValid: inspection.valid, frameDifferenceScore, darkFrameRatio, selectedHook: brief.selectedHook, narration: script.narration, shotDurations: manifest.shots.map((shot) => shot.durationSeconds) });
      const semantic = await evaluateSemanticQuality({
        topic: manifest.topic,
        targetAudience: manifest.targetAudience,
        schoolBrandTerms: manifest.productionBrief ? [manifest.productionBrief.school.name, ...manifest.productionBrief.school.approvedClaims] : [],
        promptTerms: manifest.topic.split(/\s+/).filter((term) => term.length > 3),
        factualClaims: script.factualClaims ?? [{ claim: script.narration, sourceIds: research.sources.map((source) => source.url) }],
        shots: manifest.shots.map((shot) => ({ visualDescription: shot.visualDescription, subject: shot.subject, environment: shot.environment, composition: shot.composition })),
        technicalChecks: { videoValid: inspection.valid, captionsEndAt: timing.captionEnd, videoDuration: inspection.duration },
      }, options.semanticJudge);
      const report = { agent: agentReceipt("final_quality_control"), ...inspection, creative, semantic, humanReviewRequired: !options.semanticJudge };
      const artifact = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "quality/final-qc.json", report);
      const combinedIssues = [...creative.issues, ...(options.semanticJudge ? semantic.issues : [])];
      const combinedScore = options.semanticJudge ? Math.round((creative.score + semantic.score) / 2) : creative.score;
      const patched = applyManifestPatch(manifest, { qualityReports: [...manifest.qualityReports, { scope: "final_video", score: combinedScore, issues: combinedIssues, action: combinedIssues.length ? "regenerate" : creative.action }] });
      if (!creative.passed) return { artifactPaths: [artifact.path], manifest: patched, restartFrom: creative.restartFrom ?? "asset_generation", restartReason: creative.issues.join(" | ").slice(0, 100) };
      if (options.semanticJudge && !semantic.passed) return { artifactPaths: [artifact.path], manifest: patched, restartFrom: "storyboard", restartReason: semantic.issues.join(" | ").slice(0, 100) };
      return { artifactPaths: [artifact.path], manifest: patched };
    },
    final_delivery: async ({ manifest, artifactStore }) => {
      const delivered = await ffmpeg.deliver(manifest, artifactStore, "render/final.mp4", "delivery/final.mp4");
      const report = await artifactStore.writeJson(manifest.ownerId, manifest.projectId, "delivery/delivery.json", { agent: agentReceipt("final_delivery"), outputPath: delivered.path, checksum: delivered.checksum, published: false });
      return { artifactPaths: [delivered.path, report.path], manifest: applyManifestPatch(manifest, { outputPath: delivered.path }) };
    },
  };
}
