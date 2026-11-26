import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from anga_reel_worker import Hardware, WorkerError, completed_checkpoint, heartbeat, load_manifest, preflight, run_production, shot_fingerprint


def manifest(project_id="11111111-1111-4111-8111-111111111111"):
    return {
        "projectId": project_id,
        "targetDuration": 3,
        "aspectRatio": "9:16",
        "computeBudget": {"maxShotRetries": 2},
        "shots": [{
            "id": "shot-1", "sceneNumber": 1, "durationSeconds": 2,
            "videoPrompt": "animated rain cloud with moving droplets",
        }],
    }


class FakeGenerator:
    def __init__(self):
        self.calls = 0

    def generate(self, prompt, output, duration, seed):
        self.calls += 1
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(b"x" * 20_000)


class ReelWorkerTest(unittest.TestCase):
    def test_preflight_rejects_cpu_runtime(self):
        with patch("anga_reel_worker.shutil.which", return_value="/usr/bin/tool"):
            report = preflight(Hardware("none", 0, False))
        self.assertFalse(report["passed"])
        self.assertIn("CUDA GPU is unavailable", report["issues"][0])

    def test_manifest_validation_is_explicit(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "manifest.json"
            path.write_text(json.dumps({"projectId": "one"}))
            with self.assertRaisesRegex(WorkerError, "missing required fields"):
                load_manifest(path)

    @patch("anga_reel_worker.video_is_valid", return_value=True)
    def test_completed_checkpoint_is_resumed_without_regeneration(self, _valid):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "manifest.json"
            source.write_text(json.dumps(manifest()))
            generator = FakeGenerator()
            first = run_production(source, root / "outputs", generator)
            second = run_production(source, root / "outputs", generator)
        self.assertEqual("completed", first["status"])
        self.assertEqual("completed", second["status"])
        self.assertEqual(1, generator.calls)

    @patch("anga_reel_worker.video_is_valid", return_value=False)
    def test_invalid_video_exhausts_bounded_retries(self, _valid):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "manifest.json"
            source.write_text(json.dumps(manifest()))
            generator = FakeGenerator()
            with self.assertRaisesRegex(WorkerError, "exhausted retries"):
                run_production(source, root / "outputs", generator, max_retries=1)
            checkpoint = json.loads((root / "outputs" / manifest()["projectId"] / "checkpoint.json").read_text())
        self.assertEqual("failed", checkpoint["status"])
        self.assertEqual(2, generator.calls)

    @patch("anga_reel_worker.video_is_valid", return_value=True)
    def test_completed_checkpoint_can_skip_model_loading(self, _valid):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "manifest.json"
            source.write_text(json.dumps(manifest()))
            project = root / "outputs" / manifest()["projectId"]
            (project / "shots").mkdir(parents=True)
            (project / "shots" / "shot-1.mp4").write_bytes(b"x" * 20_000)
            current_manifest = manifest()
            checkpoint = {"status": "completed", "shots": {"shot-1": {"status": "completed", "fingerprint": shot_fingerprint(current_manifest["shots"][0], current_manifest)}}}
            (project / "checkpoint.json").write_text(json.dumps(checkpoint))
            result = completed_checkpoint(source, root / "outputs")
        self.assertEqual("completed", result["status"])

    @patch("anga_reel_worker.video_is_valid", return_value=True)
    def test_changed_prompt_invalidates_completed_checkpoint(self, _valid):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "manifest.json"
            first_manifest = manifest()
            source.write_text(json.dumps(first_manifest))
            generator = FakeGenerator()
            run_production(source, root / "outputs", generator)
            changed = manifest()
            changed["shots"][0]["videoPrompt"] = "a scientifically accurate lunar phase diagram"
            source.write_text(json.dumps(changed))
            self.assertIsNone(completed_checkpoint(source, root / "outputs"))
            run_production(source, root / "outputs", generator)
        self.assertEqual(2, generator.calls)

    def test_heartbeat_wraps_silent_work(self):
        with heartbeat("test operation", interval_seconds=0.001):
            pass


if __name__ == "__main__":
    unittest.main()
