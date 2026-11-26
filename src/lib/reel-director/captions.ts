export type CaptionCue = { start: number; end: number; words: string[] };

export function buildTimedCaptions(narration: string, audioDuration: number, wordsPerCue = 6): CaptionCue[] {
  const words = narration.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length || audioDuration <= 0) return [];
  const chunks: string[][] = [];
  for (let index = 0; index < words.length; index += wordsPerCue) chunks.push(words.slice(index, index + wordsPerCue));
  const weights = chunks.map((chunk) => chunk.join(" ").length);
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);
  let cursor = 0;
  return chunks.map((chunk, index) => {
    const start = cursor;
    cursor = index === chunks.length - 1 ? audioDuration : cursor + (audioDuration * weights[index]) / totalWeight;
    return { start, end: cursor, words: chunk };
  });
}

function srtTime(seconds: number) {
  const milliseconds = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const secs = Math.floor((milliseconds % 60_000) / 1000);
  const ms = milliseconds % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function captionsToSrt(cues: CaptionCue[]) {
  return cues.map((cue, index) => `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.words.join(" ")}\n`).join("\n");
}
