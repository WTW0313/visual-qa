/**
 * Audit the active page DOM for horizontal overflow, clipped interactive controls,
 * and suspected untranslated raw i18n keys (e.g., "common.action.saveBtn").
 */
export async function auditI18nAndOverflow(page) {
  return page.evaluate(() => {
    const docEl = document.documentElement;
    const findings = {
      horizontalOverflow: docEl.scrollWidth > docEl.clientWidth + 2,
      docScrollWidth: Math.round(docEl.scrollWidth),
      viewportWidth: Math.round(docEl.clientWidth),
      clippedButtons: [],
      suspectI18nKeys: [],
    };

    // 1) Detect buttons / links / tabs / labels overflowing without ellipsis
    for (const el of document.querySelectorAll("button, a, [role='tab'], [role='menuitem'], label")) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 4 && style.textOverflow !== "ellipsis") {
        findings.clippedButtons.push({
          tag: el.tagName.toLowerCase(),
          text: el.textContent?.trim().slice(0, 60),
          scrollW: Math.round(el.scrollWidth),
          clientW: Math.round(el.clientWidth),
        });
      }
    }

    // 2) Detect suspected untranslated raw i18n keys
    const keyPattern = /^[a-z][a-zA-Z0-9_-]*(\.[a-zA-Z0-9_-]+){2,}$/;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const text = node.textContent?.trim();
      if (!text || text.length > 80 || text.includes(" ") || text.includes("/")) continue;
      if (keyPattern.test(text) && !/^https?:|^\d+(\.\d+)+$/.test(text)) {
        const parent = node.parentElement;
        if (
          parent &&
          parent.offsetParent !== null &&
          !["CODE", "PRE", "SCRIPT", "STYLE"].includes(parent.tagName)
        ) {
          findings.suspectI18nKeys.push(text);
        }
      }
    }

    findings.clippedButtons = findings.clippedButtons.slice(0, 15);
    findings.suspectI18nKeys = [...new Set(findings.suspectI18nKeys)].slice(0, 20);
    return findings;
  });
}

/**
 * Temporarily emulate prefers-color-scheme ("dark" or "light") via Chrome DevTools Protocol
 * and always restore the original media features in finally.
 */
export async function withColorScheme(page, scheme, fn) {
  await page.cdp("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: scheme }],
  });
  try {
    return await fn();
  } finally {
    await page.cdp("Emulation.setEmulatedMedia", { features: [] }).catch(() => {});
  }
}

/**
 * Temporarily override the viewport dimensions via Chrome DevTools Protocol
 * and always clear the override in finally.
 */
export async function withViewport(
  page,
  { width, height, deviceScaleFactor = 2, mobile = false },
  fn
) {
  await page.cdp("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor,
    mobile,
  });
  try {
    return await fn();
  } finally {
    await page.cdp("Emulation.clearDeviceMetricsOverride").catch(() => {});
  }
}
