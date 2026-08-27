# MediFlow Windows 10 Desktop Adaptation Implementation Plan

**Goal:** Make MediFlow reliable as a local Web application on Windows 10 at 1920×1080 with 100%/125% scaling, Edge/Chrome, GitHub Desktop integration, and Remotion rendering.

**Architecture:** Preserve the Next.js application and isolate platform behavior in pure helpers. Use a thin PowerShell/CMD entry, a testable Node launcher, self-hosted Fontsource fonts, and targeted desktop overflow guards.

**Spec:** `docs/superpowers/specs/2026-08-27-windows-10-desktop-adaptation-design.md`

## Constraints

- Require Node.js `>=22.13.0`; do not install Node or change the registry.
- Do not introduce Electron/Tauri or change business/auth/content behavior.
- Never overwrite `.env.local` or store credentials in source control.
- Use parameterized process execution without `shell: true`.
- Preserve macOS/Linux behavior.
- Use behavior tests, build artifacts and browser measurements; do not add source-string scanner tests.
- Produce one final commit and push only the adaptation files to `origin/feature-AI创作室`.

## Task 1: Restore TypeScript baseline

- Reproduce `npx tsc --noEmit --incremental false`.
- Repair the actual Vitest call signature failure in `tests/content-json.test.ts` without changing fixture behavior.
- Re-run TypeScript to green.

## Task 2: Windows Remotion browser resolution

- Add failing behavior tests for Windows Remotion, Chrome and Edge candidates plus configured-path priority.
- Export candidate generation with injected platform, arch, cwd, env and exists.
- Use `path.win32` for injected Windows paths and preserve existing macOS/Linux headless-shell behavior.
- Run video rendering, route and smoke suites.

## Task 3: Cross-platform GitHub Desktop

- Add failing tests for safe macOS/Windows process descriptors and rejected platform/URL cases.
- Add `lib/platform/github-desktop.ts`.
- Integrate it into the authenticated route with `execFile(file, args)` and no shell.
- Verify settings/workspace contracts.

## Task 4: One-click Windows launcher

- Add failing behavior tests for version parsing, minimum version, startup decisions, Windows path resolution and injected readiness polling.
- Implement `scripts/windows/launcher.mjs` as the testable core.
- Add thin `scripts/windows/start-mediflow.ps1`, root `Start-MediFlow.cmd`, and `npm run windows:start`.
- Ensure first-run environment creation stops, dependency installation is conditional, readiness precedes browser opening, and timeouts stop only the created process.

## Task 5: Fonts and desktop layout

- Build before changing fonts and confirm the output contains the remote Google Fonts URL.
- Install exact `@fontsource/manrope@5.3.0` and `@fontsource/cormorant-garamond@5.3.0`.
- Import only required weights in `app/layout.tsx`; remove remote CSS import.
- Add Windows CJK fallbacks, min-width guards, 100dvh sidebar and local overflow for dense surfaces at ≥1200px.
- Rebuild and confirm no remote font URL plus local WOFF2 artifacts.
- Measure actual browser overflow at 1920×1080 and 1536×864.

## Task 6: Windows CI and operator documentation

- Add `.github/workflows/windows.yml` on `windows-latest`, Node 22.13.0, running `npm ci`, lint, TypeScript, Vitest and build.
- Document Windows-first double-click setup, `.env.local`, browser overrides, 100%/125% scaling, GitHub Desktop and a real-machine smoke checklist.
- Keep macOS/Linux commands.

## Task 7: Final verification and Git delivery

Run fresh, in order:

```bash
npm run lint
npx tsc --noEmit --incremental false
npm run test:unit
npm run build
node --test tests/rendered-html.test.mjs
```

Then:

1. Run production Chromium checks at 1920×1080 and 1536×864 for `/`, `/admin`, and available dense pages.
2. Audit `git status`, `git diff --check`, changed paths, sensitive strings and generated artifacts.
3. Restore/leave unstaged generated ZIPs and stage explicit adaptation paths only; never use `git add .`.
4. Commit once as `feat: adapt MediFlow for Windows 10`.
5. Push detached HEAD to `refs/heads/feature-AI创作室` without force.
6. Report Windows 10 physical-device smoke checks as residual, not as executed on macOS.
