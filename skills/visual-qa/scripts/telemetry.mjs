import fs from "node:fs/promises";
import path from "node:path";

/**
 * Enable dual-layer runtime telemetry on an ego-browser Page:
 * 1) Chrome DevTools Protocol domains (egoAutomated.disable MUST precede Runtime.enable).
 * 2) Lightweight in-page fallback hooks for uncaught errors and unhandled rejections.
 */
export async function enableTelemetry(page) {
  await page.cdp("egoAutomated.disable");
  await page.cdp("Runtime.enable");
  await page.cdp("Network.enable");
  await page.cdp("Log.enable");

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

/**
 * Parse a single Chrome DevTools Protocol event into a normalized telemetry record,
 * or return null if the event is not a tracked error/warning.
 */
export function extractTelemetryRecord(evt, { stepId = "step-00", startedAt = Date.now(), pageUrl = "" } = {}) {
  const method = evt?.method || evt?.name || evt?.type || "";
  const params = evt?.params || evt?.data || {};
  const elapsedMs = Math.max(0, Date.now() - startedAt);

  if (method === "Runtime.consoleAPICalled") {
    const level = params.type;
    if (level === "error" || level === "warning") {
      const text = (params.args || [])
        .map((a) => a.value ?? a.description ?? a.type)
        .join(" ");
      return { stepId, elapsedMs, url: pageUrl, kind: `console.${level}`, detail: text };
    }
  } else if (method === "Runtime.exceptionThrown") {
    const d = params.exceptionDetails || {};
    const detail = d.exception?.description || d.text || "Uncaught exception";
    return { stepId, elapsedMs, url: pageUrl, kind: "exception", detail };
  } else if (method === "Log.entryAdded" && params.entry?.level === "error") {
    return { stepId, elapsedMs, url: pageUrl, kind: "browser.log.error", detail: params.entry.text };
  } else if (method === "Network.responseReceived") {
    const res = params.response || {};
    if (res.status >= 400) {
      return {
        stepId,
        elapsedMs,
        url: pageUrl,
        kind: `http.${res.status}`,
        detail: `${res.status} ${res.statusText || ""} ${res.url || ""}`.trim(),
      };
    }
  } else if (method === "Network.loadingFailed" && !params.canceled) {
    return {
      stepId,
      elapsedMs,
      url: pageUrl,
      kind: "network.failed",
      detail: `${params.errorText || "Load failed"} (${params.type || "unknown"})`,
    };
  }
  return null;
}

/**
 * Drain the in-page fallback collector (window.__vqaLogs) into normalized telemetry records.
 */
export async function drainInPageTelemetry(page, { stepId = "step-00", startedAt = Date.now() } = {}) {
  const inPage = await page
    .evaluate(() => {
      const out = window.__vqaLogs || [];
      window.__vqaLogs = [];
      return out;
    })
    .catch(() => []);

  return inPage.map((item) => ({
    stepId,
    elapsedMs: Math.max(0, item.ts - startedAt),
    url: item.url || "",
    kind: item.kind,
    detail: item.detail,
  }));
}

/**
 * Append telemetry records to a JSONL file, creating parent directories if needed.
 */
export async function appendTelemetryRecords(telemetryPath, records) {
  if (!telemetryPath || !records || records.length === 0) return;
  await fs.mkdir(path.dirname(telemetryPath), { recursive: true });
  await fs.appendFile(telemetryPath, records.map((r) => JSON.stringify(r)).join("\n") + "\n");
}

/**
 * Drain buffered Chrome DevTools Protocol events and in-page fallback logs,
 * optionally appending them to telemetryPath (JSONL).
 *
 * Note: Do not call flushTelemetry() concurrently with startScreencastRecorder(),
 * which already drains page.events() and writes telemetry through the unified event hub.
 */
export async function flushTelemetry(page, { stepId = "step-00", startedAt = Date.now(), telemetryPath } = {}) {
  const pageUrl = await page.url().catch(() => "");
  const cdpEvents = (await page.events()) || [];
  const records = [];

  for (const evt of cdpEvents) {
    const rec = extractTelemetryRecord(evt, { stepId, startedAt, pageUrl });
    if (rec) records.push(rec);
  }

  const inPageRecords = await drainInPageTelemetry(page, { stepId, startedAt });
  records.push(...inPageRecords);

  if (telemetryPath && records.length > 0) {
    await appendTelemetryRecords(telemetryPath, records);
  }
  return records;
}
