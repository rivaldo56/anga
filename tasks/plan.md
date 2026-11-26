# Implementation Plan: School DNA Graphic Designer

Source reference: https://github.com/Anil-matcha/Open-AI-Design-Agent

## Overview

Add a Graphic Designer workspace to Anga that turns a school-scoped brief into a reviewable set of branded graphics. Every project captures an immutable snapshot of the selected school's logo, colours, typography, tone, audience, content preferences and education profile. The initial release covers static social graphics and flyers end to end: brief, plan, approval, generation, refinement, history, download and audit. Motion generation and a general node-based workflow editor follow only after the static path is verified.

## Current State

- School DNA already captures the logo, two brand colours, typography, communication tone, audience, content preferences and school/education details.
- Logo files and school assets already use a private Supabase bucket and school membership policies.
- Creative Studio currently lists AI-generated content concepts, but it cannot create a graphic from them.
- Reel Director has useful approval, resumability, artifact and quality-control patterns, but its video pipeline should not be reused as the graphics data model.
- No graphic-design provider, design project/session schema, generation history, editing flow or Graphic Designer UI exists.
- The current environment has no `MU_API_KEY` or equivalent graphic-generation provider configuration.

## Reference Repository Findings

The reference project demonstrates a useful interaction model: chat brief, generated plan, approval/cancel controls, asset history, reference uploads, iterative edits and a freeform canvas. Its backend is primarily a proxy to Muapi's hosted creative-agent endpoints; the advertised model routing and generation do not run locally. Its UI is large JavaScript/React code built for a separate app, while Anga is a typed Next.js/Supabase product with school tenancy. We will reuse the MIT-licensed product ideas and small interaction patterns, but implement them in Anga's architecture.

## Architecture Decisions

- Keep one Next.js application. Add server-only route handlers and a small `GraphicDesignProvider` interface; do not add the reference project's FastAPI service.
- Use a server-side provider key. Never store provider credentials in the browser or Supabase rows.
- Never expose a global provider session listing. Every provider project/job ID must be resolved through an Anga project after checking school membership.
- Persist Anga projects, messages, plans, jobs and asset metadata in Supabase with RLS. Copy completed outputs into the existing private `school-assets` bucket so provider URLs can expire without losing approved work.
- Snapshot School DNA when a design project starts. A later school-profile edit must not silently change an approved design; the user can explicitly refresh the snapshot and regenerate.
- Treat briefs, provider responses and uploaded references as untrusted. Validate size, MIME type, dimensions, JSON shape and remote download limits.
- Require a human plan approval before paid generation. Record generation, approval, rejection, refinement and download events in `audit_events`.
- Start with static deliverables: Instagram post (1:1), Instagram portrait (4:5), story (9:16), landscape banner (16:9) and A4 flyer. Add motion, vectorization/upscaling and workflow graphs in later phases.

## Dependency Flow

```text
School DNA + private school assets
              |
              v
Design schema/RLS -> provider adapter -> server routes/actions
              |              |                 |
              +--------------+-----------------+
                             v
               brief -> plan -> approval -> generation
                             |
                             v
                  asset history/refinement/download
```

## Task List

### Phase 1: Secure foundation

- [ ] Task 1: Confirm provider contract and configuration
- [ ] Task 2: Add school-scoped design persistence and RLS
- [ ] Task 3: Build the School DNA prompt/snapshot boundary

### Checkpoint: Foundation

- [ ] Contract tests pass without a live provider key
- [ ] Cross-school reads and writes are rejected by RLS
- [ ] Provider key is server-only and no raw provider error reaches the UI

### Phase 2: First complete graphic flow

- [ ] Task 4: Create a branded design project and approve its plan
- [ ] Task 5: Generate, import and review static assets
- [ ] Task 6: Refine, regenerate, save and download an asset

### Checkpoint: Static graphics

- [ ] One authorised school manager can create a project from School DNA, approve its plan, receive at least one real graphic, refine it and download the stored result
- [ ] A viewer cannot start paid generation or alter assets
- [ ] Provider failure, timeout and partial completion remain recoverable

### Phase 3: Product completion

- [ ] Task 7: Add reusable templates and concept handoff
- [ ] Task 8: Add the lightweight composition canvas
- [ ] Task 9: Add motion and advanced export as separate capabilities

### Checkpoint: Complete

- [ ] Desktop and mobile critical paths pass Playwright
- [ ] Unit, integration, RLS, lint, typecheck and production build checks pass
- [ ] Live provider smoke test and authenticated operator journey are recorded separately from local test results

## Detailed Tasks

### Task 1: Confirm provider contract and configuration

**Description:** Create the narrow provider contract Anga needs: create project/session, propose plan, start approved job, read events/status, list assets, upload a reference and request an edit. Implement the Muapi adapter behind that contract, with timeouts, safe error mapping and mocked contract tests. Add `MU_API_KEY` and `MU_API_BASE_URL` to `.env.example`; keep both server-only. Before any paid smoke test, verify the current endpoint shapes and account billing/limits.

**Acceptance criteria:**
- [ ] The application fails closed with a clear setup message when the key is absent.
- [ ] All provider payloads and responses are schema-validated and time-bounded.
- [ ] No provider key, raw upstream body or global session list reaches a browser response.

**Verification:**
- [ ] Focused provider contract tests pass with mocked success, timeout, malformed response and upstream failure.
- [ ] Secret scan confirms the key is not present in client bundles or committed files.

**Dependencies:** None

**Files likely touched:**
- `.env.example`
- `src/lib/graphic-designer/provider.ts`
- `src/lib/graphic-designer/muapi.ts`
- `src/lib/graphic-designer/provider.test.ts`

**Estimated scope:** Medium

### Task 2: Add school-scoped design persistence and RLS

**Description:** Add design projects, messages/jobs and generated assets with foreign keys to `schools`, manager-only mutations, member reads, bounded JSON fields and audit RPCs. Store remote IDs as implementation data and make all browser operations use Anga IDs. Extend the existing private bucket policies for design references and outputs.

**Acceptance criteria:**
- [ ] Projects and assets are isolated by school membership.
- [ ] Only operators and school admins can create, approve, refine or delete designs.
- [ ] Asset rows cannot point outside their school's storage prefix.

**Verification:**
- [ ] Migration/RLS tests cover manager, viewer, non-member and anonymous access.
- [ ] Migration applies cleanly to a disposable/local database before the existing Anga project.

**Dependencies:** Task 1

**Files likely touched:**
- `supabase/migrations/*_graphic_designer.sql`
- `src/lib/authz/schools.ts`
- `src/lib/authz/schools.test.ts`

**Estimated scope:** Medium

### Task 3: Build the School DNA prompt/snapshot boundary

**Description:** Define and validate the immutable `SchoolDesignDNA` snapshot. Resolve a signed logo/reference URL only on the server, translate verified school fields into explicit design constraints, and keep admissions or marketing claims separate from visual style instructions. Add a visible DNA summary before generation.

**Acceptance criteria:**
- [ ] Every project records the exact School DNA version used for generation.
- [ ] Missing optional fields degrade safely; missing required identity fields block generation with a useful message.
- [ ] School text is treated as data and cannot inject provider/system instructions.

**Verification:**
- [ ] Unit tests cover complete, minimal, stale and malicious School DNA values.

**Dependencies:** Task 2

**Files likely touched:**
- `src/lib/domain/graphic-design.ts`
- `src/lib/graphic-designer/school-dna.ts`
- `src/lib/graphic-designer/school-dna.test.ts`

**Estimated scope:** Small

### Task 4: Create a branded design project and approve its plan

**Description:** Add a Graphic Designer page with school selector, deliverable presets, brief, copy, reference uploads and School DNA summary. The provider proposes a bounded deliverable plan; the user can edit the brief, approve or cancel before paid generation. Existing Creative Studio concepts can prefill the brief but cannot bypass approval.

**Acceptance criteria:**
- [ ] A manager can create a project for exactly one authorised school.
- [ ] The proposed plan shows asset type, dimensions, copy, visual direction and provider cost/credit estimate when available.
- [ ] Generation cannot start before explicit approval.

**Verification:**
- [ ] Component/action tests cover create, validation, unauthorised school, approval and cancel.
- [ ] Manual desktop/mobile check confirms the first viewport makes school, brief, DNA and next action clear.

**Dependencies:** Tasks 1-3

**Files likely touched:**
- `src/app/(app)/graphic-designer/page.tsx`
- `src/app/(app)/graphic-designer/[id]/page.tsx`
- `src/app/actions/graphic-designer.ts`
- `src/components/GraphicDesignBrief.tsx`
- `src/components/GraphicDesignPlan.tsx`
- `src/components/AppShell.tsx`

**Estimated scope:** Medium

### Task 5: Generate, import and review static assets

**Description:** Start the approved job, poll or stream status through authenticated Anga routes, import completed files into `school-assets`, calculate checksums and show partial progress. The review grid displays the School DNA used, provider/model metadata, dimensions and a clear failed/retry state.

**Acceptance criteria:**
- [ ] Completed outputs are copied to private Anga storage and remain available after provider links expire.
- [ ] Refreshing or reconnecting resumes the current job instead of starting another paid job.
- [ ] Partial completion preserves successful assets and offers a scoped retry.

**Verification:**
- [ ] Integration tests cover duplicate submission, polling, partial output, expired URL, oversized download and retry.
- [ ] A live provider smoke test produces one real, correctly branded static asset after credentials are configured.

**Dependencies:** Task 4

**Files likely touched:**
- `src/app/api/graphic-designer/[id]/run/route.ts`
- `src/app/api/graphic-designer/[id]/status/route.ts`
- `src/lib/graphic-designer/jobs.ts`
- `src/components/GraphicAssetGrid.tsx`

**Estimated scope:** Medium

### Task 6: Refine, regenerate, save and download an asset

**Description:** Let a manager select an output and request a natural-language edit, optionally attaching approved school references. Keep parent/version lineage, require approval for materially changed copy or claims, and download only from Anga storage through an authorised route.

**Acceptance criteria:**
- [ ] Every refinement creates a new version and preserves its parent.
- [ ] Users can compare versions, mark one approved and download it.
- [ ] Reference uploads enforce type/size limits and show the consent reminder for identifiable learners.

**Verification:**
- [ ] Tests cover edit lineage, rejected MIME types, viewer denial and authorised byte-range download.

**Dependencies:** Task 5

**Files likely touched:**
- `src/app/api/graphic-designer/[id]/refine/route.ts`
- `src/app/api/graphic-designer/assets/[assetId]/download/route.ts`
- `src/components/GraphicAssetReview.tsx`

**Estimated scope:** Medium

### Task 7: Add reusable templates and concept handoff

**Description:** Add a small curated template list for the supported formats and a “Create graphic” action on Creative Studio concepts. Templates provide dimensions and required fields; School DNA and the selected concept supply content. Avoid a general template builder until real usage shows a need.

**Acceptance criteria:**
- [ ] A concept handoff opens a prefilled project for the same school.
- [ ] Five supported templates produce bounded, editable plans.
- [ ] Template use never bypasses plan approval.

**Verification:**
- [ ] Tests cover school matching, prefill mapping and every template's required fields.

**Dependencies:** Task 6

**Files likely touched:**
- `src/lib/graphic-designer/templates.ts`
- `src/app/(app)/studio/page.tsx`
- `src/app/(app)/graphic-designer/page.tsx`

**Estimated scope:** Small

### Task 8: Add the lightweight composition canvas

**Description:** Add only the editing controls validated by the static workflow: place generated images, school logo and text; move/resize; layer order; lock/hide; undo/redo; and export at the selected template size. Reuse a focused canvas dependency only if native DOM/CSS cannot meet export fidelity. Do not port the reference project's monolithic canvas component.

**Acceptance criteria:**
- [ ] A user can arrange approved assets and export the selected format without losing brand fonts or colours.
- [ ] Canvas state persists per design project and survives reload.
- [ ] Keyboard and pointer controls are accessible and mobile has a usable review/edit path.

**Verification:**
- [ ] Unit tests cover immutable canvas state changes and export dimensions.
- [ ] Playwright covers arrange, reload and export on desktop; mobile covers review and basic edits.

**Dependencies:** Task 7

**Files likely touched:**
- `src/components/GraphicCanvas.tsx`
- `src/lib/graphic-designer/canvas.ts`
- `src/lib/graphic-designer/canvas.test.ts`

**Estimated scope:** Medium

### Task 9: Add motion and advanced export as separate capabilities

**Description:** After static generation is stable, add optional animated-logo/social-video jobs and provider-backed background removal, vectorization or upscaling. Reuse Reel Director's resumable-job and approval lessons while keeping graphic projects independent. Add a visual workflow builder only if repeatable multi-step school workflows are an observed requirement.

**Acceptance criteria:**
- [ ] Each advanced operation has an explicit cost estimate, approval and cancel path.
- [ ] Long-running jobs resume after refresh and preserve completed outputs.
- [ ] Motion outputs are reviewed before download or publication.

**Verification:**
- [ ] Contract/integration tests cover each enabled capability.
- [ ] One live smoke test is recorded per enabled provider operation.

**Dependencies:** Task 8

**Files likely touched:**
- `src/lib/graphic-designer/capabilities.ts`
- `src/app/api/graphic-designer/[id]/*`
- `src/components/GraphicDesignAdvancedTools.tsx`

**Estimated scope:** Medium per capability

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| The reference app depends on Muapi despite “self-hosted” wording | High | Keep a provider interface, verify current API/costs, and state clearly when content leaves Anga |
| A shared provider account can expose other schools' remote sessions | High | Never proxy list/global IDs; resolve every remote ID through an authorised Anga project |
| Paid duplicate jobs after refresh or retry | High | Idempotency key per approved plan and resumable persisted job state |
| Generated text or school claims are inaccurate | High | Plan/copy review before generation; require fresh approval after material copy changes |
| Provider URLs expire or leak | High | Import outputs into private Supabase storage, use short signed URLs and validate downloads |
| Identifiable learner images lack consent | High | Consent reminder, manager-only uploads, audit trail and no automatic public publishing |
| Full canvas import adds a large, brittle UI surface | Medium | Deliver review/refinement first; add only proven composition controls in Task 8 |
| Current live operator journey is not verified | Medium | Keep local, schema, provider and authenticated E2E evidence separate |

## Setup Needed for Live Generation

1. A Muapi account/API key, or a deliberate choice of another compatible image provider.
2. Confirmation of allowed models, spending limit and whether school assets may be processed by that provider.
3. Apply the new migration to the existing Anga Supabase project after local review.
4. Run one low-cost live asset through the full authenticated flow and verify the stored output, audit event and cross-school denial.

## Explicitly Deferred

- Importing the reference app as a second standalone frontend/backend.
- Advertising support for 200+ models before individual capabilities are verified.
- Automatic publishing to social platforms.
- A community template marketplace, arbitrary workflow graph or public sharing.
- Training a custom school model; School DNA conditioning and approved references cover the first release.
