# Delivery Report Template (Phase 6.3)

Deliver a concise, traceable verification summary with clickable `file://` Markdown links to all local screenshots, videos, and telemetry logs.

```markdown
## Visual & Interactive QA Report — <PR / Branch / Target>

- **Verdict**: `PASS` / `PASS WITH WARNINGS` / `FAIL`
- **Mode**: Mode A (Local / URL Self-Check) / Mode B (Isolated PR Review) / Mode C (Before/After Comparison)
- **Target URL**: <URL> (for Mode C, list both Base URL and Head URL)
- **Warm Handoff**: Kept `ego-browser` tab `p1` (or `p1` / `p2` for Mode C) open on `<final page/state>` for immediate takeover

### 1. Triage & Pre-flight Safety Gate
- **Verified scope**: <affected pages / components>
- **Skipped (triaged out)**: <backend-only / non-automatable items and rationale, or None>
- **Pre-flight safety check**: Passed / Approved by user / N/A

### 2. Step Timeline & Runtime Telemetry
| Step | Action | Visual Verdict | Console / Network Issues | Evidence |
| --- | --- | --- | --- | --- |
| 01 | Open target page | PASS | None | [step-01.png](file:///tmp/vqa-runs/.../frames/step-01.png) |
| 02 | Submit form & open modal | FAIL (P1) | `http.422 POST /api/...` | [step-02.png](file:///tmp/vqa-runs/.../frames/step-02.png) |

- **Video recording** (if generated): [walkthrough.mp4](file:///tmp/vqa-runs/.../walkthrough.mp4)
- **Full runtime log**: [telemetry.jsonl](file:///tmp/vqa-runs/.../telemetry.jsonl)

### 3. Fuzzing Lite Checks (if executed)
- **Dark / Light Mode**: PASS / Issues found (with screenshot links)
- **i18n (e.g., zh / en)**: PASS / Clipped items / Suspect raw keys
- **Narrow Viewport (`1024px` / `390px`)**: PASS / Horizontal overflow or layout issues

### 4. Issues & Recommendations
- **[P1]** <symptom, reproduction steps, screenshot link, and correlated runtime error>

### 5. Environment Status & Cleanup (if temporary servers were started)
- Running process: PID `<pid>` (port `<port>`), Worktree: `/tmp/vqa-worktrees/<slug>`
- Reply "clean up environment" after reviewing, or run manually:
  `kill <pid> && git worktree remove /tmp/vqa-worktrees/<slug>`
```
