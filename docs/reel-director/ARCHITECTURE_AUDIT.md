# AI Reel Director — architecture and integration audit

Audit date: 2026-11-21
Source commits inspected: Instagram Agent Skills `d03c56bb598be770c60b201f94237e5d1a4268a6`; Higgsfield Content Pipeline `04fa29f38eed0c7e0989ead7fc962d5a1cc05409`; Open Higgsfield Skills `5a1a2d492540d349a2d84d413e4b71f88aa94519`.

## Executive decision

Keep Anga's existing Next.js interface and add AI Reel Director as a bounded production domain. Do not add Streamlit: it would duplicate authentication, navigation, deployment, and project-state UI. Run GPU work through a separate worker adapter so the web process never imports CUDA or ComfyUI dependencies.

The MVP should reuse methods and small compatible utilities, not vendor all three repositories. No source code from the audited repositories has been copied in the current implementation.

## Repository audit

| Source | Actual contents | Reuse | Do not assume |
|---|---|---|---|
| [Instagram Agent Skills](https://github.com/Jakeschincariol/instagram-agent-skill) | 13 instruction skills plus five dependency-free Python text tools. `hookscore.py` is a transparent five-factor heuristic; `beats.py` estimates spoken timing; caption and humanization tools are local. MIT. | Adapt the hook rubric, timed beats, caption checks, human-review stance, and outlier-relative trend methodology. Preserve the warning that hook scoring is not a view predictor. | It is not a research crawler, publishing API, LLM service, or video renderer. Its own evaluation reports weak hit-vs-miss discrimination. |
| [Higgsfield Content Pipeline](https://github.com/cfongai/higgsfield-content-pipeline) | A small skills/playbook repository: 4 core Higgsfield CLI skills, 15 Seedance style skills, prompt examples, checklists, and an installer. MIT repository licence. | Adapt cinematic vocabulary, shot decomposition, continuity rules, reference discipline, negative prompting, and production checklists. | The generation path is not open infrastructure: core workflows call the commercial Higgsfield CLI and style skills target Seedance/Higgsfield behavior. It is a methodology source, not the engine. |
| [Open Higgsfield Skills](https://github.com/mojomast/open-higgsfield-skills) | 37 agent skills with ComfyUI API graphs, preflight clients, a stdlib director, manifest schema, model catalogue, Colab packaging, FFmpeg assembly, subtitles, shot QC, and vendored node packs. Repository MIT, with extensive per-file attribution and model-weight caveats. | Primary production adapter reference: director state, resumability, route/fallback tables, ComfyUI preflight, Colab package mode, objective FFmpeg QC, and assembly. Select only the workflows needed by the MVP. | “Open weights” does not mean OSI software, commercial permission, free GPU, or small downloads. Several weight licences are conditional, unknown, or explicitly non-OSI. UI-format Comfy workflows are not directly executable by the API client. |

## Compatibility and conflicts

- The Instagram tools are Python standard-library utilities and can be ported or invoked without dependency conflict.
- Open Higgsfield's individual skills are intentionally self-contained, but many repeat clients and node packs. Copying the whole repository would create substantial duplication and a large licence surface.
- Higgsfield Content Pipeline's official CLI integration can require paid credits. It must remain an optional adapter, never a silent fallback.
- The web application is TypeScript/Next.js; ComfyUI, model downloads, FFmpeg, and CUDA belong in a worker process or interactive Colab notebook.
- Model compatibility must be checked against the running ComfyUI `/object_info` and installed filenames. A README claim is not a successful preflight.

## Recommended architecture

```text
Next.js control plane
  project UI + approvals + reports
  manifest/state machine
  content-provider interfaces
  model registry + compute preflight
             |
             v
Worker adapters
  local ComfyUI adapter
  Colab package adapter (interactive notebook, checkpointed)
  optional paid API adapters (explicit opt-in)
             |
             v
Production tools
  open ComfyUI workflows -> shot files
  FFmpeg/ffprobe -> assembly and measurable QC
  Drive/local storage -> manifests, checkpoints, deliverables
```

The manifest is the single source of truth. Each stage and shot is independently resumable. Generated artifacts require checksums and validated paths before a stage can complete. Approval decisions are events, not overwritten booleans.

## Google Colab boundary

Google's [Colab FAQ](https://research.google.com/colaboratory/faq.html) says resources are neither guaranteed nor unlimited. Free managed runtimes may terminate web-UI or remote-control workflows, and managed runtimes prohibit deepfake creation. Therefore:

- Free Colab mode is a user-operated notebook package: mount Drive, preflight, execute queued cells, checkpoint after each shot, and stop cleanly.
- Do not create SSH, remote desktop, persistent service, tunnel-driven control plane, or background worker workarounds on free Colab.
- A remote ComfyUI endpoint is only considered for a paid plan with positive compute units or a user-controlled local/runtime host, subject to the applicable terms.
- The product must refuse prohibited identity/deepfake jobs in Colab mode.

## Model and resource strategy

The initial registry contains conservative candidates drawn from the inspected Open Higgsfield catalogue. VRAM and download values are planning estimates until a real preflight verifies them.

| Task | Preferred starting route | Planning floor | Licence/cost note |
|---|---|---:|---|
| Stills | FLUX.2 Klein 4B | 12–16 GB VRAM | Reported Apache-2.0 checkpoint; confirm the exact model card. Weights cost $0; compute does not. |
| Image-to-video | Wan 2.1 Fun Camera 1.3B draft fallback | 12–16 GB | Reported Apache-2.0; verify exact weights. |
| Higher-quality video | LTX-2.5 | 24 GB | LTX-2 Community License is not OSI-approved; commercial review required. |
| Voice | Chatterbox | ~8 GB | Reported MIT upstream; exact checkpoint must be verified. |
| Objective QC | FFmpeg/ffprobe | CPU | Free software; thresholds need project calibration. |
| Semantic QC | Qwen VL family | ~16 GB | Optional; exact checkpoint and licence must be verified. |

Free software, downloadable weights, free GPU availability, and zero production cost are tracked as separate fields.

## Proposed directory structure

```text
src/lib/reel-director/
  manifest.ts             # schema and creation
  state-machine.ts        # legal, resumable transitions
  model-registry.ts       # capabilities, licences, resources
  preflight.ts            # budget/storage estimates
  project-store.ts        # current local atomic repository
  providers/              # research, strategy, TTS, visual adapters (next)
  workers/                # ComfyUI/FFmpeg contracts (next)
src/app/(app)/reel-director/
  page.tsx                # project dashboard
  [id]/page.tsx           # stage dashboard
colab/
  ai_reel_director.ipynb  # interactive package worker (Phase 4)
docs/reel-director/
  ARCHITECTURE_AUDIT.md
data/reel-projects/       # ignored local manifests
```

Production deployment will replace the local repository with a Supabase/object-storage adapter without changing orchestration logic.

## MVP plan and acceptance gates

1. **Control plane — implemented:** create owner-scoped projects; validate and atomically persist manifests; enforce legal transitions; resume failed/interrupted work; select models by task/VRAM/licence; estimate compute and storage.
2. **Content adapters:** real sourced research output; five scored hooks; selected angle; script, caption, and timed beats; structured-output validation; no fabricated citations.
3. **Preproduction:** creative brief and editable storyboard; durations sum to target; user approval recorded before compute.
4. **One visual route:** ComfyUI preflight plus one still and one image-to-video workflow; checkpoint every attempt; hard retry caps.
5. **Audio/post:** one real TTS route, subtitle timing, FFmpeg 1080×1920 H.264/AAC assembly, measurable QC.
6. **Colab package:** interactive notebook, Drive persistence, hardware/storage checks, restart/resume demonstration. No prohibited remote-control path.

The end-to-end MVP is accepted only after a real topic produces real files through every configured adapter and the final MP4 passes ffprobe/FFmpeg checks. A build or dry run alone is insufficient.

## Attribution policy

Keep this audit's repository and commit references. If code, workflow JSON, or assets are later copied or adapted, add the original licence, copyright, commit, and required NOTICE alongside the file. Model licences must be recorded separately from repository code licences.

## Runtime agent architecture

Anga's named agents are versioned production roles executed by one deterministic, resumable orchestrator. They are not independent chat agents or separate services. `STAGE_AGENT` assigns exactly one accountable role to each substantive stage; `agentReceipt()` records the guide version, source playbooks, and non-negotiable rules in every artifact. The orchestrator alone advances state, applies budgets, requests human approval, retries a failed stage, and delivers output.

The media gateway is a separate worker service, not an agent. It persists job metadata, idempotency keys, request payloads, results, and checksums under `data/media-worker`, reloads them at startup, and resumes queued or running requests. Scene MP4s and `generation-checkpoint.json` are also persisted in the project artifact store, so a pipeline retry reuses completed scenes instead of spending compute again.

Visual QC has two layers: FFmpeg performs deterministic file, motion, duration, darkness, codec, and frame checks; Qwen3-VL inspects the generated scene contact sheet for topic relevance, malformed objects, corrupted lettering or logos, blur, incoherent composition, and visible generation artifacts. A failed visual assessment stops delivery and retains its report for review.
