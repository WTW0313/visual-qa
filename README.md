# visual-qa

An agent skill for interactive visual and functional QA on any web frontend using [`ego-browser`](https://lite.ego.app/) (Ego lite).

It bridges the gap between static diff reviews and heavy E2E test suites by combining **visual screenshot review**, **runtime Console/Network telemetry**, **targeted theme/i18n/responsive checks**, and **Warm Handoff** directly inside your signed-in browser.

## Highlights

- **Three Common Workflows**
  - **Local Change or Live URL**: Fast verification against a running dev server or any live URL.
  - **GitHub PR Review**: Fetches PR diffs via `gh`, checks high-risk config/dependency files before running code locally, and boots the PR in an isolated `git worktree` without touching your working tree.
  - **Before / After Comparison**: Replays identical steps across dual tabs (`base` vs. `head`) and stitches side-by-side comparison PNGs.
- **Inspect Rendered Screenshots, Not Just DOM**: Every keyframe screenshot is visually reviewed alongside step-aligned `Console` / `Exception` / `4xx–5xx Network` telemetry (`telemetry.jsonl`).
- **Fuzzing Lite**: Picks theme, translation, and viewport checks based on the request and likely regressions, then restores the original settings.
- **On-Demand HD Video & GIF**: Optional Chrome DevTools Protocol `Page.startScreencast` capture (up to 2.5K with human-paced cursor/scroll helpers, plus `page.screenshot()` fallbacks) compiled into high-detail H.264 MP4 (`-crf 16`) and GIF via `ffmpeg`.
- **Warm Handoff**: Reuses existing authenticated sessions, pauses for human takeover on login/2FA/CAPTCHA, and leaves the final verification tab open for zero-friction manual inspection.
- **Progressive Disclosure**: Slim core [`SKILL.md`](./skills/visual-qa/SKILL.md) with on-demand [`references/`](./skills/visual-qa/references) and deterministic [`scripts/`](./skills/visual-qa/scripts).

## Positioning & Non-Goals

**What it is**: An AI-assisted **interactive walkthrough & visual smoke QA** skill for real signed-in web apps — ideal for verifying primary user journeys, catching runtime Console/Network regressions, spotting obvious layout/clipping/Dark Mode/responsive defects via multimodal screenshot review, and exporting shareable HD walkthrough recordings with Warm Handoff.

**What it is not**:
- **Not a pixel-by-pixel diff engine**: Before/after comparisons inspect side-by-side screenshots visually rather than computing deterministic pixel-diff heatmaps or SSIM thresholds, so it does not guarantee catching subtle 1–2px shifts, hairline border/shadow regressions, or minor color-token drift (use Chromatic, Percy, or Playwright `toHaveScreenshot` for strict pixel-diff gating).
- **Not a Figma design-spec auditor**: It does not automatically compare rendered pages against Figma frames or assert exact spacing, typography, or color tokens.
- **Not a replacement for CI test suites**: It complements — rather than replaces — deterministic unit, integration, and Playwright E2E test suites.

## Prerequisites

| Dependency | Requirement | Used For |
| --- | --- | --- |
| **[Ego lite](https://lite.ego.app/) (`ego-browser` CLI)** | Required | Browser automation, Chrome DevTools Protocol Console/Network telemetry, screenshots, and Warm Handoff |
| **`git`** | Conditional | Local diff inspection and isolated `git worktree` checkouts (PR reviews & comparisons) |
| **[GitHub CLI (`gh`)](https://cli.github.com/)** | PR review only | Fetching PR metadata, diffs, and changed-file safety checks (`gh auth status`) |
| **Node.js & package manager** (`pnpm` / `npm` / `yarn` / `bun`) | Conditional | Auto-starting frontend dev/proxy servers when no live URL is running |
| **`ffmpeg` / `ffprobe`** | Optional | Composing MP4/GIF walkthroughs and stitching side-by-side comparison images (gracefully degrades to individual screenshots if absent) |

Quick check on macOS:

```bash
command -v ego-browser git gh ffmpeg ffprobe
```

## Installation

### Via Skills CLI

```bash
npx skills add WTW0313/visual-qa
```

Add `--global` for a user-wide installation. If a previous install contains only `SKILL.md`, rerun the command in the same scope to install the missing files and update the skill path in the lockfile.

### Manual Installation

From a checkout of this repository, copy the entire [`skills/visual-qa/`](./skills/visual-qa) directory into your agent's skills folder. For a workspace installation, run these commands from the target project's root.

```bash
mkdir -p .agents/skills
cp -R /path/to/visual-qa/skills/visual-qa .agents/skills/
```

For a global Antigravity or Gemini installation, use `~/.gemini/config/skills/` as the destination instead.

## Example Prompts

- **Local self-check**
  > Run `visual-qa` on `http://localhost:3000/settings` to verify my current uncommitted UI changes and check Dark Mode + 1024px viewport.
- **GitHub PR review**
  > Use `visual-qa` to visually verify PR #1234 in an isolated worktree and keep the final page open for Warm Handoff.
- **Before / After comparison**
  > Run a `visual-qa` before/after comparison between `main` and my current branch on the pricing modal and stitch side-by-side screenshots.
- **With walkthrough recording**
  > Run `visual-qa` on the workflow canvas using my existing Ego space and export a walkthrough GIF.

## Repository Structure

The skill lives in its own directory so older Skills CLI versions install its references and scripts together. Run the helper commands shown in the guides from this directory.

```text
skills/visual-qa/
├── SKILL.md                             # Core workflow, routing, safety gate & handoff rules
├── references/
│   ├── env-and-worktree.md              # Generic frontend/monorepo startup & git worktree isolation
│   ├── telemetry.md                     # Dual-layer Chrome DevTools Protocol + in-page Console/Network telemetry
│   ├── recording.md                     # Chrome DevTools Protocol startScreencast / screenshot capture & video composition
│   ├── fuzzing-lite.md                  # Dark/Light, i18n/overflow DOM audit & narrow viewport checks
│   ├── before-after-compare.md          # Dual-tab before/after replay & side-by-side review
│   └── report-template.md               # Optional template for detailed QA reports
└── scripts/
    ├── telemetry.mjs                    # Dual-layer Console/Network/Exception telemetry helper
    ├── recorder.mjs                     # Page.startScreencast (with unified telemetry hub) & screenshot burst helpers
    ├── human-pace.mjs                   # Smooth cursor glide, hover dwell & incremental wheel helpers for recordings
    ├── fuzz-audit.mjs                   # i18n/overflow DOM audit & auto-restoring theme/viewport helpers
    ├── compose-video.sh                 # Compose MP4 (H.264) and optional GIF from frames.txt
    └── stitch-compare.sh                # Stitch base/head screenshots side-by-side (auto height padding)
```

## Safety & Boundaries

- **Real-App Verification First**: Always verifies changes inside the real running application (booting the full stack when feasible, or asking the user for a test/staging backend URL for frontend-only PRs) rather than fabricating throwaway single-component test pages.
- **External PR Safety Check**: Automatically pauses before installing dependencies or booting dev servers on external PRs that modify lockfiles, build configs, CI workflows, or scripts.
- **Zero Workspace Pollution**: External PRs and comparisons run in `/tmp/vqa-worktrees/`; all run artifacts live under `/tmp/vqa-runs/`.
- **No Credential Guessing or Bypass**: Never attempts to bypass logins, 2FA, or CAPTCHAs; hands control to the user via `task.handOff()`.
- **Non-Destructive**: Never closes tabs marked `(user)` in `ego-browser`.

## License

[MIT](./LICENSE)
