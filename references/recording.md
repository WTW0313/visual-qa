# On-Demand Video Recording & Composition Guide (Phase 3.4)

Run only when the user explicitly asks for a **screen recording, video, GIF, or async Design QA walkthrough**.

> **How recording works in `ego-browser`**: Prefer Chrome DevTools Protocol `Page.startScreencast` via [scripts/recorder.mjs](../scripts/recorder.mjs) (compositor-driven JPEG frames with `metadata.timestamp` timing — `ego-browser` allows the integer frame `sessionId` required by `Page.screencastFrameAck`), then compile the Variable Frame Rate (VFR) `frames.txt` into H.264 MP4 / GIF via [scripts/compose-video.sh](../scripts/compose-video.sh). Fall back to `page.screenshot()` burst capture only if `Page.startScreencast` is unavailable.

## Prerequisite Check

Verify `ffmpeg` is installed (`command -v ffmpeg`). If missing, fall back to keyframe screenshots and inform the user.

---

## 1. Capture Frame Sequence (Choose One)

### Option A: Chrome DevTools Protocol `Page.startScreencast` (Recommended — Smooth Real-Time Timing)

`startScreencastRecorder()` runs a unified `page.events()` hub that acknowledges each `Page.screencastFrame`, writes JPEG frames asynchronously, and routes Console/Network/Exception telemetry into `telemetry.jsonl` without dropping events:

```js
const { enableTelemetry } = await import("<skill-dir>/scripts/telemetry.mjs");
const { startScreencastRecorder } = await import("<skill-dir>/scripts/recorder.mjs");
const { humanClick, humanScroll, humanPause } = await import("<skill-dir>/scripts/human-pace.mjs");

const RUN_DIR = "/tmp/vqa-runs/<run-id>";
const TELEMETRY_PATH = `${RUN_DIR}/telemetry.jsonl`;

await enableTelemetry(page);
const recorder = await startScreencastRecorder(page, {
  runDir: RUN_DIR,
  telemetryPath: TELEMETRY_PATH,
  // Defaults: maxWidth 2560, maxHeight 1440, quality 92, everyNthFrame 1 (crisp UI text)
});

try {
  await humanPause(1000); // natural opening beat
  recorder.setStep("step-01-open-settings");
  // Smooth cursor glide + hover pause + reader-friendly dwell after click
  await humanClick(page, 'loc=role:button[name="Settings"]', {
    label: "Open settings drawer",
    afterMs: 1400,
  });
  await humanScroll(page, 1200, 400, 360, { label: "Scroll settings panel" });
  await humanPause(1000); // natural closing beat
} finally {
  // Stops screencast, drains remaining frames + in-page telemetry, and writes frames.txt
  const result = await recorder.stop();
  console.log(result);
}
```

**Notes & Boundaries**:
- **Do not call `flushTelemetry()` while recording**: `startScreencastRecorder()` already owns `page.events()` and writes matching telemetry records to `telemetryPath` (plus drains in-page fallback logs on `stop()`).
- **Single-tab viewport only**: Captures the active page viewport without audio, browser chrome, or native OS dialogs/dropdowns.
- **Static pauses are preserved**: Chromium stops emitting frames while idle; `recorder.stop()` computes exact frame durations from compositor `metadata.timestamp` so pauses render at real speed.

---

### Option B: `page.screenshot()` Burst Capture (Fallback)

Use if `Page.startScreencast` is blocked or unavailable (~5–15 fps; does not touch `page.events()`, so `flushTelemetry()` can be called normally):

```js
const { startScreenshotBurstRecorder } = await import("<skill-dir>/scripts/recorder.mjs");

const recorder = await startScreenshotBurstRecorder(page, {
  runDir: "/tmp/vqa-runs/<run-id>",
  intervalMs: 80,
});

try {
  // Run native ego-browser interaction steps here...
} finally {
  const result = await recorder.stop();
  console.log(result);
}
```

---

### Option C: Keyframe Timeline (Minimal Footprint)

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

Run the bundled [compose-video.sh](../scripts/compose-video.sh) helper (resamples VFR frames to 30 fps high-detail H.264 `-crf 16` `yuv420p` with `+faststart` and locks canvas dimensions to the first frame with `lanczos` + `setsar=1` so mid-recording viewport resizes do not break encoding):

```bash
# MP4 only (H.264 -crf 16 / yuv420p / faststart)
./scripts/compose-video.sh /tmp/vqa-runs/<run-id>/frames.txt /tmp/vqa-runs/<run-id>/walkthrough.mp4

# MP4 + crisp GIF for GitHub PR comments (15fps, max width 1440px, diff palette)
./scripts/compose-video.sh /tmp/vqa-runs/<run-id>/frames.txt /tmp/vqa-runs/<run-id>/walkthrough.mp4 \
  --gif /tmp/vqa-runs/<run-id>/walkthrough.gif
```

<details>
<summary>Equivalent raw ffmpeg commands</summary>

```bash
ffmpeg -y -f concat -safe 0 -i /tmp/vqa-runs/<run-id>/frames.txt \
  -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=lanczos,setsar=1,format=yuv420p" \
  -c:v libx264 -crf 16 -preset medium -r 30 -movflags +faststart \
  /tmp/vqa-runs/<run-id>/walkthrough.mp4

ffmpeg -y -i /tmp/vqa-runs/<run-id>/walkthrough.mp4 \
  -vf "fps=15,scale='min(1440,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=sierra2_4a" \
  /tmp/vqa-runs/<run-id>/walkthrough.gif
```

</details>
