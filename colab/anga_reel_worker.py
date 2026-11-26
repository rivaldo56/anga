#!/usr/bin/env python3
"""Resumable Colab GPU worker for Anga AI Reel Director.

The worker consumes the same production manifest used by the web application.
It never reports a shot as complete until a playable MP4 has been written and
probed. Checkpoints are atomic so a disconnected Colab session can resume.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Protocol


class WorkerError(RuntimeError):
    """A user-actionable production failure."""


@dataclass(frozen=True)
class Hardware:
    gpu_name: str
    vram_gb: float
    cuda_available: bool


class ShotGenerator(Protocol):
    def generate(self, prompt: str, output: Path, duration: float, seed: int) -> None: ...


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def atomic_json_write(path: Path, value: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False, suffix=".tmp") as handle:
        json.dump(value, handle, indent=2)
        handle.flush()
        os.fsync(handle.fileno())
        temporary = Path(handle.name)
    temporary.replace(path)


@contextmanager
def heartbeat(label: str, interval_seconds: float = 15):
    """Keep Colab CLI connections alive during silent model operations."""
    stopped = threading.Event()

    def announce() -> None:
        while not stopped.wait(interval_seconds):
            print(f"[anga-worker] {label} still running ({utc_now()})", flush=True)

    print(f"[anga-worker] {label} started", flush=True)
    thread = threading.Thread(target=announce, daemon=True)
    thread.start()
    try:
        yield
    finally:
        stopped.set()
        thread.join(timeout=interval_seconds)
        print(f"[anga-worker] {label} finished", flush=True)


def load_manifest(path: Path) -> dict[str, Any]:
    try:
        manifest = json.loads(path.read_text())
    except (OSError, json.JSONDecodeError) as error:
        raise WorkerError(f"Cannot read production manifest: {error}") from error
    required = {"projectId", "shots", "computeBudget", "targetDuration", "aspectRatio"}
    missing = sorted(required.difference(manifest))
    if missing:
        raise WorkerError(f"Manifest is missing required fields: {', '.join(missing)}")
    if not isinstance(manifest["shots"], list) or not manifest["shots"]:
        raise WorkerError("Manifest contains no storyboard shots")
    return manifest


def shot_fingerprint(shot: dict[str, Any], manifest: dict[str, Any] | None = None) -> str:
    """Hash every input that can materially change generated pixels."""
    context = manifest or {}
    payload = {
        "prompt": shot.get("videoPrompt") or shot.get("imagePrompt") or shot.get("visualDescription"),
        "negativePrompt": shot.get("negativePrompt"),
        "modelId": shot.get("modelId") or context.get("generationModelId"),
        "modelRevision": shot.get("modelRevision") or context.get("generationModelRevision"),
        "seed": shot.get("seed", 10_000 + int(shot.get("sceneNumber", 0))),
        "durationSeconds": shot.get("durationSeconds"),
        "aspectRatio": shot.get("aspectRatio") or context.get("aspectRatio"),
        "width": shot.get("width"),
        "height": shot.get("height"),
        "inputAssets": shot.get("inputAssets", []),
        "schoolDnaRevisionId": context.get("schoolDnaRevisionId"),
        "briefHash": context.get("briefHash"),
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(encoded).hexdigest()


def detect_hardware() -> Hardware:
    try:
        import torch
    except ImportError as error:
        raise WorkerError("PyTorch is unavailable in this runtime") from error
    if not torch.cuda.is_available():
        return Hardware("none", 0, False)
    properties = torch.cuda.get_device_properties(0)
    return Hardware(properties.name, round(properties.total_memory / 1024**3, 2), True)


def preflight(hardware: Hardware, minimum_vram_gb: float = 12) -> dict[str, Any]:
    ffmpeg = shutil.which("ffmpeg")
    ffprobe = shutil.which("ffprobe")
    issues: list[str] = []
    if not hardware.cuda_available:
        issues.append("CUDA GPU is unavailable. In Colab choose Runtime > Change runtime type > T4 GPU.")
    if hardware.cuda_available and hardware.vram_gb < minimum_vram_gb:
        issues.append(f"The selected route requires {minimum_vram_gb:g} GB VRAM; only {hardware.vram_gb:g} GB is available.")
    if not ffmpeg or not ffprobe:
        issues.append("FFmpeg and ffprobe are required for validation and assembly.")
    return {
        "passed": not issues,
        "checkedAt": utc_now(),
        "gpuName": hardware.gpu_name,
        "vramGb": hardware.vram_gb,
        "cudaAvailable": hardware.cuda_available,
        "ffmpeg": ffmpeg,
        "ffprobe": ffprobe,
        "issues": issues,
    }


def video_is_valid(path: Path, expected_duration: float) -> bool:
    if not path.exists() or path.stat().st_size < 10_000:
        return False
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)],
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        return False
    try:
        duration = float(result.stdout.strip())
    except ValueError:
        return False
    return duration >= max(0.5, expected_duration * 0.75)


def completed_checkpoint(manifest_path: Path, output_root: Path) -> dict[str, Any] | None:
    """Return a reusable checkpoint only when every declared clip still validates."""
    manifest = load_manifest(manifest_path)
    project_root = output_root / manifest["projectId"]
    checkpoint_path = project_root / "checkpoint.json"
    if not checkpoint_path.exists():
        return None
    try:
        checkpoint = json.loads(checkpoint_path.read_text())
    except (OSError, json.JSONDecodeError):
        return None
    if checkpoint.get("status") != "completed":
        return None
    for shot in manifest["shots"]:
        saved = checkpoint.get("shots", {}).get(str(shot["id"]), {})
        output = project_root / "shots" / f"{shot['id']}.mp4"
        if saved.get("status") != "completed" or saved.get("fingerprint") != shot_fingerprint(shot, manifest) or not video_is_valid(output, float(shot["durationSeconds"])):
            return None
    return checkpoint


class AnimateDiffGenerator:
    """Open-weights AnimateDiff adapter loaded only after preflight passes."""

    def __init__(self, model_id: str, motion_adapter_id: str, width: int = 512, height: int = 896):
        try:
            import torch
            from diffusers import AnimateDiffPipeline, DDIMScheduler, MotionAdapter
        except ImportError as error:
            raise WorkerError("AnimateDiff dependencies are missing. Run the notebook setup cell first.") from error
        self._torch = torch
        with heartbeat("loading AnimateDiff models"):
            adapter = MotionAdapter.from_pretrained(motion_adapter_id, torch_dtype=torch.float16)
            pipeline = AnimateDiffPipeline.from_pretrained(model_id, motion_adapter=adapter, torch_dtype=torch.float16)
        pipeline.scheduler = DDIMScheduler.from_config(pipeline.scheduler.config, clip_sample=False, timestep_spacing="linspace", beta_schedule="linear")
        pipeline.enable_vae_slicing()
        pipeline.enable_model_cpu_offload()
        self._pipeline = pipeline
        self._width = width
        self._height = height

    def generate(self, prompt: str, output: Path, duration: float, seed: int) -> None:
        from diffusers.utils import export_to_video

        frame_count = max(16, min(32, round(duration * 8)))
        generator = self._torch.Generator("cpu").manual_seed(seed)
        with heartbeat(f"generating {output.name}"):
            result = self._pipeline(
                prompt=prompt,
                negative_prompt="static image, still frame, text, watermark, logo, distorted anatomy, low quality, blurry, noisy background, grain",
                num_frames=frame_count,
                guidance_scale=8.5,
                num_inference_steps=30,
                generator=generator,
                width=self._width,
                height=self._height,
            )
        output.parent.mkdir(parents=True, exist_ok=True)
        export_to_video(result.frames[0], str(output), fps=8)


def run_production(manifest_path: Path, output_root: Path, generator: ShotGenerator, max_retries: int | None = None) -> dict[str, Any]:
    manifest = load_manifest(manifest_path)
    project_root = output_root / manifest["projectId"]
    checkpoint_path = project_root / "checkpoint.json"
    checkpoint = json.loads(checkpoint_path.read_text()) if checkpoint_path.exists() else {
        "schemaVersion": 1,
        "projectId": manifest["projectId"],
        "startedAt": utc_now(),
        "shots": {},
        "status": "running",
    }
    retry_limit = max_retries if max_retries is not None else int(manifest["computeBudget"].get("maxShotRetries", 3))

    for shot in manifest["shots"]:
        shot_id = str(shot["id"])
        duration = float(shot["durationSeconds"])
        output = project_root / "shots" / f"{shot_id}.mp4"
        saved = checkpoint["shots"].get(shot_id, {})
        fingerprint = shot_fingerprint(shot, manifest)
        if saved.get("status") == "completed" and saved.get("fingerprint") == fingerprint and video_is_valid(output, duration):
            continue
        attempts = int(saved.get("attempts", 0))
        prompt = str(shot.get("videoPrompt") or shot.get("imagePrompt") or shot.get("visualDescription") or "").strip()
        if not prompt:
            raise WorkerError(f"Shot {shot_id} has no generation prompt")
        last_error = ""
        while attempts <= retry_limit:
            attempts += 1
            checkpoint["shots"][shot_id] = {"status": "running", "attempts": attempts, "updatedAt": utc_now(), "output": str(output)}
            atomic_json_write(checkpoint_path, checkpoint)
            try:
                generator.generate(prompt, output, duration, seed=10_000 + int(shot.get("sceneNumber", attempts)))
                if not video_is_valid(output, duration):
                    raise WorkerError("Generated clip failed ffprobe duration/size validation")
                checkpoint["shots"][shot_id] = {"status": "completed", "attempts": attempts, "updatedAt": utc_now(), "output": str(output), "fingerprint": fingerprint}
                atomic_json_write(checkpoint_path, checkpoint)
                break
            except Exception as error:  # provider failures must be checkpointed before retry
                last_error = str(error)
                checkpoint["shots"][shot_id] = {"status": "failed", "attempts": attempts, "updatedAt": utc_now(), "error": last_error, "output": str(output)}
                atomic_json_write(checkpoint_path, checkpoint)
        else:
            checkpoint["status"] = "failed"
            checkpoint["error"] = f"Shot {shot_id} exhausted retries: {last_error}"
            atomic_json_write(checkpoint_path, checkpoint)
            raise WorkerError(checkpoint["error"])

    checkpoint["status"] = "completed"
    checkpoint["completedAt"] = utc_now()
    atomic_json_write(checkpoint_path, checkpoint)
    return checkpoint


def main() -> int:
    parser = argparse.ArgumentParser(description="Run an Anga Reel Director manifest on a Colab GPU")
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--output-root", type=Path, default=Path("/content/drive/MyDrive/AngaReels"))
    parser.add_argument("--preflight-only", action="store_true")
    parser.add_argument("--model", default=os.environ.get("ANGA_ANIMATEDIFF_BASE_MODEL", "runwayml/stable-diffusion-v1-5"))
    parser.add_argument("--motion-adapter", default=os.environ.get("ANGA_ANIMATEDIFF_MOTION_ADAPTER", "guoyww/animatediff-motion-adapter-v1-5-2"))
    args = parser.parse_args()

    hardware = detect_hardware()
    report = preflight(hardware)
    print(json.dumps(report, indent=2))
    if not report["passed"]:
        return 2
    if args.preflight_only:
        return 0
    reusable = completed_checkpoint(args.manifest, args.output_root)
    if reusable is not None:
        print("[anga-worker] Valid completed checkpoint found; no model load or regeneration required.", flush=True)
        print(json.dumps(reusable, indent=2))
        return 0
    generator = AnimateDiffGenerator(args.model, args.motion_adapter)
    result = run_production(args.manifest, args.output_root, generator)
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
