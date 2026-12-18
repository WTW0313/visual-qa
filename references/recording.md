# On-Demand Video Recording & Composition Guide (Phase 3.4)

Run only when the user explicitly asks for a **screen recording, video, GIF, or async Design QA walkthrough**.

> **Why `page.screenshot()` + `ffmpeg`**: Native `ego-browser` v2.3.1 does not expose a built-in `screencast` API, and `page.cdp()` rejects `sessionId` parameters (blocking `Page.screencastFrameAck`). Capturing frames with native `page.screenshot()` and composing them with `ffmpeg` is reliable and requires zero custom runtime builds.

## Prerequisite Check

Verify `ffmpeg` is installed (`command -v ffmpeg`). If missing, fall back to keyframe screenshots and inform the user.

---

## 1. Capture Frame Sequence (Choose One)

### Option A: Parallel Burst Capture (Recommended — Preserves Real Timing)

Start a background screenshot loop before running interactions so your interaction code stays clean, then generate `frames.txt` from actual inter-frame timestamps (~5–8 fps, capturing navigation and drawer/modal transitions):

```js
const fs = await import("node:fs/promises");
const RUN_DIR = "/tmp/vqa-runs/<run-id>";
const FRAMES_DIR = `${RUN_DIR}/frames`;
const FRAMES_TXT = `${RUN_DIR}/frames.txt`;
await fs.mkdir(FRAMES_DIR, { recursive: true });

let recording = true;
const captured = [];
let idx = 0;

const recordLoop = (async () => {
  while (recording) {
    const file = `${FRAMES_DIR}/frame-${String(++idx).padStart(4, "0")}.png`;
    const ts = Date.now();
    try {
      await page.screenshot({ path: file });
      captured.push({ file, ts });
    } catch {
      // Skip transient capture errors during mid-navigation transitions
    }
    await new Promise((r) => setTimeout(r, 80));
  }
})();

try {
  // Run native ego-browser interaction steps here...
} finally {
  recording = false;
  await recordLoop;
}

// Build ffmpeg concat list from real inter-frame intervals
const lines = [];
for (let i = 0; i < captured.length; i++) {
  const cur = captured[i];
  const next = captured[i + 1];
  const dur = next ? Math.max(0.08, Math.min(0.8, (next.ts - cur.ts) / 1000)) : 1.0;
  lines.push(`file '${cur.file}'`, `duration ${dur.toFixed(3)}`);
}
if (captured.length > 0) {
  lines.push(`file '${captured[captured.length - 1].file}'`);
}
await fs.writeFile(FRAMES_TXT, lines.join("\n") + "\n");
```

### Option B: Keyframe Timeline (Minimal Footprint)

Capture `page.screenshot()` at key milestones and write `/tmp/vqa-runs/<run-id>/frames.txt` manually (repeat the final `file` line to satisfy the `ffmpeg` concat demuxer):

```text
file '/tmp/vqa-runs/<run-id>/frames/step-01-open.png'
duration 1.5
file '/tmp/vqa-runs/<run-id>/frames/step-02-submit.png'
duration 2.0
file '/tmp/vqa-runs/<run-id>/frames/step-02-submit.png'
```

---

## 2. Compose MP4 / GIF

Run the bundled [compose-video.sh](../scripts/compose-video.sh) helper:

```bash
# MP4 only (H.264 / yuv420p / faststart)
./scripts/compose-video.sh /tmp/vqa-runs/<run-id>/frames.txt /tmp/vqa-runs/<run-id>/walkthrough.mp4

# MP4 + lightweight GIF for GitHub PR comments (10fps, max width 1080px)
./scripts/compose-video.sh /tmp/vqa-runs/<run-id>/frames.txt /tmp/vqa-runs/<run-id>/walkthrough.mp4 \
  --gif /tmp/vqa-runs/<run-id>/walkthrough.gif
```

<details>
<summary>Equivalent raw ffmpeg commands</summary>

```bash
ffmpeg -y -f concat -safe 0 -i /tmp/vqa-runs/<run-id>/frames.txt \
  -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p" \
  -c:v libx264 -r 30 -movflags +faststart \
  /tmp/vqa-runs/<run-id>/walkthrough.mp4

ffmpeg -y -i /tmp/vqa-runs/<run-id>/walkthrough.mp4 \
  -vf "fps=10,scale=1080:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" \
  /tmp/vqa-runs/<run-id>/walkthrough.gif
```

</details>
