---
name: visual-qa
description: >-
  Run interactive visual and functional QA for any web frontend using ego-browser (ego-lite).
  Use when verifying local UI/interaction changes, reviewing GitHub frontend PRs, running Design QA
  walkthroughs, capturing before/after visual comparisons, or doing visual smoke checks (Dark/Light
  mode, i18n overflow/missing keys, responsive viewports) with aligned Console/Network runtime
  telemetry, keyframe screenshots, optional video recording, and Warm Handoff.
  Do not use for writing Vitest/Jest unit tests, backend-only API changes, or authoring Playwright E2E test suites.
---

# Visual QA (Interactive & Visual Verification with `ego-browser`)

Run black-box visual & interaction verification, white-box runtime telemetry, and Warm Handoff for any web frontend using `ego-browser` (ego-lite) — bridging the gap between static diff reviews and heavy E2E suites.

---

## Prerequisites

Check dependencies for the active mode before starting. **Stop and inform the user if a required dependency is missing**; degrade gracefully and notify the user if an optional dependency is missing.

| Dependency | Requirement | Scope | Purpose & Quick Check | Missing Behavior |
| --- | --- | --- | --- | --- |
| **`ego-browser` (ego-lite)** | **Required** | All modes | Browser automation, Chrome DevTools Protocol telemetry, screenshots, embedded `nodejs` runtime, and Warm Handoff. Check: `command -v ego-browser` (run `ego-browser skill` if unsure of APIs) | **Block**: ask the user to install and launch ego-lite |
| **`git`** | **Conditional** | Mode A (diff), Mode B / C | Inspect local diffs and manage isolated `git worktree` checkouts. Check: `git --version` | Skip when verifying a live URL directly; otherwise **Block** |
| **`gh` (GitHub CLI)** | **Mode-required** | Mode B (GitHub PR) | Fetch PR metadata, diffs, and run Pre-flight safety checks. Check: `gh auth status` | **Block Mode B**: ask the user to install/login to `gh`, or fall back to Mode A with a local branch/URL |
| **Node.js & package manager** (`pnpm` / `npm` / `yarn` / `bun`) | **Conditional** | Auto-starting dev servers / `worktree` | Install dependencies and start frontend dev/proxy servers (matched by lockfile) | Not needed if a live URL is already running; otherwise **Block** |
| **`ffmpeg` / `ffprobe`** | **Optional** | Video recording (3.4), Mode C stitching | [compose-video.sh](./scripts/compose-video.sh) for MP4/GIF, [stitch-compare.sh](./scripts/stitch-compare.sh) for side-by-side images. Check: `command -v ffmpeg ffprobe` | **Graceful fallback**: deliver keyframe screenshots instead of video, and inspect `base`/`head` images separately |

---

## Core Principles (Non-Negotiable)

1. **Verify in the real running app — never fabricate standalone component test pages**: Always run the full application and test changes inside real app routes, layouts, providers, and user flows. When a PR only modifies internal components, trace imports back to the real page(s) that render them. **Never** create throwaway demo routes, ad-hoc HTML harnesses, or mocked single-component pages to bypass starting the app or connecting a backend — unless the user explicitly asks for isolated component/Storybook preview.
2. **Strictly follow the `ego-browser` API contract**: `ego-browser` **is not Playwright**. Never assume `locator()`, `getByRole()`, `context()`, `expect()`, or `route()` exist; never import Playwright or launch another browser. Use only the `TaskSpace` / `Page` / `mouse` / `keyboard` / `evaluate()` / `cdp()` / `events()` APIs defined by `ego-browser skill`. When unsure, run `ego-browser skill` or `ego-browser nodejs -e 'help("<api>")'`.
3. **Never guess credentials or bypass security**: Reuse the user's already signed-in browser session and workspace data. When hitting a login page, 2FA, CAPTCHA, or manual precondition, immediately call `await task.handOff()`, ask the user to act, and resume via `takeOverTaskSpace(NAME)` after confirmation. Never attempt to bypass authentication, anti-bot checks, or CAPTCHAs.
4. **Never disturb the main workspace or close user tabs**: Use isolated `git worktree` checkouts (`/tmp/vqa-worktrees/...`) for external PRs and Before/After comparisons — never run `git stash` or force-checkout in the user's working tree. In `ego-browser`, never close tabs marked `(user)`.
5. **Inspect rendered screenshots, not just DOM**: You must visually review every keyframe screenshot with an image-reading tool (e.g., `read_file`). Never declare visual QA passed solely from DOM text presence.
6. **Absolute paths & no inherited env vars**: `ego-browser nodejs` does not run in the shell's working directory and does not inherit environment variables. Hardcode literal absolute paths for all files, and load Node built-ins via dynamic imports (`await import("node:fs/promises")`). If a sandbox rejects heredocs, use `ego-browser nodejs -e '...'` or write `/tmp/vqa-runs/<run-id>/script.mjs` and pipe via `<`.

---

## Phase 0: Mode Routing, Change Triage & Safety Gate

Determine the QA mode from the user's request and execute only the relevant path:

| Mode | Trigger | Input | Core Pipeline |
| --- | --- | --- | --- |
| **Mode A: Local / URL Self-Check (Default Fast Path)** | Pre-PR check, Design QA walkthrough, bug reproduction, direct URL check | Local `git diff` or user-supplied URL / checklist | Reuse running server (or start on demand) → QA → Deliver evidence & Warm Handoff |
| **Mode B: GitHub PR Verification** | Reviewing own or community UI/interaction PRs | GitHub PR URL or number | `gh pr view/diff` → **Pre-flight Safety Gate** → Isolated `git worktree` → QA → Deliver evidence & Warm Handoff |
| **Mode C: Before / After Comparison** | Style fixes, component upgrades, regression checks | `base` + `head` (PR, two commits, or two URLs) | Dual `worktree` & dual ports (or two URLs) → Dual tabs in one `TaskSpace` replaying the same script → Side-by-side comparison |

### 0.1 Change Triage (Avoid Pointless Browser Launches)

Gather change context (Mode A: `git status` + `git diff`; Mode B: `gh pr view <pr> --json title,body,baseRefName,headRefName,author,isCrossRepository,files` + `gh pr diff <pr>`):

- **Auto-verifiable in browser**: Page routes, UI components, styles/tokens, layouts, form/modal/drawer interactions, client state flows, i18n copy, canvas/rich-text interactions.
- **Triage & skip (explicitly noted in the report)**: Backend-only API / DB migrations, CI/infra scripts, unit-test/docs-only changes, flows strictly gated by 3rd-party OAuth callbacks, real payments, or external webhooks.
- If the entire change falls outside visual QA scope, explain the triage verdict and stop without launching the browser.

### 0.2 Pre-flight Safety Gate (Mandatory for Mode B / External PRs)

Before installing dependencies or starting dev servers for any **external / untrusted PR**, scan `gh pr diff --name-only`. If any high-risk path below is modified, **pause automatic startup**, list the matched files and risks to the user, and wait for explicit approval:
- Dependencies & lockfiles: `package.json`, `pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`, `bun.lock*`, `*.npmrc`
- Build & server configs: `vite.config.*`, `next.config.*`, `webpack.config.*`, `postcss.config.*`, `dev-proxy*`, `tsconfig.*`
- Scripts & env/CI files: `scripts/**`, `bin/**`, `.env*`, `.husky/**`, `.github/workflows/**`, `Makefile`, `Dockerfile*`

---

## Phase 1: Run Artifacts & Environment Setup

Create an isolated run directory per session (always pass literal absolute paths in scripts):

```text
/tmp/vqa-runs/<YYYYMMDD-HHMMSS>-<slug>/
├── checklist.md          # Structured verification plan
├── telemetry.jsonl       # Step-aligned Console / Network / Exception logs
├── frames/               # Keyframe screenshots (step-01-xxx.png ...)
├── fuzz/                 # Fuzzing Lite screenshots (dark / light / locale / narrow)
├── compare/              # Mode C base/head & side-by-side comparison images
└── walkthrough.mp4       # On-demand video recording (or walkthrough.gif)
```

- **Live URL already running (Mode A fast path)**: Open it directly in `ego-browser` and verify reachability — no need to start a server.
- **Full-app startup & backend resolution (Mode A / B / C)**: Read [references/env-and-worktree.md](./references/env-and-worktree.md). First check whether the project can boot a full working app locally (frontend + backend). For **frontend-only changes** where no local backend or existing dev/staging proxy config is available, **stop and ask the user for a test/staging backend URL** so the full frontend app can proxy to it — never fabricate a throwaway single-component page to bypass backend setup. Record PID, port, and worktree path for cleanup.

---

## Phase 2: Structured Verification Checklist

From the diff, PR description, and linked issues/specs (e.g., `openspec/`, PRDs, component docs), derive affected routes, entry points, and states into a concise 3–10 step plan saved to `/tmp/vqa-runs/<run-id>/checklist.md`. If a PR only edits leaf/shared components, trace imports upward to find the real application route(s) and user interactions that mount them. Each step specifies:

1. **Step ID & name** (e.g., `step-01-open-settings-modal`)
2. **Entry route / preconditions** (do not corrupt real user data; prefix any newly created test records with `[VQA]` and note them for cleanup)
3. **Interactive action** (click, fill, hover, drag, shortcut, form submit, etc.)
4. **Visual & functional expectations** (alignment, state feedback, empty/error/loading states, copy integrity, zero Console/Network errors)

> If target pages or test accounts are ambiguous, briefly confirm with the user first; otherwise proceed directly.

---

## Phase 3: `ego-browser` Walkthrough (Black-Box Visual + White-Box Telemetry)

### 3.1 TaskSpace & Session Reuse

- **New QA space (default)**: `const task = await createTaskSpace("vqa-<slug>");` (strict **One goal, one space**).
- **Existing user-owned space (when requested by the user)**: Run `listTaskSpaces()` to confirm name/id, call `const task = await claimTaskSpace(nameOrId); const page = task.userPage();`, and return control via `await task.finish({ keep: [] })` (automatically preserves `(user)` tabs).
- After initial navigation, inspect `page.snapshot()`:
  - **Signed in on target page**: Begin executing the checklist.
  - **Login screen / 2FA / CAPTCHA / manual data selection**: Call `await task.handOff();`, end the round, ask the user to complete the step, and resume in a new round with `const task = await takeOverTaskSpace("vqa-<slug>"); const page = task.userPage() || task.page("p1");`.

### 3.2 White-Box Runtime Telemetry (Mandatory)

In every interactive `ego-browser nodejs` round, enable dual-layer monitoring via [scripts/telemetry.mjs](./scripts/telemetry.mjs) (Chrome DevTools Protocol events + in-page fallback hook) before acting, and flush events to `telemetry.jsonl` after each step. See [references/telemetry.md](./references/telemetry.md) for usage and constraints.

### 3.3 Interaction Execution & Keyframe Screenshots (Default Evidence)

Explore first, then batch deterministic actions to minimize round-trips:

1. **Prefer `snapshot()` for targeting**: Use `@ref` or stable selectors (`loc=role:...`, `text=...`, `css=...` / `loc=css:...`). Fall back to screenshot coordinates + `page.mouse` / `page.keyboard` only for canvas, rich text, or opaque visual surfaces.
2. **Wait explicitly, not blindly**: Use `waitForSelector`, `waitForURL`, `waitForFunction(fn, undefined, { timeout })` (note: `options` is the **3rd** argument — pass `undefined` as the 2nd argument when omitting callback args), or `waitForLoadState("networkidle")`. Avoid arbitrary `waitForTimeout()` calls.
3. **Capture keyframes & flush telemetry per step**: Save `/tmp/vqa-runs/<run-id>/frames/step-01-<slug>.png` (add `{ fullPage: true }` when full-scroll review is needed), then call `flushTelemetry()` immediately after the UI settles.
4. **Visual self-review (mandatory)**: Open every keyframe screenshot with an image-reading tool and evaluate against Phase 6.1 severity criteria.

### 3.4 On-Demand Video Recording (Only When Requested)

Only when the user explicitly requests a **screen recording / video / GIF / async Design QA walkthrough**, read [references/recording.md](./references/recording.md) (uses [scripts/recorder.mjs](./scripts/recorder.mjs) for Chrome DevTools Protocol `Page.startScreencast` with unified telemetry event routing or `page.screenshot()` burst fallback, stitched into MP4/GIF via [scripts/compose-video.sh](./scripts/compose-video.sh)).

---

## Phase 4: Fuzzing Lite Smoke Checks (On-Demand)

After the happy path passes, if changes affect UI styles, components, layout, or copy, read [references/fuzzing-lite.md](./references/fuzzing-lite.md) and use [scripts/fuzz-audit.mjs](./scripts/fuzz-audit.mjs) to run 3 quick regression sweeps: Dark/Light theme contrast, i18n overflow & missing-key DOM audit, and narrow viewport (`1024px` / `390px`) layout check.

> **Hard rule**: **Always restore** the user's original theme, locale, and viewport (`Emulation.clearDeviceMetricsOverride`, etc.) before Warm Handoff.

---

## Phase 5: Before / After Comparison (Mode C Only)

When comparing before vs. after states, read [references/before-after-compare.md](./references/before-after-compare.md) to replay identical steps across dual tabs in one `TaskSpace`, stitch side-by-side images with [scripts/stitch-compare.sh](./scripts/stitch-compare.sh), and visually inspect every comparison frame.

---

## Phase 6: Defect Triage, Warm Handoff & Report

### 6.1 Visual & Runtime Severity Rubric

| Severity | Criteria | Verdict Impact |
| --- | --- | --- |
| **P0 Blocker** | Blank screen/crash, uncaught JS exception (`exception` / `pageerror`), primary-flow 5xx or blocking 4xx, core interaction broken, critical content completely obscured | **FAIL** |
| **P1 Major** | Noticeable misalignment/overlap/truncation, unreadable Dark Mode text, severe narrow-viewport breakage, exposed raw i18n keys, non-blocking `console.error` / 4xx impacting UX | **FAIL** or **WARN** (by relevance) |
| **P2 Minor** | Minor spacing/alignment polish, secondary `console.warn`, minor awkward text wrapping, pre-existing `base` errors not introduced by this change | **PASS WITH WARNINGS** |

### 6.2 Warm Handoff

Keep the key result tab open in `ego-browser` by default so the user can take over immediately with zero context switching:

```js
const task = await useTaskSpace("vqa-<slug>");
// Mode A/B: keep ["p1"]; Mode C: keep ["p1", "p2"]; pass [] if auto-cleanup was requested
await task.finish({ keep: ["p1"] });
```

- **Keep temporary dev servers alive**: If a `git worktree` dev server was started and a Warm Handoff tab is kept open, **do not kill the server immediately**. List the running URL, PID, worktree path, and one-line cleanup command at the end of the report, and let the user know they can reply "clean up environment" for automatic teardown.
- If the user explicitly requested automatic cleanup after QA, pass `keep: []` and terminate temporary processes and worktrees immediately.

### 6.3 Delivery Report

Read [references/report-template.md](./references/report-template.md) before writing the final summary so the report follows a consistent, traceable format with clickable `file://` links.
