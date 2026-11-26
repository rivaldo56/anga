import "server-only";
import { execFile } from "node:child_process";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { ProductionManifest } from "../manifest";
import { ArtifactStore } from "../artifact-store";
import type { MotionPreset } from "../director";

const execute = promisify(execFile);

export function renderTimeoutMs(durationSeconds: number) {
  return Math.max(120_000, Math.ceil(durationSeconds * 15_000));
}

function dimensions(aspectRatio: ProductionManifest["aspectRatio"]) {
  if (aspectRatio === "1:1") return { width: 1080, height: 1080 };
  if (aspectRatio === "16:9") return { width: 1920, height: 1080 };
  return { width: 1080, height: 1920 };
}

function escapeFilterPath(value: string) {
  return value.replaceAll("\\", "/").replaceAll(":", "\\:").replaceAll("'", "\\'");
}

function atempoChain(factor: number) {
  const filters: number[] = [];
  let remaining = factor;
  while (remaining > 2) { filters.push(2); remaining /= 2; }
  while (remaining < 0.5) { filters.push(0.5); remaining /= 0.5; }
  filters.push(remaining);
  return filters.map((value) => `atempo=${value.toFixed(6)}`).join(",");
}

function motionCoordinates(preset: MotionPreset, width: number, height: number) {
  const routes: Record<MotionPreset, { subjectX: string; subjectY: string; accentX: string; accentY: string }> = {
    hook_pop: { subjectX: `if(lt(t,0.35),(0.35-t)*${Math.round(width * 0.9)},8*sin(2*PI*t/2.4))`, subjectY: "6*sin(2*PI*t/1.8)", accentX: "18*sin(2*PI*t/1.4)", accentY: "12*cos(2*PI*t/1.6)" },
    heat_pulse: { subjectX: "5*sin(2*PI*t/2.8)", subjectY: "-5*cos(2*PI*t/2.8)", accentX: "14*sin(2*PI*t/1.2)", accentY: "-18*sin(2*PI*t/1.2)" },
    rise: { subjectX: "7*sin(2*PI*t/2.6)", subjectY: `min(0,${Math.round(height * 0.18)}-t*${Math.round(height * 0.08)})`, accentX: "12*sin(2*PI*t/1.8)", accentY: `min(0,${Math.round(height * 0.22)}-t*${Math.round(height * 0.11)})` },
    condense: { subjectX: "18*sin(2*PI*t/1.5)*exp(-0.8*t)", subjectY: "12*cos(2*PI*t/1.5)*exp(-0.8*t)", accentX: "-22*sin(2*PI*t/1.7)*exp(-0.7*t)", accentY: "16*cos(2*PI*t/1.7)*exp(-0.7*t)" },
    gather: { subjectX: "10*sin(2*PI*t/3.1)", subjectY: "7*cos(2*PI*t/3.1)", accentX: "24*cos(2*PI*t/2.2)", accentY: "15*sin(2*PI*t/2.2)" },
    collide: { subjectX: "12*sin(2*PI*t*2.4)", subjectY: "5*cos(2*PI*t*2.4)", accentX: "-18*sin(2*PI*t*2.4)", accentY: "7*cos(2*PI*t*2.4)" },
    fall: { subjectX: "6*sin(2*PI*t/1.9)", subjectY: `max(0,t*${Math.round(height * 0.09)}-${Math.round(height * 0.12)})`, accentX: "10*sin(2*PI*t/1.3)", accentY: `max(0,t*${Math.round(height * 0.12)}-${Math.round(height * 0.16)})` },
    cycle: { subjectX: "16*sin(2*PI*t/3.4)", subjectY: "11*cos(2*PI*t/3.4)", accentX: "-20*sin(2*PI*t/2.7)", accentY: "16*cos(2*PI*t/2.7)" },
  };
  return routes[preset];
}

export class FfmpegWorker {
  constructor(private readonly ffmpeg = process.env.FFMPEG_PATH || "ffmpeg", private readonly ffprobe = process.env.FFPROBE_PATH || "ffprobe") {}

  async rasterizeSvg(manifest: ProductionManifest, artifacts: ArtifactStore, svgArtifact: string, outputArtifact: string) {
    const output = artifacts.resolve(manifest.ownerId, manifest.projectId, outputArtifact);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    const { width, height } = dimensions(manifest.aspectRatio);
    await execute(this.ffmpeg, ["-y", "-v", "error", "-i", artifacts.resolve(manifest.ownerId, manifest.projectId, svgArtifact), "-frames:v", "1", "-vf", `scale=${width}:${height}:flags=lanczos`, output], { timeout: 30_000 });
    return artifacts.describe(manifest.ownerId, manifest.projectId, outputArtifact);
  }

  async extractQcFrame(manifest: ProductionManifest, artifacts: ArtifactStore, videoArtifact: string, outputArtifact: string, atSeconds: number) {
    const output = artifacts.resolve(manifest.ownerId, manifest.projectId, outputArtifact);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    await execute(this.ffmpeg, ["-y", "-v", "error", "-ss", String(Math.max(0, atSeconds)), "-i", artifacts.resolve(manifest.ownerId, manifest.projectId, videoArtifact), "-frames:v", "1", "-vf", "scale=512:-2", "-q:v", "3", output], { timeout: 30_000 });
    return artifacts.describe(manifest.ownerId, manifest.projectId, outputArtifact);
  }

  async createContactSheet(manifest: ProductionManifest, artifacts: ArtifactStore, frameArtifacts: string[], outputArtifact: string) {
    if (!frameArtifacts.length) throw new Error("Visual QC requires at least one frame");
    const output = artifacts.resolve(manifest.ownerId, manifest.projectId, outputArtifact);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    const columns = Math.min(5, frameArtifacts.length);
    const inputs = frameArtifacts.flatMap((frame) => ["-i", artifacts.resolve(manifest.ownerId, manifest.projectId, frame)]);
    const normalize = frameArtifacts.map((_, index) => `[${index}:v]scale=256:256:force_original_aspect_ratio=decrease,pad=256:256:(ow-iw)/2:(oh-ih)/2:color=black[f${index}]`).join(";");
    const layout = frameArtifacts.map((_, index) => `${(index % columns) * 256}_${Math.floor(index / columns) * 256}`).join("|");
    const labels = frameArtifacts.map((_, index) => `[f${index}]`).join("");
    await execute(this.ffmpeg, ["-y", "-v", "error", ...inputs, "-filter_complex", `${normalize};${labels}xstack=inputs=${frameArtifacts.length}:layout=${layout}[out]`, "-map", "[out]", "-frames:v", "1", "-q:v", "3", output], { timeout: 30_000 });
    return artifacts.describe(manifest.ownerId, manifest.projectId, outputArtifact);
  }

  async render(manifest: ProductionManifest, artifacts: ArtifactStore, subtitleArtifact: string, outputArtifact: string, audioArtifact?: string, motionScenes: Array<{ background: string; subject: string; accent: string; motionPreset?: MotionPreset }> = []) {
    const output = artifacts.resolve(manifest.ownerId, manifest.projectId, outputArtifact);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    const subtitles = artifacts.resolve(manifest.ownerId, manifest.projectId, subtitleArtifact);
    const { width, height } = dimensions(manifest.aspectRatio);
    const requestedScale = Number(process.env.REEL_RENDER_SCALE ?? "1");
    const renderScale = Number.isFinite(requestedScale) && requestedScale >= 0.5 && requestedScale <= 1 ? requestedScale : 1;
    const workWidth = Math.round(width * renderScale / 2) * 2;
    const workHeight = Math.round(height * renderScale / 2) * 2;
    const animated = motionScenes.length === manifest.shots.length && manifest.shots.length >= 3;
    const rasterScenes = animated ? await Promise.all(motionScenes.map(async (scene, index) => {
      const layers = await Promise.all((["background", "subject", "accent"] as const).map(async (layer) => {
        const raster = path.join(path.dirname(output), `scene-${index + 1}-${layer}.png`);
        await execute(this.ffmpeg, ["-y", "-v", "error", "-i", artifacts.resolve(manifest.ownerId, manifest.projectId, scene[layer]), "-frames:v", "1", "-vf", `scale=${workWidth}:${workHeight},format=rgba`, raster], { timeout: 30_000 });
        return raster;
      }));
      return { background: layers[0], subject: layers[1], accent: layers[2], motionPreset: scene.motionPreset ?? "cycle" };
    })) : [];
    const motionClips: string[] = [];
    if (animated) {
      for (const [index, scene] of rasterScenes.entries()) {
        const duration = manifest.shots[index].durationSeconds;
        const clip = path.join(path.dirname(output), `scene-${index + 1}-motion.mp4`);
        const movement = motionCoordinates(scene.motionPreset, workWidth, workHeight);
        const filter = `[0:v]scale=${workWidth}:${workHeight},setsar=1[bg];[1:v]scale=${workWidth}:${workHeight},format=rgba,fade=t=in:st=0:d=0.2:alpha=1[sub];[2:v]scale=${workWidth}:${workHeight},format=rgba,fade=t=in:st=0:d=0.3:alpha=1[acc];[bg][sub]overlay=x='${movement.subjectX}':y='${movement.subjectY}':shortest=1[mid];[mid][acc]overlay=x='${movement.accentX}':y='${movement.accentY}':shortest=1,trim=duration=${duration},setpts=PTS-STARTPTS[out]`;
        await execute(this.ffmpeg, ["-y", "-v", "error", "-loop", "1", "-framerate", "18", "-t", String(duration), "-i", scene.background, "-loop", "1", "-framerate", "18", "-t", String(duration), "-i", scene.subject, "-loop", "1", "-framerate", "18", "-t", String(duration), "-i", scene.accent, "-filter_complex", filter, "-map", "[out]", "-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24", "-pix_fmt", "yuv420p", clip], { timeout: Math.ceil(Math.max(30_000, duration * 8_000)), maxBuffer: 1_000_000 });
        motionClips.push(clip);
      }
    }
    const visualInputs = animated
      ? motionClips.flatMap((clip) => ["-i", clip])
      : ["-f", "lavfi", "-i", `color=c=0x071f1a:s=${width}x${height}:r=30:d=${manifest.targetDuration}`];
    const audioInputIndex = animated ? manifest.shots.length : 1;
    const inputArgs = audioArtifact ? ["-i", artifacts.resolve(manifest.ownerId, manifest.projectId, audioArtifact)] : ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"];
    const visualFilter = animated
      ? `${manifest.shots.map((_, index) => `[${index}:v]setpts=PTS-STARTPTS[v${index}]`).join(";")};${manifest.shots.map((_, index) => `[v${index}]`).join("")}concat=n=${manifest.shots.length}:v=1:a=0[motion];[motion]scale=${width}:${height}:flags=lanczos[base]`
      : "[0:v]null[base]";
    await execute(this.ffmpeg, [
      "-y", ...visualInputs,
      ...inputArgs,
      "-filter_complex", `${visualFilter};[base]subtitles='${escapeFilterPath(subtitles)}':force_style='FontName=DejaVu Sans,FontSize=10,PrimaryColour=&H00FFFFFF,OutlineColour=&H00102018,BackColour=&HC0000000,BorderStyle=3,Outline=1,Shadow=0,Alignment=2,MarginV=115'[vout]`,
      "-map", "[vout]", "-map", `${audioInputIndex}:a:0`, "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24", "-pix_fmt", "yuv420p", "-r", "30",
      "-af", `apad=whole_dur=${manifest.targetDuration}`, "-c:a", "aac", "-b:a", "128k", "-t", String(manifest.targetDuration), "-shortest", "-movflags", "+faststart", output,
    ], { timeout: renderTimeoutMs(manifest.targetDuration), maxBuffer: 2_000_000 });
    return artifacts.describe(manifest.ownerId, manifest.projectId, outputArtifact);
  }

  async renderGeneratedClips(manifest: ProductionManifest, artifacts: ArtifactStore, clipArtifacts: string[], subtitleArtifact: string, outputArtifact: string, audioArtifact?: string) {
    if (clipArtifacts.length !== manifest.shots.length || clipArtifacts.length < 1) throw new Error("Every storyboard shot requires a generated video clip");
    const output = artifacts.resolve(manifest.ownerId, manifest.projectId, outputArtifact);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    const { width, height } = dimensions(manifest.aspectRatio);
    const visualInputs = clipArtifacts.flatMap((clip, index) => ["-stream_loop", "-1", "-t", String(manifest.shots[index].durationSeconds), "-i", artifacts.resolve(manifest.ownerId, manifest.projectId, clip)]);
    const audioIndex = clipArtifacts.length;
    const audioInput = audioArtifact ? ["-i", artifacts.resolve(manifest.ownerId, manifest.projectId, audioArtifact)] : ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"];
    const normalized = clipArtifacts.map((_, index) => `[${index}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,trim=duration=${manifest.shots[index].durationSeconds},setpts=PTS-STARTPTS[v${index}]`).join(";");
    const concat = clipArtifacts.map((_, index) => `[v${index}]`).join("");
    const subtitles = escapeFilterPath(artifacts.resolve(manifest.ownerId, manifest.projectId, subtitleArtifact));
    await execute(this.ffmpeg, ["-y", ...visualInputs, ...audioInput, "-filter_complex", `${normalized};${concat}concat=n=${clipArtifacts.length}:v=1:a=0[base];[base]subtitles='${subtitles}':force_style='FontName=DejaVu Sans,FontSize=10,PrimaryColour=&H00FFFFFF,OutlineColour=&H00102018,BackColour=&HC0000000,BorderStyle=3,Outline=1,Alignment=2,MarginV=115'[vout]`, "-map", "[vout]", "-map", `${audioIndex}:a:0`, "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24", "-pix_fmt", "yuv420p", "-r", "30", "-af", `apad=whole_dur=${manifest.targetDuration}`, "-c:a", "aac", "-b:a", "128k", "-t", String(manifest.targetDuration), "-shortest", "-movflags", "+faststart", output], { timeout: renderTimeoutMs(manifest.targetDuration), maxBuffer: 2_000_000 });
    return artifacts.describe(manifest.ownerId, manifest.projectId, outputArtifact);
  }

  async audioDuration(manifest: ProductionManifest, artifacts: ArtifactStore, artifactPath: string) {
    const { stdout } = await execute(this.ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", artifacts.resolve(manifest.ownerId, manifest.projectId, artifactPath)], { timeout: 20_000 });
    return Number(stdout.trim());
  }

  async fitNarrationToTimeline(manifest: ProductionManifest, artifacts: ArtifactStore, inputArtifact: string, outputArtifact: string) {
    const originalDuration = await this.audioDuration(manifest, artifacts, inputArtifact);
    const fittedTarget = Math.max(1, manifest.targetDuration - 0.6);
    const speedFactor = Math.max(1, originalDuration / fittedTarget);
    const output = artifacts.resolve(manifest.ownerId, manifest.projectId, outputArtifact);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    await execute(this.ffmpeg, [
      "-y", "-v", "error", "-i", artifacts.resolve(manifest.ownerId, manifest.projectId, inputArtifact),
      "-af", `${atempoChain(speedFactor)},apad=whole_dur=${fittedTarget},atrim=duration=${fittedTarget}`,
      "-ar", "22050", "-ac", "1", output,
    ], { timeout: 60_000, maxBuffer: 1_000_000 });
    const fittedDuration = await this.audioDuration(manifest, artifacts, outputArtifact);
    return { originalDuration, fittedDuration, speedFactor, endPaddingSeconds: manifest.targetDuration - fittedDuration };
  }

  async frameDifferenceScore(manifest: ProductionManifest, artifacts: ArtifactStore, artifactPath: string) {
    const file = artifacts.resolve(manifest.ownerId, manifest.projectId, artifactPath);
    const positions = [0.15, 0.5, 0.85].map((portion) => manifest.targetDuration * portion);
    const hashes = await Promise.all(positions.map(async (position) => {
      const { stdout } = await execute(this.ffmpeg, ["-v", "error", "-ss", String(position), "-i", file, "-map", "0:v:0", "-an", "-frames:v", "1", "-vf", "crop=iw:ih*0.55:0:0,scale=64:64", "-f", "framemd5", "-"], { timeout: 30_000 });
      return stdout.split("\n").find((line) => line && !line.startsWith("#"))?.split(",").at(-1)?.trim() ?? "";
    }));
    return (new Set(hashes.filter(Boolean)).size - 1) / Math.max(1, hashes.length - 1);
  }

  async darkFrameRatio(manifest: ProductionManifest, artifacts: ArtifactStore, artifactPath: string) {
    const file = artifacts.resolve(manifest.ownerId, manifest.projectId, artifactPath);
    const positions = [0.1, 0.3, 0.5, 0.7, 0.9].map((portion) => manifest.targetDuration * portion);
    const brightness = await Promise.all(positions.map(async (position) => {
      const { stdout } = await execute(this.ffmpeg, ["-v", "error", "-ss", String(position), "-i", file, "-map", "0:v:0", "-an", "-frames:v", "1", "-vf", "crop=iw:ih*0.55:0:0,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"], { timeout: 30_000 });
      return Number(stdout.match(/lavfi\.signalstats\.YAVG=([\d.]+)/)?.[1] ?? 0);
    }));
    return brightness.filter((value) => value <= 18).length / brightness.length;
  }

  async inspect(manifest: ProductionManifest, artifacts: ArtifactStore, artifactPath: string) {
    const { stdout } = await execute(this.ffprobe, ["-v", "error", "-show_entries", "format=duration:stream=codec_name,codec_type,width,height", "-of", "json", artifacts.resolve(manifest.ownerId, manifest.projectId, artifactPath)], { timeout: 20_000 });
    const report = JSON.parse(stdout) as { format?: { duration?: string }; streams?: Array<{ codec_name?: string; codec_type?: string; width?: number; height?: number }> };
    const video = report.streams?.find((stream) => stream.codec_type === "video");
    const audio = report.streams?.find((stream) => stream.codec_type === "audio");
    const expected = dimensions(manifest.aspectRatio);
    const duration = Number(report.format?.duration ?? 0);
    const valid = video?.codec_name === "h264" && audio?.codec_name === "aac" && video.width === expected.width && video.height === expected.height && Math.abs(duration - manifest.targetDuration) <= 0.2;
    return { valid, duration, video, audio, expected };
  }

  async deliver(manifest: ProductionManifest, artifacts: ArtifactStore, inputArtifact: string, outputArtifact: string) {
    const output = artifacts.resolve(manifest.ownerId, manifest.projectId, outputArtifact);
    await mkdir(path.dirname(output), { recursive: true, mode: 0o700 });
    await copyFile(artifacts.resolve(manifest.ownerId, manifest.projectId, inputArtifact), output);
    return artifacts.describe(manifest.ownerId, manifest.projectId, outputArtifact);
  }
}
