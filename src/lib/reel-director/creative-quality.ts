export type CreativeQualityInput = {
  topic: string; sourceTitle: string; sourceSummary: string; visualRoute: string; sceneCount: number; motionLayerCount: number;
  voiceProvider: string; targetDuration: number; audioDuration: number; captionEnd: number; videoDuration: number;
  maximumCaptionWords: number; videoValid: boolean; frameDifferenceScore: number;
  selectedHook: string; narration: string; shotDurations: number[]; darkFrameRatio: number;
};
export type CreativeQualityReport = { passed: boolean; score: number; issues: string[]; action: "accept" | "regenerate"; restartFrom: "research" | "content_strategy" | "script" | "asset_generation" | "voiceover" | "subtitles" | "video_assembly" | null };

const STOP_WORDS = new Set(["a", "an", "and", "for", "how", "in", "of", "the", "to", "with", "explain", "children", "child", "graphics", "video", "reel"]);
function keywords(value: string) { return value.toLowerCase().match(/[a-z0-9]+/g)?.filter((word) => word.length > 2 && !STOP_WORDS.has(word)) ?? []; }
function containsRelatedWord(words: Set<string>, wanted: string) {
  return [...words].some((word) => word === wanted || (Math.min(word.length, wanted.length) >= 4 && (word.startsWith(wanted) || wanted.startsWith(word))));
}

export function evaluateCreativeQuality(input: CreativeQualityInput): CreativeQualityReport {
  const issues: string[] = [];
  const failures = new Set<NonNullable<CreativeQualityReport["restartFrom"]>>();
  let score = 100;
  const wanted = keywords(input.topic);
  const source = new Set(keywords(`${input.sourceTitle} ${input.sourceSummary}`));
  const relevance = wanted.length ? wanted.filter((word) => containsRelatedWord(source, word)).length / wanted.length : 0;
  if (relevance < 0.5 || (/heavy rain/i.test(input.sourceTitle) && !/game|film/i.test(input.topic))) { issues.push("Topic relevance failed: the source does not match the requested educational subject."); failures.add("research"); score -= 35; }
  const hookWords = input.selectedHook.trim().split(/\s+/).filter(Boolean).length;
  if (hookWords < 6 || hookWords > 16 || !/[?!]/.test(input.selectedHook) || !/\b(freeze|stop|wait|imagine|what|why|how|secret|never|could|but)\b/i.test(input.selectedHook)) { issues.push("Watchability failed: the opening hook must create immediate curiosity or tension."); failures.add("content_strategy"); score -= 20; }
  const narrationWords = new Set(keywords(input.narration));
  if (wanted.length && wanted.filter((word) => containsRelatedWord(narrationWords, word)).length / wanted.length < 0.5) { issues.push("Script relevance failed: the narration drifted away from the requested topic."); failures.add("script"); score -= 25; }
  if (input.shotDurations.some((duration) => duration > 10) || (input.targetDuration >= 30 && input.sceneCount < 5)) { issues.push("Scene pacing failed: long or sparse scenes are unlikely to hold attention."); failures.add("content_strategy"); score -= 20; }
  const modelGenerated = ["open_model_video", "wan_open_model_video"].includes(input.visualRoute);
  if (!modelGenerated && (input.visualRoute !== "layered_motion_graphics" || input.motionLayerCount < input.sceneCount * 3)) { issues.push("Motion design failed: scenes must contain independently animated background, subject and accent layers."); failures.add("asset_generation"); score -= 25; }
  if (input.sceneCount < 3 || input.frameDifferenceScore < 0.12) { issues.push("Visual variety failed: the Reel needs multiple distinct illustrated scenes and motion."); failures.add("asset_generation"); score -= 25; }
  if (input.darkFrameRatio > 0.2) { issues.push("Visual integrity failed: one or more sampled scenes are blank or black."); failures.add("video_assembly"); score -= 35; }
  if (input.voiceProvider.includes("flite")) { issues.push("Narration quality failed: the fallback voice is not engaging enough for delivery."); failures.add("voiceover"); score -= 20; }
  const durationDrift = Math.abs(input.audioDuration - input.targetDuration) / input.targetDuration;
  if (durationDrift > 0.08) { issues.push("Narration pacing failed: spoken audio is too short or long for the target duration."); failures.add("script"); score -= 15; }
  if (input.audioDuration > input.videoDuration - 0.2 || input.captionEnd > input.videoDuration - 0.15) { issues.push("Ending cut off: narration or captions extend past the final video frame."); failures.add("voiceover"); score -= 40; }
  if (Math.abs(input.captionEnd - input.audioDuration) > 0.75 || input.maximumCaptionWords > 8) { issues.push("Caption sync failed: captions are mistimed or contain too many words per card."); failures.add("subtitles"); score -= 20; }
  if (!input.videoValid) { issues.push("Technical validation failed: codec, audio, dimensions or duration are invalid."); failures.add("video_assembly"); score -= 40; }
  const bounded = Math.max(0, score);
  const priority: Array<NonNullable<CreativeQualityReport["restartFrom"]>> = ["research", "content_strategy", "script", "asset_generation", "voiceover", "subtitles", "video_assembly"];
  const restartFrom = priority.find((stage) => failures.has(stage)) ?? null;
  return { passed: bounded >= 75 && issues.length === 0, score: bounded, issues, action: bounded >= 75 && issues.length === 0 ? "accept" : "regenerate", restartFrom };
}
