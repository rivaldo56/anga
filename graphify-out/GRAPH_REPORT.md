# Graph Report - Anga   (2026-11-26)

## Corpus Check
- 166 files · ~57,674 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .css 1)

## Summary
- 1052 nodes · 2396 edges · 61 communities (42 shown, 19 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 46 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- anga_reel_worker.py
- Implementation Plan: School DNA Graphic Designer
- reel-director.ts
- 202611160002_phase2_intelligence.sql
- local-stages.ts
- reel-director/[id]/page.tsx
- content-intelligence.ts
- ArtifactStore
- open-media.ts
- topic-research.ts
- devDependencies
- index.ts
- reel-director.example.yaml
- semantic-quality.ts
- graphic-designer.ts
- AI Reel Director — architecture and integration audit
- compilerOptions
- getSupabaseConfig
- visual-scenes.ts
- SchoolForm.tsx
- model-registry.ts
- ComingSoon
- authz/schools.ts
- revision-route.ts
- AGENTS.md
- allowBuilds
- dev-with-media.sh
- 315707d5-fc28-4188-a495-ea67bd5bb0a5/script/script.md
- 5d9261c7-dc22-4d64-8ad7-2a811eacdeab/script/script.md
- 7951b9fd-f5c9-4610-9dfe-8c17831ca0ad/script/script.md
- c5c2dbcc-e793-4e58-8055-287a6da98ac0/script/script.md
- edd49313-caee-4ff4-99d6-5cd57720c749/script/script.md
- postcss.config.mjs
- canvas.ts
- School DNA Graphic Designer Tasks
- muapi.ts
- package.json
- school-dna.ts
- scripts
- dependencies
- eslint
- app/layout.tsx
- createSupabaseServerClient
- graphic-designer/[id]/page.tsx
- auth.ts
- graphic-designer/page.tsx
- image.ts
- creative-quality.ts
- captions.ts
- @vitest/coverage-v8@^4.0.18
- actions/schools.ts
- plan.ts
- school.ts
- schools/[id]/page.tsx
- @testing-library/jest-dom
- @types/react-dom@^19.2.2

## God Nodes (most connected - your core abstractions)
1. `createSupabaseServerClient()` - 58 edges
2. `ArtifactStore` - 48 edges
3. `vitest` - 48 edges
4. `ManifestProjectStore` - 30 edges
5. `zod` - 29 edges
6. `next` - 27 edges
7. `ProductionManifest` - 26 edges
8. `public.audit_events` - 23 edges
9. `public.graphic_design_projects` - 20 edges
10. `createLocalStageHandlers()` - 19 edges

## Surprising Connections (you probably didn't know these)
- `Runtime agent architecture` --references--> `agentReceipt()`  [INFERRED]
  docs/reel-director/ARCHITECTURE_AUDIT.md → src/lib/reel-director/agent-guides.ts
- `manifest()` --calls--> `createProductionManifest()`  [EXTRACTED]
  src/lib/reel-director/state-machine.test.ts → src/lib/reel-director/manifest.ts
- `runUntilGate()` --calls--> `OpenMediaWorker`  [EXTRACTED]
  src/app/actions/reel-director.ts → src/lib/reel-director/workers/open-media.ts
- `POST()` --calls--> `OpenMediaWorker`  [EXTRACTED]
  src/app/api/reel-director/[id]/run/route.ts → src/lib/reel-director/workers/open-media.ts
- `ReelWorkerTest` --uses--> `Hardware`  [INFERRED]
  colab/test_anga_reel_worker.py → colab/anga_reel_worker.py

## Import Cycles
- None detected.

## Communities (61 total, 19 thin omitted)

### Community 0 - "anga_reel_worker.py"
Cohesion: 0.06
Nodes (27): AnimateDiffGenerator, atomic_json_write(), completed_checkpoint(), detect_hardware(), Hardware, heartbeat(), announce(), load_manifest() (+19 more)

### Community 1 - "Implementation Plan: School DNA Graphic Designer"
Cohesion: 0.07
Nodes (26): Architecture Decisions, Checkpoint: Complete, Checkpoint: Foundation, Checkpoint: Static graphics, Current State, Dependency Flow, Detailed Tasks, Explicitly Deferred (+18 more)

### Community 2 - "reel-director.ts"
Cohesion: 0.07
Nodes (46): approveAndRunReelPipeline(), projectIdSchema, requireUser(), runReelPipeline(), runUntilGate(), POST(), runtime, POST() (+38 more)

### Community 3 - "202611160002_phase2_intelligence.sql"
Cohesion: 0.09
Nodes (53): audit_events_school_created_idx, on_auth_user_created, public.audit_events, public.create_school_with_owner(), public.handle_new_user(), public.profiles, public.school_assets, public.school_members (+45 more)

### Community 4 - "local-stages.ts"
Cohesion: 0.15
Nodes (17): applyManifestPatch(), buildScriptDocument(), cleanText(), ContentBrief, createLocalStageHandlers(), LocalStageOptions, makeBrief(), MediaWorker (+9 more)

### Community 5 - "reel-director/[id]/page.tsx"
Cohesion: 0.09
Nodes (31): ReelProjectPage(), PipelineControls(), request(), runPipeline(), PipelineResponse, ProjectStatus, Props, StageStatus (+23 more)

### Community 6 - "content-intelligence.ts"
Cohesion: 0.07
Nodes (38): analyzeTrendReference(), createTrendReference(), generateConcepts(), safeMessage(), toReferenceContext(), ChatCompletionPayload, ContentIntelligenceProvider, createContentIntelligenceProvider() (+30 more)

### Community 7 - "ArtifactStore"
Cohesion: 0.06
Nodes (41): vitest, runtime, ArtifactStore, safeId(), safeRelativePath(), StoredArtifact, MotionPreset, execute (+33 more)

### Community 8 - "open-media.ts"
Cohesion: 0.11
Nodes (20): cancellationSchema, ensureTrailingSlash(), Fetch, identifierSchema, jobIdSchema, OpenMediaJobRequest, openMediaJobRequestSchema, OpenMediaJobStatus (+12 more)

### Community 9 - "topic-research.ts"
Cohesion: 0.18
Nodes (14): extractResponseSchema, isTransientStatus(), keywords(), MediaWikiResearchProvider, relevance(), researchQuery(), ResearchUnavailableError, searchResponseSchema (+6 more)

### Community 10 - "devDependencies"
Cohesion: 0.17
Nodes (12): devDependencies, jsdom@^27.2.0, tailwindcss@^4.3.5, @tailwindcss/postcss@^4.3.5, @types/react@^19.2.2, typescript@^5.9.3, vitest@^4.0.18, jsdom (+4 more)

### Community 11 - "index.ts"
Cohesion: 0.11
Nodes (24): assertConsent(), BaseRepurposeInput, buildRepurposePlan(), BuildRepurposePlanInput, CommandPlan, createRepurposePipeline(), createTranscriptionPlan(), deduplicateHighlights() (+16 more)

### Community 12 - "reel-director.example.yaml"
Cohesion: 0.10
Nodes (19): content, default_aspect_ratio, default_duration, default_language, target_platform, gpu, allow_paid_api, fallback_enabled (+11 more)

### Community 13 - "semantic-quality.ts"
Cohesion: 0.14
Nodes (18): createOpenWeightSemanticJudge(), createSemanticQualityProvider, deterministicIssues(), endpoint(), evaluateSemanticQuality(), findingSchema, findingsSchema, legacyFindingsSchema (+10 more)

### Community 14 - "graphic-designer.ts"
Cohesion: 0.29
Nodes (16): approveGraphicDesignAsset(), approveGraphicDesignPlan(), managerProjectContext(), projectContext(), projectIdSchema, projectInputSchema, projectMessage(), refreshGraphicDesignGeneration() (+8 more)

### Community 15 - "AI Reel Director — architecture and integration audit"
Cohesion: 0.11
Nodes (16): Anga Colab GPU worker, AI Reel Director — architecture and integration audit, Attribution policy, Compatibility and conflicts, Executive decision, Google Colab boundary, Model and resource strategy, MVP plan and acceptance gates (+8 more)

### Community 16 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "getSupabaseConfig"
Cohesion: 0.24
Nodes (8): @supabase/ssr, NewReferencePage(), TrendReferenceForm(), createSupabaseBrowserClient(), getSupabaseConfig(), refreshSession(), config, proxy()

### Community 18 - "visual-scenes.ts"
Cohesion: 0.17
Nodes (16): DirectionContext, DIRECTIONS, directShot(), genericDirection(), isWaterTopic(), motionPresetForNarration(), VisualStyle, createMotionSceneLayers() (+8 more)

### Community 19 - "SchoolForm.tsx"
Cohesion: 0.23
Nodes (11): EditSchoolPage(), NewSchoolPage(), brandAnswers, colourDistance(), componentToHex(), extractLogoColours(), fonts, SchoolForm() (+3 more)

### Community 20 - "model-registry.ts"
Cohesion: 0.29
Nodes (6): CommercialUse, MODEL_REGISTRY, ModelProfile, ModelTask, QUALITY_RANK, selectModel()

### Community 21 - "ComingSoon"
Cohesion: 0.60
Nodes (3): Page(), Page(), ComingSoon()

### Community 22 - "authz/schools.ts"
Cohesion: 0.70
Nodes (3): canCreateSchool(), canUpdateSchool(), canViewSchool()

### Community 23 - "revision-route.ts"
Cohesion: 0.12
Nodes (21): extensions, GET(), runtime, POST(), runtime, POST(), runtime, GET() (+13 more)

### Community 37 - "canvas.ts"
Cohesion: 0.13
Nodes (20): CanvasAsset, Drag, GraphicCanvas(), GraphicCanvasProps, loadImage(), document, applyCanvasCommand(), baseElementSchema (+12 more)

### Community 39 - "School DNA Graphic Designer Tasks"
Cohesion: 0.25
Nodes (7): Checkpoint: Complete, Checkpoint: Foundation, Checkpoint: Static graphics, Phase 1: Secure foundation, Phase 2: First complete graphic flow, Phase 3: Product completion, School DNA Graphic Designer Tasks

### Community 40 - "muapi.ts"
Cohesion: 0.08
Nodes (34): acknowledgementSchema, assetSchema, configSchema, eventPageSchema, GraphicDesignProviderConfig, jobStatusSchema, MuapiGraphicDesignProvider, queuedJobSchema (+26 more)

### Community 41 - "package.json"
Cohesion: 0.20
Nodes (9): @types/node@^24.10.0, engines, node, name, packageManager, private, type, version (+1 more)

### Community 42 - "school-dna.ts"
Cohesion: 0.13
Nodes (12): zod, createGraphicDesignProject(), fail(), optionalColour, SchoolDesignDNA, schoolDesignDNASchema, createSchoolDesignDNA(), optionalColour (+4 more)

### Community 43 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, dev, dev:next, lint, start, test, test:coverage (+1 more)

### Community 44 - "dependencies"
Cohesion: 0.20
Nodes (10): dependencies, next@16.4.6, react@19.3.1, react-dom@19.3.1, @supabase/ssr@^0.8.0, @supabase/supabase-js@^2.84.0, zod@^4.1.12, react (+2 more)

### Community 45 - "eslint"
Cohesion: 0.40
Nodes (4): eslint@^9.39.1, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 47 - "createSupabaseServerClient"
Cohesion: 0.19
Nodes (11): nextConfig, next, createReelProject(), GET(), DashboardPage(), ReelDirectorPage(), ReferencePage(), ResearchPage() (+3 more)

### Community 48 - "graphic-designer/[id]/page.tsx"
Cohesion: 0.18
Nodes (13): GraphicDesignProjectPage(), GraphicAssetReview(), Props, GraphicDesignAdvancedTools(), GraphicDesignAdvancedToolsProps, canvasDocumentSchema, createSchoolCanvasDocument(), capabilitiesConfigSchema (+5 more)

### Community 49 - "auth.ts"
Cohesion: 0.27
Nodes (6): signIn(), signOut(), signUp(), ProtectedLayout(), AppShell(), links

### Community 50 - "graphic-designer/page.tsx"
Cohesion: 0.21
Nodes (12): @testing-library/react@^16.3.0, @testing-library/react, GraphicDesignerPage(), GraphicDesignBrief(), GraphicDesignBriefProps, SchoolOption, contentConceptSchema, ConceptGraphicPrefill (+4 more)

### Community 51 - "image.ts"
Cohesion: 0.39
Nodes (7): importGraphicAsset(), allowedTypes, imageDimensions(), little24(), text(), validateGraphicAssetUrl(), validDimensions()

### Community 52 - "creative-quality.ts"
Cohesion: 0.36
Nodes (6): containsRelatedWord(), CreativeQualityInput, CreativeQualityReport, evaluateCreativeQuality(), keywords(), STOP_WORDS

### Community 53 - "captions.ts"
Cohesion: 0.47
Nodes (4): buildTimedCaptions(), CaptionCue, captionsToSrt(), srtTime()

### Community 55 - "actions/schools.ts"
Cohesion: 0.38
Nodes (10): createSchool(), deleteSchool(), friendlySchoolError(), logoTypes, parseLogo(), schoolIdSchema, schoolPayload(), updateSchool() (+2 more)

### Community 56 - "plan.ts"
Cohesion: 0.24
Nodes (7): createBuiltInDesignPlan(), dimensions, extractDesignPlan(), GraphicDesignPlan, providerNodeSchema, providerPlanSchema, GraphicDesignEvent

### Community 57 - "school.ts"
Cohesion: 0.32
Nodes (6): hexColour, optionalUrl, SchoolInput, schoolInputSchema, slugifySchoolName(), validSchool

## Knowledge Gaps
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `zod` connect `school-dna.ts` to `reel-director.ts`, `canvas.ts`, `content-intelligence.ts`, `ArtifactStore`, `muapi.ts`, `package.json`, `topic-research.ts`, `open-media.ts`, `dependencies`, `semantic-quality.ts`, `graphic-designer.ts`, `graphic-designer/[id]/page.tsx`, `graphic-designer/page.tsx`, `revision-route.ts`, `actions/schools.ts`, `plan.ts`, `school.ts`?**
  _High betweenness centrality (0.131) - this node is a cross-community bridge._
- **Should `anga_reel_worker.py` be split into smaller, more focused modules?**
  _Cohesion score 0.05630252100840336 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `ArtifactStore` to `reel-director.ts`, `local-stages.ts`, `reel-director/[id]/page.tsx`, `content-intelligence.ts`, `open-media.ts`, `topic-research.ts`, `devDependencies`, `index.ts`, `semantic-quality.ts`, `visual-scenes.ts`, `model-registry.ts`, `authz/schools.ts`, `revision-route.ts`, `canvas.ts`, `muapi.ts`, `package.json`, `school-dna.ts`, `graphic-designer/[id]/page.tsx`, `graphic-designer/page.tsx`, `image.ts`, `creative-quality.ts`, `captions.ts`, `plan.ts`, `school.ts`?**
  _High betweenness centrality (0.125) - this node is a cross-community bridge._
- **Should `Implementation Plan: School DNA Graphic Designer` be split into smaller, more focused modules?**
  _Cohesion score 0.07407407407407407 - nodes in this community are weakly interconnected._
- **Why does `createSupabaseServerClient()` connect `createSupabaseServerClient` to `reel-director.ts`, `reel-director/[id]/page.tsx`, `content-intelligence.ts`, `ArtifactStore`, `school-dna.ts`, `graphic-designer.ts`, `graphic-designer/[id]/page.tsx`, `auth.ts`, `graphic-designer/page.tsx`, `getSupabaseConfig`, `revision-route.ts`, `SchoolForm.tsx`, `actions/schools.ts`, `schools/[id]/page.tsx`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **Should `reel-director.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0741745816372682 - nodes in this community are weakly interconnected._
- **Should `202611160002_phase2_intelligence.sql` be split into smaller, more focused modules?**
  _Cohesion score 0.0937766410912191 - nodes in this community are weakly interconnected._