export type ModelTask = "structured_text" | "text_to_image" | "image_to_video" | "video_to_video" | "voiceover" | "transcription" | "quality_control";
export type CommercialUse = "allowed" | "conditional" | "unknown";

export type ModelProfile = {
  id: string; name: string; type: "local_weights" | "api"; tasks: ModelTask[]; minVramGb: number; runtime: string;
  licence: string; licenceVerified: boolean; commercialUse: CommercialUse; downloadable: boolean; requiresApi: boolean;
  estimatedCostUsd: number | null; qualityTier: "draft" | "standard" | "max"; estimatedDownloadGb: number;
};

export const MODEL_REGISTRY: readonly ModelProfile[] = [
  { id: "Qwen/Qwen3-4B-Instruct-2507", name: "Qwen3 4B Instruct", type: "local_weights", tasks: ["structured_text"], minVramGb: 4, runtime: "Ollama or vLLM", licence: "Apache-2.0", licenceVerified: true, commercialUse: "allowed", downloadable: true, requiresApi: false, estimatedCostUsd: 0, qualityTier: "standard", estimatedDownloadGb: 3 },
  { id: "Qwen/Qwen3-30B-A3B-Instruct-2507", name: "Qwen3 30B A3B Instruct", type: "local_weights", tasks: ["structured_text"], minVramGb: 24, runtime: "vLLM", licence: "Apache-2.0", licenceVerified: true, commercialUse: "allowed", downloadable: true, requiresApi: false, estimatedCostUsd: 0, qualityTier: "max", estimatedDownloadGb: 61 },
  { id: "black-forest-labs/FLUX.2-klein-4B", name: "FLUX.2 Klein 4B", type: "local_weights", tasks: ["text_to_image"], minVramGb: 12, runtime: "ComfyUI or diffusers", licence: "Apache-2.0 for the 4B checkpoint", licenceVerified: true, commercialUse: "allowed", downloadable: true, requiresApi: false, estimatedCostUsd: 0, qualityTier: "standard", estimatedDownloadGb: 8 },
  { id: "ltx-2.5", name: "LTX-2.5", type: "local_weights", tasks: ["image_to_video", "video_to_video"], minVramGb: 24, runtime: "ComfyUI", licence: "Lightricks LTX-2 Community License (not OSI-approved)", licenceVerified: true, commercialUse: "conditional", downloadable: true, requiresApi: false, estimatedCostUsd: 0, qualityTier: "standard", estimatedDownloadGb: 32 },
  { id: "Wan-AI/Wan2.2-TI2V-5B", name: "Wan 2.2 TI2V 5B", type: "local_weights", tasks: ["image_to_video"], minVramGb: 12, runtime: "ComfyUI or Wan2GP", licence: "Apache-2.0", licenceVerified: true, commercialUse: "allowed", downloadable: true, requiresApi: false, estimatedCostUsd: 0, qualityTier: "max", estimatedDownloadGb: 20 },
  { id: "chatterbox", name: "Chatterbox TTS", type: "local_weights", tasks: ["voiceover"], minVramGb: 8, runtime: "ComfyUI or Python", licence: "MIT reported upstream; verify model card", licenceVerified: false, commercialUse: "allowed", downloadable: true, requiresApi: false, estimatedCostUsd: 0, qualityTier: "standard", estimatedDownloadGb: 4 },
  { id: "Qwen/Qwen3-VL-8B-Instruct", name: "Qwen3 VL 8B Instruct", type: "local_weights", tasks: ["quality_control"], minVramGb: 12, runtime: "vLLM or Transformers", licence: "Apache-2.0", licenceVerified: true, commercialUse: "allowed", downloadable: true, requiresApi: false, estimatedCostUsd: 0, qualityTier: "max", estimatedDownloadGb: 17 },
  { id: "openai/whisper-large-v3-turbo", name: "Whisper large-v3 turbo", type: "local_weights", tasks: ["transcription"], minVramGb: 6, runtime: "faster-whisper", licence: "MIT", licenceVerified: true, commercialUse: "allowed", downloadable: true, requiresApi: false, estimatedCostUsd: 0, qualityTier: "max", estimatedDownloadGb: 2 },
] as const;

const QUALITY_RANK = { draft: 1, standard: 2, max: 3 } as const;

export function selectModel(input: { task: ModelTask; availableVramGb: number; commercialUse: boolean; allowPaidApi: boolean }) {
  const rejected: Array<{ id: string; reason: string }> = [];
  const compatible = MODEL_REGISTRY.filter((model) => {
    if (!model.tasks.includes(input.task)) return false;
    if (model.minVramGb > input.availableVramGb) { rejected.push({ id: model.id, reason: `Requires ${model.minVramGb} GB VRAM` }); return false; }
    if (input.commercialUse && model.commercialUse !== "allowed") { rejected.push({ id: model.id, reason: "Licence requires commercial-use review" }); return false; }
    if (model.requiresApi && !input.allowPaidApi) { rejected.push({ id: model.id, reason: "Paid API use is disabled" }); return false; }
    return true;
  }).sort((a, b) => QUALITY_RANK[b.qualityTier] - QUALITY_RANK[a.qualityTier]);
  return { selected: compatible[0] ?? null, rejected, reason: compatible.length ? null : "No compatible model is available for this task and environment" };
}
