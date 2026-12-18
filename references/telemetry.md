# White-Box Runtime Telemetry Guide (Phase 3.2)

In every interactive `ego-browser nodejs` round, **enable dual-layer telemetry before executing actions** (Chrome DevTools Protocol events + in-page fallback hooks), and drain events into `/tmp/vqa-runs/<run-id>/telemetry.jsonl` after each key step.

## Key Constraints

- **Required Chrome DevTools Protocol enable order**: Call `await page.cdp("egoAutomated.disable")` **before** `Runtime.enable`, otherwise `Runtime.consoleAPICalled` events are suppressed.
- **Literal absolute paths**: `ego-browser nodejs` does not run in the shell's working directory or inherit environment variables; write literal absolute paths for `RUN_DIR` and `TELEMETRY_PATH`.
- **Dynamic imports**: Load Node built-ins via `await import("node:fs/promises")`.

---

## Standard Implementation Template

```js
// Use inside an ego-browser nodejs script (all paths must be literal absolute paths)
const fs = await import("node:fs/promises");
const RUN_DIR = "/tmp/vqa-runs/<run-id>";
const TELEMETRY_PATH = `${RUN_DIR}/telemetry.jsonl`;

async function enableTelemetry(page) {
  // 1) Enable Chrome DevTools Protocol domains: egoAutomated.disable MUST precede Runtime.enable for console events
  await page.cdp("egoAutomated.disable");
  await page.cdp("Runtime.enable");
  await page.cdp("Network.enable");
  await page.cdp("Log.enable");

  // 2) Inject lightweight in-page fallback collector (captures uncaught errors across rounds)
  await page.evaluate(() => {
    if (window.__vqaHooked) return;
    window.__vqaHooked = true;
    window.__vqaLogs = [];
    const push = (kind, detail) => {
      window.__vqaLogs.push({ ts: Date.now(), kind, detail, url: location.href });
    };
    window.addEventListener("error", (e) => {
      push("pageerror", e.message || String(e.error || "Unknown error"));
    });
    window.addEventListener("unhandledrejection", (e) => {
      push("unhandledrejection", String(e.reason?.stack || e.reason || "Unhandled rejection"));
    });
  });

  // Drain stale buffered events before the first step
  await page.events();
}

async function flushTelemetry(page, stepId, startedAt) {
  const now = Date.now();
  const pageUrl = await page.url();
  const cdpEvents = (await page.events()) || [];
  const records = [];

  for (const evt of cdpEvents) {
    const method = evt.method || evt.name || evt.type || "";
    const params = evt.params || evt.data || {};

    if (method === "Runtime.consoleAPICalled") {
      const level = params.type;
      if (level === "error" || level === "warning") {
        const text = (params.args || [])
          .map((a) => a.value ?? a.description ?? a.type)
          .join(" ");
        records.push({ stepId, elapsedMs: now - startedAt, url: pageUrl, kind: `console.${level}`, detail: text });
      }
    } else if (method === "Runtime.exceptionThrown") {
      const d = params.exceptionDetails || {};
      const detail = d.exception?.description || d.text || "Uncaught exception";
      records.push({ stepId, elapsedMs: now - startedAt, url: pageUrl, kind: "exception", detail });
    } else if (method === "Log.entryAdded" && params.entry?.level === "error") {
      records.push({ stepId, elapsedMs: now - startedAt, url: pageUrl, kind: "browser.log.error", detail: params.entry.text });
    } else if (method === "Network.responseReceived") {
      const res = params.response || {};
      if (res.status >= 400) {
        records.push({
          stepId,
          elapsedMs: now - startedAt,
          url: pageUrl,
          kind: `http.${res.status}`,
          detail: `${res.status} ${res.statusText || ""} ${res.url || ""}`.trim(),
        });
      }
    } else if (method === "Network.loadingFailed" && !params.canceled) {
      records.push({
        stepId,
        elapsedMs: now - startedAt,
        url: pageUrl,
        kind: "network.failed",
        detail: `${params.errorText || "Load failed"} (${params.type || "unknown"})`,
      });
    }
  }

  // Drain in-page fallback collector
  const inPage = await page.evaluate(() => {
    const out = window.__vqaLogs || [];
    window.__vqaLogs = [];
    return out;
  });
  for (const item of inPage) {
    records.push({ stepId, elapsedMs: item.ts - startedAt, url: item.url, kind: item.kind, detail: item.detail });
  }

  if (records.length > 0) {
    await fs.mkdir(RUN_DIR, { recursive: true });
    await fs.appendFile(TELEMETRY_PATH, records.map((r) => JSON.stringify(r)).join("\n") + "\n");
  }
  return records;
}
```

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
