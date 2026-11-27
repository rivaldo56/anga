# Graph Report - Anga   (2026-11-27)

## Corpus Check
- 184 files · ~79,078 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 27 file(s) not represented in the graph (top: .ttf 22, (none) 2, .example 1)

## Summary
- 1175 nodes · 2757 edges · 52 communities (42 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 48 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `55df6bcd`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- anga_reel_worker.py
- Implementation Plan: School DNA Graphic Designer
- reel-director.ts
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
- graphic-designer.ts
- visual-scenes.ts
- MockQueryBuilder
- model-registry.ts
- ComingSoon
- school-dna.ts
- revision-route.ts
- AGENTS.md
- poster-layouts.ts
- dev-with-media.sh
- local-stages.ts
- canvas.test.ts
- imageDimensions
- creative-quality.ts
- buildBrandPalette
- postcss.config.mjs
- GraphicCanvas.tsx
- School DNA Graphic Designer Tasks
- muapi.ts
- content-intelligence.test.ts
- captions.ts
- plan.ts
- zod
- trend-analysis.ts
- Graphic template design audit — 27 November 2026
- allowBuilds
- graphic-designer/[id]/page.tsx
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
- `GET()` --calls--> `createSupabaseServerClient()`  [EXTRACTED]
  src/app/api/graphic-designer/photos/[assetId]/route.ts → src/lib/supabase/server.ts
- `runUntilGate()` --calls--> `OpenMediaWorker`  [EXTRACTED]
  src/app/actions/reel-director.ts → src/lib/reel-director/workers/open-media.ts

## Import Cycles
- None detected.

## Communities (52 total, 10 thin omitted)

### Community 0 - "anga_reel_worker.py"
Cohesion: 0.06
Nodes (27): AnimateDiffGenerator, atomic_json_write(), completed_checkpoint(), detect_hardware(), Hardware, heartbeat(), announce(), load_manifest() (+19 more)

### Community 1 - "Implementation Plan: School DNA Graphic Designer"
Cohesion: 0.08
Nodes (25): Architecture Decisions, Checkpoint: Complete, Checkpoint: Foundation, Checkpoint: Static graphics, Current State, Dependency Flow, Detailed Tasks, Explicitly Deferred (+17 more)

### Community 2 - "reel-director.ts"
Cohesion: 0.08
Nodes (46): approveAndRunReelPipeline(), createReelProject(), projectIdSchema, requireUser(), runReelPipeline(), runUntilGate(), POST(), runtime (+38 more)

### Community 3 - "202611160002_phase2_intelligence.sql"
Cohesion: 0.10
Nodes (53): audit_events_school_created_idx, on_auth_user_created, public.audit_events, public.create_school_with_owner(), public.handle_new_user(), public.profiles, public.school_assets, public.school_members (+45 more)

### Community 4 - "canvas.ts"
Cohesion: 0.11
Nodes (27): baseElementSchema, CanvasCommand, CanvasHistory, clampSentence(), exportCanvasDocument(), extractHighlights(), extractTemplateCopy(), FONT_STACKS (+19 more)

### Community 5 - "reel-director/[id]/page.tsx"
Cohesion: 0.08
Nodes (33): @testing-library/react@^16.3.0, @testing-library/react, ReelProjectPage(), PipelineControls(), request(), runPipeline(), PipelineResponse, ProjectStatus (+25 more)

### Community 6 - "content-intelligence.ts"
Cohesion: 0.19
Nodes (10): ChatCompletionPayload, ContentIntelligenceProvider, isDisallowedHostedProvider(), ReferenceContext, SchoolContext, ConceptGenerationOutput, conceptGenerationOutputSchema, ConceptGenerationRequest (+2 more)

### Community 7 - "vitest"
Cohesion: 0.05
Nodes (47): envLocalPath, nextConfig, PLACEHOLDERS, vitest, GET(), runtime, ArtifactStore, safeId() (+39 more)

### Community 8 - "open-media.ts"
Cohesion: 0.11
Nodes (20): cancellationSchema, ensureTrailingSlash(), Fetch, identifierSchema, jobIdSchema, OpenMediaJobRequest, openMediaJobRequestSchema, OpenMediaJobStatus (+12 more)

### Community 9 - "topic-research.ts"
Cohesion: 0.18
Nodes (14): extractResponseSchema, isTransientStatus(), keywords(), MediaWikiResearchProvider, relevance(), researchQuery(), ResearchUnavailableError, searchResponseSchema (+6 more)

### Community 10 - "package.json"
Cohesion: 0.05
Nodes (47): dependencies, next@16.4.6, react@19.3.1, react-dom@19.3.1, @supabase/ssr@^0.8.0, @supabase/supabase-js@^2.84.0, zod@^4.1.12, devDependencies (+39 more)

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
Cohesion: 0.18
Nodes (12): enrichRow(), getCurrentUser(), getState(), getTable(), globalForMock, handleRpc(), MockCookieAdapter, MockDatabaseState (+4 more)

### Community 15 - "AI Reel Director — architecture and integration audit"
Cohesion: 0.11
Nodes (16): Anga Colab GPU worker, AI Reel Director — architecture and integration audit, Attribution policy, Compatibility and conflicts, Executive decision, Google Colab boundary, Model and resource strategy, MVP plan and acceptance gates (+8 more)

### Community 16 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "graphic-designer.ts"
Cohesion: 0.23
Nodes (18): approveGraphicDesignAsset(), approveGraphicDesignPlan(), createGraphicDesignProject(), fail(), managerProjectContext(), projectContext(), projectIdSchema, projectInputSchema (+10 more)

### Community 18 - "visual-scenes.ts"
Cohesion: 0.17
Nodes (16): DirectionContext, DIRECTIONS, directShot(), genericDirection(), isWaterTopic(), motionPresetForNarration(), VisualStyle, createMotionSceneLayers() (+8 more)

### Community 20 - "model-registry.ts"
Cohesion: 0.29
Nodes (6): CommercialUse, MODEL_REGISTRY, ModelProfile, ModelTask, QUALITY_RANK, selectModel()

### Community 21 - "ComingSoon"
Cohesion: 0.60
Nodes (3): Page(), Page(), ComingSoon()

### Community 22 - "school-dna.ts"
Cohesion: 0.20
Nodes (7): optionalColour, SchoolDesignDNA, schoolDesignDNASchema, optionalColour, schoolRecordSchema, completeSchool, Task 3: Build the School DNA prompt/snapshot boundary

### Community 23 - "revision-route.ts"
Cohesion: 0.11
Nodes (23): extensions, GET(), runtime, POST(), runtime, POST(), runtime, GET() (+15 more)

### Community 26 - "poster-layouts.ts"
Cohesion: 0.28
Nodes (7): BrandPalette, buildSchoolPosterDocument(), ExtractedTemplateCopy, getStyleCategory(), PosterBuildContext, resolveOccasionCopy(), GraphicDesignCategoryId

### Community 28 - "local-stages.ts"
Cohesion: 0.15
Nodes (17): applyManifestPatch(), buildScriptDocument(), cleanText(), ContentBrief, createLocalStageHandlers(), LocalStageOptions, makeBrief(), MediaWorker (+9 more)

### Community 29 - "canvas.test.ts"
Cohesion: 0.20
Nodes (7): applyCanvasCommand(), clamp(), commit(), finalizeDocument(), placeInside(), reconcileCanvasLogo(), document

### Community 30 - "imageDimensions"
Cohesion: 0.29
Nodes (9): importGraphicAsset(), saveBuiltInGraphicExport(), uploadGraphicCanvasPhoto(), allowedTypes, imageDimensions(), little24(), text(), validateGraphicAssetUrl() (+1 more)

### Community 31 - "creative-quality.ts"
Cohesion: 0.36
Nodes (6): containsRelatedWord(), CreativeQualityInput, CreativeQualityReport, evaluateCreativeQuality(), keywords(), STOP_WORDS

### Community 32 - "buildBrandPalette"
Cohesion: 0.43
Nodes (7): buildBrandPalette(), contrastInk(), hexToRgb(), mixHex(), normalizeHex(), relativeLuminance(), rgbToHex()

### Community 37 - "GraphicCanvas.tsx"
Cohesion: 0.14
Nodes (19): CanvasAsset, Drag, elementLabel(), GraphicCanvas(), GraphicCanvasProps, loadImage(), TemplateContext, document (+11 more)

### Community 39 - "School DNA Graphic Designer Tasks"
Cohesion: 0.25
Nodes (7): Checkpoint: Complete, Checkpoint: Foundation, Checkpoint: Static graphics, Phase 1: Secure foundation, Phase 2: First complete graphic flow, Phase 3: Product completion, School DNA Graphic Designer Tasks

### Community 40 - "muapi.ts"
Cohesion: 0.08
Nodes (34): acknowledgementSchema, assetSchema, configSchema, eventPageSchema, GraphicDesignProviderConfig, jobStatusSchema, MuapiGraphicDesignProvider, queuedJobSchema (+26 more)

### Community 41 - "content-intelligence.test.ts"
Cohesion: 0.25
Nodes (7): extractChatCompletionText(), OpenWeightContentIntelligenceProvider, ProviderResponseError, concepts, reference, report, request

### Community 42 - "captions.ts"
Cohesion: 0.47
Nodes (4): buildTimedCaptions(), CaptionCue, captionsToSrt(), srtTime()

### Community 43 - "plan.ts"
Cohesion: 0.24
Nodes (7): createBuiltInDesignPlan(), dimensions, extractDesignPlan(), GraphicDesignPlan, providerNodeSchema, providerPlanSchema, GraphicDesignEvent

### Community 44 - "zod"
Cohesion: 0.25
Nodes (6): zod, allowedMimeTypes, GET(), runtime, estimateProduction(), preflightInputSchema

### Community 45 - "trend-analysis.ts"
Cohesion: 0.36
Nodes (6): analysisOutputSchema, calculateOpportunityScore(), score, ScoreDimensions, scoreDimensionsSchema, scores

### Community 46 - "Graphic template design audit — 27 November 2026"
Cohesion: 0.33
Nodes (5): Corrections from final review, Graphic template design audit — 27 November 2026, Individual style review, Scope and design decisions, Verification and boundaries

### Community 48 - "graphic-designer/[id]/page.tsx"
Cohesion: 0.16
Nodes (15): react, saveGraphicDesignCanvas(), GraphicDesignProjectPage(), readStringField(), GraphicAssetReview(), Props, GraphicDesignAdvancedTools(), GraphicDesignAdvancedToolsProps (+7 more)

### Community 49 - "createSupabaseServerClient"
Cohesion: 0.05
Nodes (66): next, @supabase/ssr, @supabase/supabase-js, requestPasswordReset(), resolveOrigin(), signIn(), signOut(), signUp() (+58 more)

### Community 50 - "graphic-designer/page.tsx"
Cohesion: 0.19
Nodes (14): GraphicDesignerPage(), GraphicDesignBrief(), GraphicDesignBriefProps, SchoolOption, contentConceptSchema, school, ConceptGraphicPrefill, conceptHandoffSchema (+6 more)

### Community 55 - "actions/schools.ts"
Cohesion: 0.11
Nodes (26): createSchool(), deleteSchool(), friendlySchoolError(), logoTypes, parseLogo(), schoolIdSchema, schoolPayload(), updateSchool() (+18 more)

## Knowledge Gaps
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `zod` connect `zod` to `reel-director.ts`, `canvas.ts`, `content-intelligence.ts`, `vitest`, `muapi.ts`, `topic-research.ts`, `package.json`, `plan.ts`, `open-media.ts`, `trend-analysis.ts`, `semantic-quality.ts`, `graphic-designer/[id]/page.tsx`, `graphic-designer.ts`, `createSupabaseServerClient`, `graphic-designer/page.tsx`, `revision-route.ts`, `school-dna.ts`, `actions/schools.ts`?**
  _High betweenness centrality (0.162) - this node is a cross-community bridge._
- **Should `anga_reel_worker.py` be split into smaller, more focused modules?**
  _Cohesion score 0.05630252100840336 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `reel-director.ts`, `canvas.ts`, `reel-director/[id]/page.tsx`, `content-intelligence.ts`, `open-media.ts`, `topic-research.ts`, `package.json`, `index.ts`, `semantic-quality.ts`, `visual-scenes.ts`, `model-registry.ts`, `school-dna.ts`, `revision-route.ts`, `local-stages.ts`, `canvas.test.ts`, `imageDimensions`, `creative-quality.ts`, `GraphicCanvas.tsx`, `muapi.ts`, `content-intelligence.test.ts`, `captions.ts`, `plan.ts`, `zod`, `trend-analysis.ts`, `graphic-designer/[id]/page.tsx`, `createSupabaseServerClient`, `graphic-designer/page.tsx`, `actions/schools.ts`?**
  _High betweenness centrality (0.112) - this node is a cross-community bridge._
- **Should `Implementation Plan: School DNA Graphic Designer` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Why does `createSupabaseServerClient()` connect `createSupabaseServerClient` to `reel-director.ts`, `reel-director/[id]/page.tsx`, `vitest`, `zod`, `graphic-designer/[id]/page.tsx`, `graphic-designer.ts`, `graphic-designer/page.tsx`, `actions/schools.ts`, `revision-route.ts`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Should `reel-director.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07587382779198636 - nodes in this community are weakly interconnected._
- **Should `202611160002_phase2_intelligence.sql` be split into smaller, more focused modules?**
  _Cohesion score 0.09950248756218906 - nodes in this community are weakly interconnected._