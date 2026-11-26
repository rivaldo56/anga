# Anga · SchoolMedia AI

Phase 1 foundation plus the Phase 2 content-intelligence workflow: authentication, multi-school tenancy, School Brand DNA, manual research references, structured AI analysis, and three school-specific creative concepts.

AI Reel Director includes a bounded local production subsystem plus a user-operated Colab GPU worker package. The application creates authenticated, owner-scoped projects, persists atomic resumable manifests, enforces the full stage state machine, and produces a reviewed local FFmpeg delivery. The Colab package performs CUDA/VRAM preflight, runs a configurable AnimateDiff route, validates every clip, checkpoints each shot to Drive, and resumes completed work after interruption. See the [architecture audit](docs/reel-director/ARCHITECTURE_AUDIT.md) and [Colab worker guide](colab/README.md). Colab GPU availability remains external and is never reported as successful until a live preflight passes.

## Local setup

1. Use Node 20.9 or newer (the current workspace uses the bundled Node 24 runtime).
2. Install dependencies with `pnpm install`.
3. Create a Supabase project or local Supabase stack and apply the SQL files in `supabase/migrations/` in filename order.
4. Copy `.env.example` to `.env.local`. Add the project URL and publishable key, then add the server-only service-role and AI provider credentials for Phase 2.
5. Run `pnpm dev`.

The application does not substitute mock authentication, persistence, or AI results. It shows a configuration error until real credentials and migrations are present. Content intelligence runs through an open-weight model on Ollama or a private OpenAI-compatible vLLM endpoint. Never expose `SUPABASE_SERVICE_ROLE_KEY`, `CONTENT_AI_API_KEY`, or worker tokens through a `NEXT_PUBLIC_` variable.

Phase 1 uses a compact token-based stylesheet rather than Tailwind utilities because the current Tailwind/PostCSS release fails under Next.js Turbopack's production build with an ESM interop error. Tailwind stays installed for a later upgrade; no product scope was silently changed.

## Verification

Run `pnpm test`, `pnpm test:coverage`, `pnpm typecheck`, `pnpm lint`, and `pnpm build`. Database RLS and authenticated browser acceptance tests require a configured Supabase environment and two test accounts; they are not considered verified by unit tests.

## Phase boundaries

- Implemented: authentication UI, protected app shell, School Brand DNA, school-scoped RLS, private assets, audit events, manual URL research, evidence-separated analysis, deterministic opportunity scoring, and exactly three original school-grounded concepts.
- External setup required: Supabase Auth/PostgreSQL/Storage, email confirmation settings, the Phase 2 migration, and server-only OpenAI/service-role credentials.
- Deliberately deferred: automated trend discovery, scripts/storyboards, creative production, calendar workflow, approvals, publishing, analytics, n8n, and FFmpeg assembly.

AI reports are internal heuristics, not predictions of views. Educational claims and generated concepts require human fact-checking and approval before production or publishing.

Do not upload identifiable children's media or personal information without documented permission and an approved retention/consent process.
