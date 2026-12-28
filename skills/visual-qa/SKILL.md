---
name: visual-qa
description: >-
  Verify web UI and interactions in a running app with ego-browser. Use for local
  changes, live URLs, GitHub PRs, design walkthroughs, before/after comparisons,
  and checking screenshots, console/network errors, dark mode, translations, or
  responsive layouts, with optional video/GIF recording. Excludes test authoring
  and backend-only reviews.
---

# Visual QA

Start with the outcome the user expects. Use the request, relevant diff, or spec to find the affected flows. Trace shared components to the pages that render them. If nothing can be verified in a browser, explain why and stop.

Choose actions and states that could expose a regression. A longer label might need a check in the tightest layout. A change to a shared dialog may warrant testing several entry points. Expand coverage when you find evidence of a wider problem. Use a written checklist when it helps track coverage.

## Target and setup

Verify the real application in its normal routes and layouts. Use an isolated component preview only if the user explicitly requests or approves it, and note what wasn't covered.

- **Local change or URL** — Reuse an app already running the target build. For startup or a missing backend, see [environment setup](./references/env-and-worktree.md).
- **GitHub PR** — Inspect the PR and diff with `gh`. For external or untrusted PRs, [check changed files](./references/env-and-worktree.md#external-pr-safety-check) before any local install or startup, including comparisons. Explain risky changes to dependencies, configuration, scripts, or CI and wait for explicit approval.
- **Before/after comparison** — [Compare the same flow](./references/before-after-compare.md) under matching conditions. Distinguish new regressions from existing issues.

Use isolated worktrees for local PR and comparison builds. Never stash or overwrite the user's work.

## Verification and evidence

Use `ego-browser` and its documented APIs (`ego-browser skill`) — it is not Playwright, so check its docs before writing scripts. Save screenshots, logs, and other run files under `/tmp/vqa-runs/<run-id>/`. Use absolute paths in `ego-browser nodejs`, which has its own working directory and environment.

- Reuse the signed-in session (or an existing Ego space via `claimTaskSpace` when asked). For login, 2FA, CAPTCHA, or anything that needs manual input, call `task.handOff()` and resume with `takeOverTaskSpace` after confirmation. Never guess credentials or bypass access controls.
- Protect user data. Avoid real payments, sending emails, or other external actions. Prefix any test records with `[VQA]` and track them for cleanup.
- Enable [runtime telemetry](./references/telemetry.md) before interacting. Correlate console errors, exceptions, and failed requests with the actions that triggered them.
- Exercise the flow, capture key states, and **visually inspect each screenshot** against the expected result. Don't mark visual QA as passed based on DOM checks alone.
- Choose [theme, locale, or viewport checks](./references/fuzzing-lite.md) when requested or relevant. Restore changed settings even if verification fails. [Record video or GIF](./references/recording.md) only on request.

## Handoff and report

For Warm Handoff, use `task.finish({ keep })` with the result tab IDs and keep their servers running (use `keep: []` to return control of an existing user space without closing user tabs). If cleanup is requested, use `keep: []` and tear down only the processes and worktrees created for this run. Never close user-owned tabs.

Lead with the verdict and evidence. State what was verified, what remains unverified, and how to reproduce any issues. Judge severity by user impact. Link the relevant artifacts and include the URL, PID, worktree, and cleanup command for any temporary server left running. Use the [report template](./references/report-template.md) when a detailed breakdown helps.
