# Graph Report - Anga   (2026-11-27)

## Corpus Check
- 182 files · ~78,143 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 27 file(s) not represented in the graph (top: .ttf 22, (none) 2, .example 1)

## Summary
- 1165 nodes · 2750 edges · 47 communities (39 shown, 8 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 48 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `530a8edd`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- anga_reel_worker.py
- Implementation Plan: School DNA Graphic Designer
- pipeline.ts
- 202611160002_phase2_intelligence.sql
- canvas.ts
- reel-director/[id]/page.tsx
- content-intelligence.ts
- vitest
- open-media.ts
- topic-research.ts
- package.json
- index.ts
- reel-director.example.yaml
- semantic-quality.ts
- mock.ts
- AI Reel Director — architecture and integration audit
- compilerOptions
- ArtifactStore
- visual-scenes.ts
- reel-director.ts
- model-registry.ts
- ComingSoon
- manifest.ts
- revision-route.ts
- AGENTS.md
- poster-layouts.ts
- dev-with-media.sh
- local-stages.ts
- canvas.test.ts
- open-creative.ts
- creative-quality.ts
- buildBrandPalette
- postcss.config.mjs
- GraphicCanvas.tsx
- School DNA Graphic Designer Tasks
- muapi.ts
- visual-quality.ts
- captions.ts
- graphic-designer.ts
- createSupabaseServerClient
- graphic-designer/page.tsx
- actions/schools.ts

## God Nodes (most connected - your core abstractions)
1. `createSupabaseServerClient()` - 76 edges
2. `vitest` - 52 edges
3. `ArtifactStore` - 48 edges
4. `next` - 32 edges
5. `zod` - 31 edges
6. `ManifestProjectStore` - 30 edges
7. `ProductionManifest` - 26 edges
8. `public.audit_events` - 23 edges
9. `createSupabaseAdminClient()` - 20 edges
10. `public.graphic_design_projects` - 20 edges

## Surprising Connections (you probably didn't know these)
- `Architecture Decisions` --references--> `GraphicDesignProvider`  [INFERRED]
  tasks/plan.md → src/lib/graphic-designer/provider.ts
- `Runtime agent architecture` --references--> `agentReceipt()`  [INFERRED]
  docs/reel-director/ARCHITECTURE_AUDIT.md → src/lib/reel-director/agent-guides.ts
- `Task 3: Build the School DNA prompt/snapshot boundary` --references--> `SchoolDesignDNA`  [INFERRED]
  tasks/plan.md → src/lib/domain/graphic-design.ts
- `ReferencePage()` --calls--> `createSupabaseServerClient()`  [EXTRACTED]
  src/app/(app)/research/[id]/page.tsx → src/lib/supabase/server.ts
- `createSchoolCanvasDocument()` --calls--> `buildSchoolPosterDocument()`  [EXTRACTED]
  src/lib/graphic-designer/canvas.ts → src/lib/graphic-designer/poster-layouts.ts

## Import Cycles
- None detected.

## Communities (47 total, 8 thin omitted)

### Community 0 - "anga_reel_worker.py"
Cohesion: 0.06
Nodes (27): AnimateDiffGenerator, atomic_json_write(), completed_checkpoint(), detect_hardware(), Hardware, heartbeat(), announce(), load_manifest() (+19 more)

### Community 1 - "Implementation Plan: School DNA Graphic Designer"
Cohesion: 0.08
Nodes (25): Architecture Decisions, Checkpoint: Complete, Checkpoint: Foundation, Checkpoint: Static graphics, Current State, Dependency Flow, Detailed Tasks, Explicitly Deferred (+17 more)

### Community 2 - "pipeline.ts"
Cohesion: 0.21
Nodes (19): runtime, POST(), runtime, ProductionStage, assertWithinBudget(), ReelPipeline, StageHandler, StageHandlerContext (+11 more)

### Community 3 - "202611160002_phase2_intelligence.sql"
Cohesion: 0.10
Nodes (53): audit_events_school_created_idx, on_auth_user_created, public.audit_events, public.create_school_with_owner(), public.handle_new_user(), public.profiles, public.school_assets, public.school_members (+45 more)

### Community 4 - "canvas.ts"
Cohesion: 0.11
Nodes (27): document, StubURL, baseElementSchema, CanvasHistory, clampSentence(), exportCanvasDocument(), extractHighlights(), extractTemplateCopy() (+19 more)

### Community 5 - "reel-director/[id]/page.tsx"
Cohesion: 0.09
Nodes (31): ReelProjectPage(), PipelineControls(), request(), runPipeline(), PipelineResponse, ProjectStatus, Props, StageStatus (+23 more)

### Community 6 - "content-intelligence.ts"
Cohesion: 0.07
Nodes (42): zod, analyzeTrendReference(), createTrendReference(), generateConcepts(), safeMessage(), toReferenceContext(), ReferencePage(), ChatCompletionPayload (+34 more)

### Community 7 - "vitest"
Cohesion: 0.11
Nodes (16): envLocalPath, nextConfig, PLACEHOLDERS, vitest, safeId(), StoredArtifact, MotionPreset, execute (+8 more)

### Community 8 - "open-media.ts"
Cohesion: 0.11
Nodes (20): cancellationSchema, ensureTrailingSlash(), Fetch, identifierSchema, jobIdSchema, OpenMediaJobRequest, openMediaJobRequestSchema, OpenMediaJobStatus (+12 more)

### Community 9 - "topic-research.ts"
Cohesion: 0.18
Nodes (14): extractResponseSchema, isTransientStatus(), keywords(), MediaWikiResearchProvider, relevance(), researchQuery(), ResearchUnavailableError, searchResponseSchema (+6 more)

### Community 10 - "package.json"
Cohesion: 0.05
Nodes (46): dependencies, next@16.4.6, react-dom@19.3.1, @supabase/ssr@^0.8.0, @supabase/supabase-js@^2.84.0, zod@^4.1.12, devDependencies, eslint@^9.39.1 (+38 more)

### Community 11 - "index.ts"
Cohesion: 0.11
Nodes (24): assertConsent(), BaseRepurposeInput, buildRepurposePlan(), BuildRepurposePlanInput, CommandPlan, createRepurposePipeline(), createTranscriptionPlan(), deduplicateHighlights() (+16 more)

### Community 12 - "reel-director.example.yaml"
Cohesion: 0.10
Nodes (19): content, default_aspect_ratio, default_duration, default_language, target_platform, gpu, allow_paid_api, fallback_enabled (+11 more)

### Community 13 - "semantic-quality.ts"
Cohesion: 0.14
Nodes (18): createOpenWeightSemanticJudge(), createSemanticQualityProvider, deterministicIssues(), endpoint(), evaluateSemanticQuality(), findingSchema, findingsSchema, legacyFindingsSchema (+10 more)

### Community 14 - "mock.ts"
Cohesion: 0.09
Nodes (13): enrichRow(), getCurrentUser(), getState(), getTable(), globalForMock, handleRpc(), MockCookieAdapter, MockDatabaseState (+5 more)

### Community 15 - "AI Reel Director — architecture and integration audit"
Cohesion: 0.11
Nodes (16): Anga Colab GPU worker, AI Reel Director — architecture and integration audit, Attribution policy, Compatibility and conflicts, Executive decision, Google Colab boundary, Model and resource strategy, MVP plan and acceptance gates (+8 more)

### Community 16 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "ArtifactStore"
Cohesion: 0.20
Nodes (7): ArtifactStore, safeRelativePath(), ProductionManifest, dimensions(), escapeFilterPath(), execute, FfmpegWorker

### Community 18 - "visual-scenes.ts"
Cohesion: 0.17
Nodes (16): DirectionContext, DIRECTIONS, directShot(), genericDirection(), isWaterTopic(), motionPresetForNarration(), VisualStyle, createMotionSceneLayers() (+8 more)

### Community 19 - "reel-director.ts"
Cohesion: 0.17
Nodes (14): approveAndRunReelPipeline(), projectIdSchema, requireUser(), runReelPipeline(), runUntilGate(), POST(), GET(), runtime (+6 more)

### Community 20 - "model-registry.ts"
Cohesion: 0.29
Nodes (6): CommercialUse, MODEL_REGISTRY, ModelProfile, ModelTask, QUALITY_RANK, selectModel()

### Community 21 - "ComingSoon"
Cohesion: 0.60
Nodes (3): Page(), Page(), ComingSoon()

### Community 22 - "manifest.ts"
Cohesion: 0.10
Nodes (21): approvalRecordSchema, computeBudgetSchema, createProductionManifest(), CreateProjectInput, currentProductionManifestSchema, emptyResourceUsage(), jsonRecordSchema, legacyProductionManifestSchema (+13 more)

### Community 23 - "revision-route.ts"
Cohesion: 0.12
Nodes (20): extensions, GET(), runtime, POST(), runtime, POST(), runtime, GET() (+12 more)

### Community 26 - "poster-layouts.ts"
Cohesion: 0.28
Nodes (7): BrandPalette, buildSchoolPosterDocument(), ExtractedTemplateCopy, getStyleCategory(), PosterBuildContext, resolveOccasionCopy(), GraphicDesignCategoryId

### Community 28 - "local-stages.ts"
Cohesion: 0.15
Nodes (17): applyManifestPatch(), buildScriptDocument(), cleanText(), ContentBrief, createLocalStageHandlers(), LocalStageOptions, makeBrief(), MediaWorker (+9 more)

### Community 29 - "canvas.test.ts"
Cohesion: 0.18
Nodes (9): applyCanvasCommand(), canvasDocumentSchema, clamp(), commit(), createSchoolCanvasDocument(), finalizeDocument(), makeLogoOrMonogram(), placeInside() (+1 more)

### Community 30 - "open-creative.ts"
Cohesion: 0.17
Nodes (10): contentFromPayload(), generate(), CreativeScript, CreativeStrategy, ProviderOptions, ScriptInput, scriptSchema, StrategyInput (+2 more)

### Community 31 - "creative-quality.ts"
Cohesion: 0.36
Nodes (6): containsRelatedWord(), CreativeQualityInput, CreativeQualityReport, evaluateCreativeQuality(), keywords(), STOP_WORDS

### Community 32 - "buildBrandPalette"
Cohesion: 0.43
Nodes (7): buildBrandPalette(), contrastInk(), hexToRgb(), mixHex(), normalizeHex(), relativeLuminance(), rgbToHex()

### Community 37 - "GraphicCanvas.tsx"
Cohesion: 0.14
Nodes (19): react@19.3.1, react, CanvasAsset, Drag, elementLabel(), GraphicCanvas(), GraphicCanvasProps, loadImage() (+11 more)

### Community 39 - "School DNA Graphic Designer Tasks"
Cohesion: 0.25
Nodes (7): Checkpoint: Complete, Checkpoint: Foundation, Checkpoint: Static graphics, Phase 1: Secure foundation, Phase 2: First complete graphic flow, Phase 3: Product completion, School DNA Graphic Designer Tasks

### Community 40 - "muapi.ts"
Cohesion: 0.08
Nodes (34): acknowledgementSchema, assetSchema, configSchema, eventPageSchema, GraphicDesignProviderConfig, jobStatusSchema, MuapiGraphicDesignProvider, queuedJobSchema (+26 more)

### Community 41 - "visual-quality.ts"
Cohesion: 0.33
Nodes (4): extractJson(), OpenVisualQualityJudge, VisualAssessment, visualAssessmentSchema

### Community 42 - "captions.ts"
Cohesion: 0.47
Nodes (4): buildTimedCaptions(), CaptionCue, captionsToSrt(), srtTime()

### Community 48 - "graphic-designer.ts"
Cohesion: 0.05
Nodes (58): approveGraphicDesignAsset(), approveGraphicDesignPlan(), createGraphicDesignProject(), fail(), importGraphicAsset(), managerProjectContext(), projectContext(), projectIdSchema (+50 more)

### Community 49 - "createSupabaseServerClient"
Cohesion: 0.06
Nodes (54): next, @supabase/ssr, @supabase/supabase-js, requestPasswordReset(), resolveOrigin(), signIn(), signOut(), signUp() (+46 more)

### Community 50 - "graphic-designer/page.tsx"
Cohesion: 0.16
Nodes (16): @testing-library/react@^16.3.0, @testing-library/react, GraphicDesignerPage(), GraphicDesignBrief(), GraphicDesignBriefProps, SchoolOption, contentConceptSchema, school (+8 more)

### Community 55 - "actions/schools.ts"
Cohesion: 0.11
Nodes (27): createSchool(), deleteSchool(), friendlySchoolError(), logoTypes, parseLogo(), schoolIdSchema, schoolPayload(), updateSchool() (+19 more)

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `zod` connect `content-intelligence.ts` to `canvas.ts`, `muapi.ts`, `topic-research.ts`, `package.json`, `visual-quality.ts`, `open-media.ts`, `semantic-quality.ts`, `graphic-designer.ts`, `createSupabaseServerClient`, `graphic-designer/page.tsx`, `reel-director.ts`, `actions/schools.ts`, `manifest.ts`, `revision-route.ts`, `open-creative.ts`?**
  _High betweenness centrality (0.153) - this node is a cross-community bridge._
- **Should `anga_reel_worker.py` be split into smaller, more focused modules?**
  _Cohesion score 0.05630252100840336 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `pipeline.ts`, `canvas.ts`, `reel-director/[id]/page.tsx`, `content-intelligence.ts`, `open-media.ts`, `topic-research.ts`, `package.json`, `index.ts`, `semantic-quality.ts`, `visual-scenes.ts`, `model-registry.ts`, `manifest.ts`, `revision-route.ts`, `local-stages.ts`, `canvas.test.ts`, `open-creative.ts`, `creative-quality.ts`, `muapi.ts`, `captions.ts`, `graphic-designer.ts`, `createSupabaseServerClient`, `graphic-designer/page.tsx`, `actions/schools.ts`?**
  _High betweenness centrality (0.101) - this node is a cross-community bridge._
- **Should `Implementation Plan: School DNA Graphic Designer` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Why does `createSupabaseServerClient()` connect `createSupabaseServerClient` to `pipeline.ts`, `reel-director/[id]/page.tsx`, `content-intelligence.ts`, `graphic-designer.ts`, `graphic-designer/page.tsx`, `reel-director.ts`, `actions/schools.ts`, `revision-route.ts`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Should `202611160002_phase2_intelligence.sql` be split into smaller, more focused modules?**
  _Cohesion score 0.09950248756218906 - nodes in this community are weakly interconnected._
- **Should `canvas.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10967741935483871 - nodes in this community are weakly interconnected._