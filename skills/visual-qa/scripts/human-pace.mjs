/**
 * Human-paced interaction helpers for ego-browser walkthrough recordings.
 * Produces natural cursor motion, hover pauses, incremental wheel scrolling,
 * and viewer-friendly dwell time between actions.
 */

export function humanPause(ms = 900) {
  return new Promise((r) => setTimeout(r, ms));
}

async function resolveTargetCenter(page, target) {
  if (typeof target === "object" && target !== null && typeof target.x === "number" && typeof target.y === "number") {
    return target;
  }
  const selector = String(target);
  const pos = await page.evaluate((sel) => {
    let el = null;
    if (sel.startsWith("css:")) {
      el = document.querySelector(sel.slice(4));
    } else if (sel.startsWith("text=")) {
      const raw = sel.slice(5);
      const exact = raw.startsWith('"') && raw.endsWith('"');
      const needle = (exact ? raw.slice(1, -1) : raw).trim();
      const lowerNeedle = needle.toLowerCase();
      const candidates = [...document.querySelectorAll("button, a, [role='menuitem'], [role='button'], [role='tab'], span, div")];
      el =
        candidates.find((node) => {
          const r = node.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          const text = (node.textContent || "").replace(/\s+/g, " ").trim();
          return exact ? text === needle : text.toLowerCase() === lowerNeedle;
        }) ||
        candidates.find((node) => {
          const r = node.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          const text = (node.textContent || "").replace(/\s+/g, " ").trim();
          return exact ? text.includes(needle) : text.toLowerCase().includes(lowerNeedle);
        });
    } else if (sel.startsWith("loc=role:")) {
      const m = sel.match(/^loc=role:([a-z]+)\[name=["'](.+)["']\]$/i);
      if (m) {
        const [, role, name] = m;
        const nodes = [...document.querySelectorAll(role === "button" ? "button, [role='button']" : `[role='${role}']`)];
        el = nodes.find((node) => {
          const r = node.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          const aria = (node.getAttribute("aria-label") || "").trim();
          const text = (node.textContent || "").replace(/\s+/g, " ").trim();
          return aria === name || text === name;
        });
      }
    } else {
      el = document.querySelector(sel);
    }
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  }, selector);
  return pos;
}

/**
 * Smoothly glide the cursor to a target (CSS/text/role selector or { x, y }),
 * pause briefly on hover, click, and dwell so viewers can read the resulting UI.
 */
export async function humanClick(
  page,
  target,
  {
    label,
    moveSteps = 16,
    hoverMs = 300,
    afterMs = 1300,
  } = {}
) {
  const pos = await resolveTargetCenter(page, target);
  if (pos) {
    await page.mouse.move(pos.x, pos.y, { steps: moveSteps, ...(label ? { label } : {}) });
    if (hoverMs > 0) await humanPause(hoverMs);
  }
  if (typeof target === "string") {
    await page.click(target);
  } else if (pos) {
    await page.mouse.click(pos.x, pos.y, { ...(label ? { label } : {}) });
  } else {
    throw new Error(`humanClick could not resolve target: ${JSON.stringify(target)}`);
  }
  if (afterMs > 0) await humanPause(afterMs);
}

/**
 * Glide cursor to (x, y) and perform gradual multi-step wheel scrolling
 * to mimic natural trackpad/mouse wheel motion.
 */
export async function humanScroll(
  page,
  x,
  y,
  totalDeltaY,
  {
    label,
    moveSteps = 12,
    wheelSteps = 6,
    stepDelayMs = 110,
    afterMs = 900,
  } = {}
) {
  await page.mouse.move(x, y, { steps: moveSteps, ...(label ? { label } : {}) });
  await humanPause(200);
  const perStep = Math.round(totalDeltaY / wheelSteps);
  for (let i = 0; i < wheelSteps; i++) {
    await page.mouse.wheel(0, perStep, { ...(label && i === 0 ? { label } : {}) });
    await humanPause(stepDelayMs);
  }
  if (afterMs > 0) await humanPause(afterMs);
}
