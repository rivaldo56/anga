#!/usr/bin/env python3
"""Authenticated Anga job gateway for public open video model workers."""

from __future__ import annotations
import base64, hashlib, json, os, re, threading, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
import httpx

HOST = os.environ.get("ANGA_MEDIA_HOST", "127.0.0.1")
PORT = int(os.environ.get("ANGA_MEDIA_PORT", "8787"))
def local_env(name: str) -> str:
    try:
        for line in Path(".env.local").read_text().splitlines():
            if line.startswith(f"{name}="): return line.split("=", 1)[1].strip()
    except OSError: pass
    return ""

TOKEN = os.environ.get("ANGA_MEDIA_TOKEN") or local_env("OPEN_MEDIA_WORKER_TOKEN")
HF_TOKEN = os.environ.get("HF_TOKEN") or local_env("HF_TOKEN")
HF_HEADERS = {"authorization": f"Bearer {HF_TOKEN}"} if HF_TOKEN else {}
SPACES = [item.strip().rstrip("/") for item in os.environ.get("ANGA_WAN_SPACES", "https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space").split(",") if item.strip()]
VISION_SPACE = os.environ.get("ANGA_VISION_SPACE", "https://prithivmlmods-qwen3-vl-hf-demo.hf.space").rstrip("/")
LTX_SPACE = os.environ.get("ANGA_LTX_SPACE", "https://lightricks-ltx-video-distilled.hf.space").rstrip("/")
ROOT = Path(os.environ.get("ANGA_MEDIA_ROOT", "data/media-worker")).resolve()
ROOT.mkdir(parents=True, exist_ok=True)
JOBS: dict[str, dict] = {}
META: dict[str, dict] = {}
IDEMPOTENCY: dict[str, str] = {}
LOCK = threading.Lock()

def save(job_id: str) -> None:
    path = ROOT / f"{job_id}.json"
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps({"job": JOBS[job_id], **META.get(job_id, {})}, indent=2))
    temporary.replace(path)

def load_jobs() -> None:
    for path in ROOT.glob("wan_*.json"):
        try:
            saved = json.loads(path.read_text())
            job = saved.get("job", saved)
            job_id = job["jobId"]
            JOBS[job_id] = job
            META[job_id] = {key: saved[key] for key in ("idempotencyKey", "request") if key in saved}
            if META[job_id].get("idempotencyKey"): IDEMPOTENCY[META[job_id]["idempotencyKey"]] = job_id
            if job.get("status") in {"queued", "running"} and "request" not in META[job_id]:
                JOBS[job_id] = {"jobId": job_id, "status": "failed", "error": {"code": "gateway_restarted", "message": "The gateway restarted before this legacy job could be resumed."}}
                save(job_id)
        except Exception as error: print(f"[anga-media] ignored unreadable job {path.name}: {error}", flush=True)

load_jobs()

def generate_wan(request: dict) -> bytes:
    last_error = None
    for space in SPACES:
      try:
        client = httpx.Client(timeout=900, follow_redirects=True, headers=HF_HEADERS, limits=httpx.Limits(max_connections=1, max_keepalive_connections=1))
        config_response = client.get(f"{space}/config"); config_response.raise_for_status()
        config = config_response.json(); api = config.get("api_prefix", "/gradio_api")
        dependency = next(item for item in config["dependencies"] if item.get("api_name") == "generate_video")
        session = f"anga{uuid.uuid4().hex}"
        data = [None, request["prompt"], 6, "static image, still frame, text, watermark, distorted shapes, low quality, blurry", 3.5, 1, 1, request["seed"], False]
        joined = client.post(f"{space}{api}/queue/join", json={"data": data, "fn_index": dependency.get("id", 0), "event_data": None, "trigger_id": None, "session_hash": session}); joined.raise_for_status()
        return collect_gradio_video(client, space, api, session)
      except Exception as error:
        last_error = error
        client.close()
    raise RuntimeError(f"All Wan workers rejected the job: {last_error}")

def collect_gradio_video(client: httpx.Client, space: str, api: str, session: str) -> bytes:
    try:
        output = None
        with client.stream("GET", f"{space}{api}/queue/data", params={"session_hash": session}) as stream:
            stream.raise_for_status()
            for line in stream.iter_lines():
                if not line.startswith("data:"): continue
                message = json.loads(line[5:])
                if message.get("msg") == "unexpected_error": raise RuntimeError(str(message.get("message", "Open video worker failed")))
                if message.get("msg") == "process_completed":
                    if not message.get("success"): raise RuntimeError(str(message.get("output", "Open video worker failed"))[:500])
                    output = message["output"]["data"]
                    break
        if not output: raise RuntimeError("Open video worker returned no video")
        file_data = output[0]
        if isinstance(file_data, dict) and "video" in file_data: file_data = file_data["video"]
        url = file_data.get("url") if isinstance(file_data, dict) else None
        if not url or urlparse(url).scheme != "https": raise RuntimeError("Open video worker returned an invalid video URL")
        response = client.get(url); response.raise_for_status()
        return response.content
    finally: client.close()

def generate_ltx(request: dict) -> bytes:
    client = httpx.Client(timeout=900, follow_redirects=True, headers=HF_HEADERS, limits=httpx.Limits(max_connections=1, max_keepalive_connections=1))
    config_response = client.get(f"{LTX_SPACE}/config"); config_response.raise_for_status()
    config = config_response.json(); api = config.get("api_prefix", "/gradio_api")
    dependency = next(item for item in config["dependencies"] if item.get("api_name") == "text_to_video")
    session = f"angaltx{uuid.uuid4().hex}"
    data = [request["prompt"], "static image, text, watermark, jitter, distortion, low quality", None, None, 960, 544, "text-to-video", 5, 9, request["seed"], False, 3, True]
    joined = client.post(f"{LTX_SPACE}{api}/queue/join", json={"data": data, "fn_index": dependency.get("id", 0), "event_data": None, "trigger_id": None, "session_hash": session}); joined.raise_for_status()
    return collect_gradio_video(client, LTX_SPACE, api, session)

def generate(job_id: str, request: dict) -> None:
    try:
        with LOCK:
            JOBS[job_id] = {"jobId": job_id, "status": "running", "progress": 0.05}
            save(job_id)
        content = generate_ltx(request) if request.get("modelId", "").startswith("Lightricks/") else generate_wan(request)
        if len(content) < 10_000 or len(content) > request["budget"]["maxOutputBytes"]: raise RuntimeError("Video model output failed the configured size bounds")
        path = ROOT / f"{job_id}.mp4"
        path.write_bytes(content)
        result = {"checksum": hashlib.sha256(content).hexdigest(), "bytes": len(content), "contentType": "video/mp4"}
        with LOCK: JOBS[job_id] = {"jobId": job_id, "status": "succeeded", "progress": 1, "result": result}; save(job_id)
    except Exception as error:
        message = re.sub(r"[\r\n]+", " ", str(error))[:500] or "Video model generation failed"
        with LOCK: JOBS[job_id] = {"jobId": job_id, "status": "failed", "error": {"code": "video_generation_failed", "message": message}}; save(job_id)

def inspect_visual(request: dict) -> dict:
    image = request.get("image") or {}
    image_bytes = base64.b64decode(image.get("dataBase64", ""), validate=True)
    if not image_bytes or hashlib.sha256(image_bytes).hexdigest() != image.get("checksum"): raise ValueError("QC frame failed checksum validation")
    data_url = f"data:{image.get('contentType', 'image/jpeg')};base64,{base64.b64encode(image_bytes).decode()}"
    prompt = str(request.get("prompt", ""))[:8000]
    with httpx.Client(timeout=300, follow_redirects=True, limits=httpx.Limits(max_connections=1, max_keepalive_connections=1)) as client:
        config = client.get(f"{VISION_SPACE}/config").json(); api = config.get("api_prefix", "/gradio_api")
        dependency = next(item for item in config["dependencies"] if item.get("api_name") == "run_understanding")
        session = f"angaqc{uuid.uuid4().hex}"
        joined = client.post(f"{VISION_SPACE}{api}/queue/join", json={"data": ["Query", prompt, data_url, 512, 60], "fn_index": dependency.get("id", 0), "event_data": None, "trigger_id": None, "session_hash": session}); joined.raise_for_status()
        with client.stream("GET", f"{VISION_SPACE}{api}/queue/data", params={"session_hash": session}) as stream:
            stream.raise_for_status()
            for line in stream.iter_lines():
                if not line.startswith("data:"): continue
                message = json.loads(line[5:])
                if message.get("msg") == "unexpected_error": raise RuntimeError(str(message.get("message", "Visual QC failed")))
                if message.get("msg") == "process_completed":
                    if not message.get("success"): raise RuntimeError(str(message.get("output", "Visual QC failed"))[:500])
                    raw = message["output"]["data"][0]
                    decoded = json.loads(raw) if isinstance(raw, str) and raw.lstrip().startswith("{") else {"status": "done", "text": str(raw)}
                    if decoded.get("status") != "done": raise RuntimeError(decoded.get("text", "Visual QC failed"))
                    return {"modelId": "Qwen/Qwen3-VL-8B-Instruct", "text": decoded.get("text", "")}
    raise RuntimeError("Visual QC returned no result")

class Handler(BaseHTTPRequestHandler):
    def authorized(self) -> bool:
        return not TOKEN or self.headers.get("authorization") == f"Bearer {TOKEN}"
    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode()
        self.send_response(status); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_POST(self) -> None:
        if not self.authorized(): return self.send_json(401, {"error": "unauthorized"})
        if self.path == "/v1/vision/inspect":
            try:
                length = int(self.headers.get("content-length", "0")); request = json.loads(self.rfile.read(length))
                return self.send_json(200, inspect_visual(request))
            except Exception as error:
                message = re.sub(r"[\r\n]+", " ", str(error))[:500]
                print(f"[anga-media] visual QC failed: {message}", flush=True)
                return self.send_json(502, {"error": message})
        if self.path != "/v1/jobs": return self.send_json(404, {"error": "not_found"})
        try:
            length = int(self.headers.get("content-length", "0")); request = json.loads(self.rfile.read(length))
            key = self.headers.get("idempotency-key", "")
            if not key or not request.get("prompt") or request.get("modelId") not in {"Wan-AI/Wan2.2-T2V", "Wan-AI/Wan2.2-TI2V-5B", "Lightricks/LTX-Video-0.9.8-13B-distilled"}: raise ValueError("invalid job request")
            with LOCK:
                existing = IDEMPOTENCY.get(key)
                if existing and JOBS[existing]["status"] not in {"failed", "cancelled"}: return self.send_json(200, {"jobId": existing, "status": JOBS[existing]["status"] if JOBS[existing]["status"] in {"queued", "running"} else "queued"})
                job_id = f"wan_{uuid.uuid4().hex}"
                IDEMPOTENCY[key] = job_id; JOBS[job_id] = {"jobId": job_id, "status": "queued"}; META[job_id] = {"idempotencyKey": key, "request": request}; save(job_id)
            threading.Thread(target=generate, args=(job_id, request), daemon=True).start()
            self.send_json(202, {"jobId": job_id, "status": "queued"})
        except Exception as error: self.send_json(400, {"error": str(error)[:200]})
    def do_GET(self) -> None:
        if not self.authorized(): return self.send_json(401, {"error": "unauthorized"})
        match = re.fullmatch(r"/v1/jobs/([A-Za-z0-9._-]+)(/result)?", self.path)
        if not match: return self.send_json(404, {"error": "not_found"})
        job_id, result_path = match.groups()
        with LOCK: job = JOBS.get(job_id)
        if not job: return self.send_json(404, {"error": "not_found"})
        if not result_path: return self.send_json(200, job)
        if job["status"] != "succeeded": return self.send_json(409, {"error": "not_ready"})
        content = (ROOT / f"{job_id}.mp4").read_bytes()
        self.send_response(200); self.send_header("content-type", "video/mp4"); self.send_header("content-length", str(len(content))); self.end_headers(); self.wfile.write(content)
    def do_DELETE(self) -> None:
        match = re.fullmatch(r"/v1/jobs/([A-Za-z0-9._-]+)", self.path)
        if not self.authorized(): return self.send_json(401, {"error": "unauthorized"})
        if not match or match.group(1) not in JOBS: return self.send_json(404, {"error": "not_found"})
        job_id = match.group(1)
        with LOCK: JOBS[job_id] = {"jobId": job_id, "status": "cancelled"}; save(job_id)
        self.send_json(200, JOBS[job_id])
    def log_message(self, format: str, *args) -> None: print(f"[anga-media] {format % args}", flush=True)

if __name__ == "__main__":
    print(f"[anga-media] listening on http://{HOST}:{PORT}; upstream={','.join(SPACES)}", flush=True)
    for resumable_id, metadata in list(META.items()):
        if JOBS[resumable_id].get("status") in {"queued", "running"} and metadata.get("request"):
            threading.Thread(target=generate, args=(resumable_id, metadata["request"]), daemon=True).start()
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
