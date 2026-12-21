# White-Box Runtime Telemetry Guide (Phase 3.2)

In every interactive `ego-browser nodejs` round, enable dual-layer telemetry before acting (Chrome DevTools Protocol events + in-page fallback hooks), and flush events into `/tmp/vqa-runs/<run-id>/telemetry.jsonl` after each key step.

Implementation lives in [scripts/telemetry.mjs](../scripts/telemetry.mjs).

## Key Constraints

- **Required Chrome DevTools Protocol enable order**: `enableTelemetry(page)` calls `egoAutomated.disable` **before** `Runtime.enable`, otherwise `Runtime.consoleAPICalled` events are suppressed.
- **Shared `page.events()` buffer when recording**: Because `page.events()` reads and clears the Page's Chrome DevTools Protocol event buffer, do not call `flushTelemetry()` concurrently with `startScreencastRecorder()`. When recording is active, pass `telemetryPath` to `startScreencastRecorder()` in [recording.md](./recording.md) so one unified event loop handles both frames and telemetry.
- **Literal absolute paths**: `ego-browser nodejs` does not run in the shell's working directory or inherit environment variables; import the helper using the absolute path to this skill directory and pass literal absolute paths for `RUN_DIR` / `TELEMETRY_PATH`.

---

## Usage

```js
const { enableTelemetry, flushTelemetry } = await import("<skill-dir>/scripts/telemetry.mjs");

const RUN_DIR = "/tmp/vqa-runs/<run-id>";
const TELEMETRY_PATH = `${RUN_DIR}/telemetry.jsonl`;

await enableTelemetry(page);

const startedAt = Date.now();
// Run interaction steps here...
const records = await flushTelemetry(page, {
  stepId: "step-01-open-settings-modal",
  startedAt,
  telemetryPath: TELEMETRY_PATH,
});
```

### Exported Helpers ([scripts/telemetry.mjs](../scripts/telemetry.mjs))

- `enableTelemetry(page)` — Enables `Runtime` / `Network` / `Log` domains in the required order, injects in-page `error` & `unhandledrejection` hooks, and drains stale events.
- `flushTelemetry(page, { stepId, startedAt, telemetryPath })` — Drains Chrome DevTools Protocol events and in-page fallback logs, appends them to `telemetryPath` (when provided), and returns the captured records.
- `extractTelemetryRecord(evt, { stepId, startedAt, pageUrl })` / `drainInPageTelemetry(page, { stepId, startedAt })` / `appendTelemetryRecords(telemetryPath, records)` — Lower-level primitives reused by [scripts/recorder.mjs](../scripts/recorder.mjs).

---

## `telemetry.jsonl` Record Schema

Each line is a JSON object aligned with the corresponding screenshot step:

| Field | Description |
| --- | --- |
| `stepId` | Verification step identifier (e.g., `step-01-open-settings-modal`) |
| `elapsedMs` | Milliseconds elapsed since the step started |
| `url` | Page URL at the time of capture |
| `kind` | `console.error` / `console.warning` / `exception` / `pageerror` / `unhandledrejection` / `browser.log.error` / `http.<status>` / `network.failed` |
| `detail` | Error stack, console message, or failed request summary |
