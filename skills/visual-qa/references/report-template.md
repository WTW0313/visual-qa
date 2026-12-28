# Detailed QA Report

Adapt the example to the scope. Omit unused sections and link only evidence that exists. If a check was blocked, describe the gap instead of marking it passed.

For findings, use P0 for a crash or blocked core flow, P1 for a broken layout or major usability issue, and P2 for minor polish. Explain the impact of runtime errors and distinguish pre-existing issues from new regressions.

```markdown
## Visual QA Report — <PR / Branch / Target>

- **Verdict**: `PASS` / `PASS WITH WARNINGS` / `FAIL` / `BLOCKED`
- **Scope**: Local change / Live URL / GitHub PR / Before-after comparison
- **Target URL**: <URL> (for before/after comparisons, list both Base URL and Head URL)
- **Warm Handoff**: Kept `ego-browser` tab `p1` (or both comparison tabs) open on `<final page/state>` for immediate takeover

### 1. Scope & Safety Check
- **Verified**: <affected pages / flows>
- **Skipped / out of scope**: <backend-only / non-verifiable items and why, or None>
- **External PR safety check**: Passed / Approved by user / N/A

### 2. Step Timeline & Runtime Telemetry
| Step | Action | Visual Verdict | Console / Network Issues | Evidence |
| --- | --- | --- | --- | --- |
| 01 | Open target page | PASS | None | [step-01.png](file:///tmp/vqa-runs/.../frames/step-01.png) |
| 02 | Submit form & open modal | FAIL (P1) | `http.422 POST /api/...` | [step-02.png](file:///tmp/vqa-runs/.../frames/step-02.png) |

- **Video recording** (if generated): [walkthrough.mp4](file:///tmp/vqa-runs/.../walkthrough.mp4)
- **Full runtime log**: [telemetry.jsonl](file:///tmp/vqa-runs/.../telemetry.jsonl)

### 3. Theme, Translation & Responsive Checks (if run)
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
