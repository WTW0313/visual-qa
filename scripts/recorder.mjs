import fs from "node:fs/promises";
import path from "node:path";
import {
  appendTelemetryRecords,
  drainInPageTelemetry,
  extractTelemetryRecord,
} from "./telemetry.mjs";

async function writeConcatFramesList(
  framesTxt,
  frames,
  { stopWallSec, minDur = 0.004, maxDur = 5.0, defaultTailDur = 0.5 } = {}
) {
  const lines = [];
  let durationSec = 0;

  for (let i = 0; i < frames.length; i++) {
    const cur = frames[i];
    const next = frames[i + 1];
    let dur;
    if (next) {
      dur = Math.max(minDur, Math.min(maxDur, next.tsSec - cur.tsSec));
    } else if (typeof stopWallSec === "number") {
      const tail = stopWallSec - cur.tsSec;
      dur = tail > 0.05 && tail < 10 ? tail : defaultTailDur;
    } else {
      dur = defaultTailDur;
    }
    durationSec += dur;
    lines.push(`file '${cur.file}'`, `duration ${dur.toFixed(4)}`);
  }

  if (frames.length > 0) {
    // Repeat final frame to satisfy ffmpeg concat demuxer
    lines.push(`file '${frames[frames.length - 1].file}'`);
  }

  await fs.mkdir(path.dirname(framesTxt), { recursive: true });
  await fs.writeFile(framesTxt, lines.join("\n") + "\n");
  return Number(durationSec.toFixed(3));
}

/**
 * Start a Chrome DevTools Protocol Page.startScreencast recorder backed by a
 * unified page.events() hub so Console/Network telemetry is never dropped.
 *
 * Call enableTelemetry(page) before starting if you also want telemetry captured.
 */
export async function startScreencastRecorder(
  page,
  {
    runDir,
    framesDir = `${runDir}/frames`,
    framesTxt = `${runDir}/frames.txt`,
    telemetryPath,
    stepId = "step-00-init",
    format = "jpeg",
    quality = 92,
    maxWidth = 2560,
    maxHeight = 1440,
    everyNthFrame = 1,
    pollIntervalMs = 30,
  }
) {
  if (!runDir && (!framesDir || !framesTxt)) {
    throw new Error("startScreencastRecorder requires runDir (or explicit framesDir and framesTxt)");
  }

  await fs.mkdir(framesDir, { recursive: true });

  let currentStepId = stepId;
  let stepStartedAt = Date.now();
  let recording = true;
  let frameIdx = 0;
  let telemetryCount = 0;
  const captured = [];
  let pendingWrite = Promise.resolve();

  const drainEvents = async () => {
    const evts = (await page.events()) || [];
    if (evts.length === 0) return;

    let pageUrl = "";
    const telemetryBatch = [];

    for (const evt of evts) {
      const method = evt?.method || evt?.name || evt?.type || "";
      const params = evt?.params || evt?.data || {};

      if (method === "Page.screencastFrame") {
        // Acknowledge immediately so Chromium's in-flight frame budget never stalls
        await page.cdp("Page.screencastFrameAck", { sessionId: params.sessionId });
        const ext = format === "png" ? "png" : "jpg";
        const file = `${framesDir}/frame-${String(++frameIdx).padStart(4, "0")}.${ext}`;
        const tsSec =
          typeof params.metadata?.timestamp === "number" ? params.metadata.timestamp : Date.now() / 1000;
        captured.push({ file, tsSec });
        const buf = Buffer.from(params.data, "base64");
        pendingWrite = pendingWrite.then(() => fs.writeFile(file, buf));
        continue;
      }

      if (telemetryPath) {
        if (!pageUrl) pageUrl = await page.url().catch(() => "");
        const rec = extractTelemetryRecord(evt, {
          stepId: currentStepId,
          startedAt: stepStartedAt,
          pageUrl,
        });
        if (rec) telemetryBatch.push(rec);
      }
    }

    if (telemetryPath && telemetryBatch.length > 0) {
      telemetryCount += telemetryBatch.length;
      pendingWrite = pendingWrite.then(() => appendTelemetryRecords(telemetryPath, telemetryBatch));
    }
  };

  await page.cdp("Page.startScreencast", {
    format,
    ...(format === "jpeg" ? { quality } : {}),
    maxWidth,
    maxHeight,
    everyNthFrame,
  });

  const pollLoop = (async () => {
    while (recording) {
      await drainEvents().catch(() => {});
      await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
    await drainEvents().catch(() => {});
  })();

  return {
    /**
     * Update active checklist step metadata for subsequent telemetry records.
     */
    setStep(nextStepId) {
      currentStepId = nextStepId;
      stepStartedAt = Date.now();
    },

    /**
     * Stop screencast, flush pending frames and in-page telemetry, and write frames.txt.
     */
    async stop() {
      const stopWallSec = Date.now() / 1000;
      await page.cdp("Page.stopScreencast").catch(() => {});
      recording = false;
      await pollLoop;

      if (telemetryPath) {
        const inPageRecords = await drainInPageTelemetry(page, {
          stepId: currentStepId,
          startedAt: stepStartedAt,
        });
        if (inPageRecords.length > 0) {
          telemetryCount += inPageRecords.length;
          pendingWrite = pendingWrite.then(() => appendTelemetryRecords(telemetryPath, inPageRecords));
        }
      }

      await pendingWrite;
      const durationSec = await writeConcatFramesList(framesTxt, captured, {
        stopWallSec,
        minDur: 0.004,
        maxDur: 5.0,
        defaultTailDur: 0.5,
      });

      return {
        framesTxt,
        framesDir,
        frameCount: captured.length,
        durationSec,
        telemetryCount,
      };
    },
  };
}

/**
 * Fallback recorder using repeated page.screenshot() captures.
 * Does not touch page.events(), so flushTelemetry() can be called independently.
 */
export async function startScreenshotBurstRecorder(
  page,
  {
    runDir,
    framesDir = `${runDir}/frames`,
    framesTxt = `${runDir}/frames.txt`,
    intervalMs = 80,
  }
) {
  if (!runDir && (!framesDir || !framesTxt)) {
    throw new Error("startScreenshotBurstRecorder requires runDir (or explicit framesDir and framesTxt)");
  }

  await fs.mkdir(framesDir, { recursive: true });

  let recording = true;
  let frameIdx = 0;
  const captured = [];

  const recordLoop = (async () => {
    while (recording) {
      const file = `${framesDir}/frame-${String(++frameIdx).padStart(4, "0")}.png`;
      const tsSec = Date.now() / 1000;
      try {
        await page.screenshot({ path: file });
        captured.push({ file, tsSec });
      } catch {
        // Skip transient capture errors during mid-navigation transitions
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  })();

  return {
    async stop() {
      recording = false;
      await recordLoop;
      const durationSec = await writeConcatFramesList(framesTxt, captured, {
        minDur: 0.08,
        maxDur: 0.8,
        defaultTailDur: 1.0,
      });
      return {
        framesTxt,
        framesDir,
        frameCount: captured.length,
        durationSec,
      };
    },
  };
}
