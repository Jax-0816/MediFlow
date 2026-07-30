# MediFlow Video Production Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Add a local-first article-to-image-video workflow while preserving all existing MediFlow behavior.

**Architecture:** Git-tracked JSON project metadata is separated from private binary assets. Authenticated Next.js routes manage projects and uploads. A Remotion renderer consumes validated project manifests. Existing Production, Assets, and Publishing workspaces expose the workflow without creating a fifth workspace.

**Tech Stack:** Next.js 16, React 19, TypeScript, Zod, Remotion, Node test runner.

## Global Constraints

- Do not expand Trend Intelligence.
- Do not call an image-generation API; the user generates images manually in GPT.
- Do not add automatic publishing, platform credentials, cloud storage, database, TTS, or a global state framework.
- Keep images, audio, caches, and MP4 files under `.mediflow/` and out of Git/public routes.
- Follow strict TDD: write a behavioral test, observe it fail, then add the minimum implementation.
- Each task must leave the project buildable and preserve existing tests.

### Task 1: Video domain and storage

**Files:**
- Modify: `.gitignore`
- Modify: `lib/schemas.ts`
- Create: `lib/video/project-store.ts`
- Create: `lib/video/shotcraft.ts`
- Test: `tests/video-projects.test.ts`

**Steps:**
1. Add failing tests for schema bounds, derived readiness, safe IDs, JSON persistence, and deterministic shot mapping.
2. Run the new test and confirm expected failures.
3. Add video schemas and types, atomic JSON store, private path resolution, and supported motion recipes.
4. Run the new test and full unit suite.
5. Commit the domain slice.

### Task 2: Authenticated project, storyboard, and asset APIs

**Files:**
- Create: `app/api/admin/video-projects/route.ts`
- Create: `app/api/admin/video-projects/[id]/route.ts`
- Create: `app/api/admin/video-projects/[id]/storyboard/route.ts`
- Create: `app/api/admin/video-projects/[id]/assets/route.ts`
- Create: `app/api/admin/video-projects/[id]/assets/[name]/route.ts`
- Modify: `lib/ai-response.ts`
- Test: `tests/video-project-api.test.ts`

**Steps:**
1. Add failing tests for unauthorized access, article-based creation, invalid project IDs, upload limits/MIME validation, and path traversal.
2. Run the focused API tests and confirm expected failures.
3. Implement authenticated CRUD and private asset streaming.
4. Implement storyboard generation through the existing configured text model, validate 6–10 returned scenes, and preserve manual editing fallback.
5. Run focused and full tests; commit the API slice.

### Task 3: video-shotcraft adapter and Remotion rendering

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Create: `scripts/install-video-shotcraft.mjs`
- Create: `video/remotion/index.ts`
- Create: `video/remotion/VideoComposition.tsx`
- Create: `lib/video/render-project.ts`
- Create: `app/api/admin/video-projects/[id]/render/route.ts`
- Create: `app/api/admin/video-projects/[id]/output/route.ts`
- Test: `tests/video-rendering.test.ts`

**Steps:**
1. Add failing tests for render preconditions, render state transitions, manifest conversion, and authenticated output access.
2. Install matching pinned Remotion packages.
3. Implement the cinematic still-image composition, captions, transitions, and optional audio.
4. Implement a fixed-commit video-shotcraft setup command and document its local-only target.
5. Implement one-click local render with durable success/failure state.
6. Run focused tests, build, and a short low-resolution render smoke test; commit the renderer slice.

### Task 4: Production UI

**Files:**
- Modify: `components/admin/workspaces/production/ProductionHome.tsx`
- Create: `app/admin/production/video/page.tsx`
- Create: `app/admin/production/video/[id]/page.tsx`
- Create: `components/admin/workspaces/production/VideoProjectHome.tsx`
- Create: `components/admin/workspaces/production/VideoProjectEditor.tsx`
- Modify: `app/globals.css`
- Test: `tests/video-production-workspace.test.ts`

**Steps:**
1. Add failing UI contract tests for routes, article handoff, prompt copy, upload status, render gating, errors, and responsive navigation.
2. Implement article-to-video creation and project list.
3. Implement scene editing, prompt copying, image/audio upload, ordering, preview, and render controls.
4. Verify keyboard labels, empty/loading/error states, and 390px layout.
5. Run focused tests and build; commit the production UI slice.

### Task 5: Assets, publishing, docs, and regression

**Files:**
- Modify: `components/admin/workspaces/assets/AssetHome.tsx`
- Create: `components/admin/workspaces/assets/VideoLibrary.tsx`
- Modify: `components/admin/workspaces/publishing/PublishingHome.tsx`
- Modify: `README.md`
- Modify: `TODO.md`
- Modify: `docs/ARCHITECTURE.md`
- Test: `tests/video-workspace-integration.test.ts`

**Steps:**
1. Add failing tests for video asset discovery, rendered-project publishing handoff, and public-content separation.
2. Add video assets to Asset Management and rendered/scheduled projects to Publishing Operations.
3. Preserve manual publication and existing calendar behavior.
4. Update product and architecture documentation with storage, licenses, setup, rendering, and recovery instructions.
5. Run unit tests, auth protection tests, type checking, lint, production build, desktop/mobile browser regression, and Git status review.
6. Request code review, fix findings, and commit the final integration slice.
