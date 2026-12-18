# Fuzzing Lite Smoke Checklist (Phase 4)

After verifying the main flow, run these 3 fast regression sweeps whenever changes touch UI styles, components, layout, or copy.

> **Hard rule**: Save all screenshots under `/tmp/vqa-runs/<run-id>/fuzz/`, and **always restore** the user's original theme, locale, and viewport before Warm Handoff.

---

## 1. Dark / Light Mode Contrast & Theme Check

1. Prefer toggling the application's built-in theme switch (e.g., user menu / settings).
2. If the app follows system preference, emulate media features via Chrome DevTools Protocol:
   ```js
   await page.cdp("Emulation.setEmulatedMedia", {
     features: [{ name: "prefers-color-scheme", value: "dark" }],
   });
   ```
3. Capture `fuzz/theme-dark.png` and `fuzz/theme-light.png` and inspect both visually:
   - White-on-white / black-on-black / low-contrast unreadable text
   - Borders, dividers, shadows, icons, or focus rings disappearing or glaring in Dark Mode
   - Hardcoded light background surfaces (modals, cards, code blocks missing theme tokens)
4. **Restore original state**:
   ```js
   await page.cdp("Emulation.setEmulatedMedia", { features: [] });
   // If toggled via app UI, switch back to the user's original theme
   ```

---

## 2. i18n Overflow & Missing-Key Check

1. If the app supports multiple locales, switch between a short and long locale pair (e.g., `zh-Hans` ↔ `en-US`), capture `fuzz/locale-zh.png` and `fuzz/locale-en.png`, and run the DOM audit:
   ```js
   const audit = await page.evaluate(() => {
     const findings = { horizontalOverflow: false, clippedButtons: [], suspectI18nKeys: [] };
     const docEl = document.documentElement;
     findings.horizontalOverflow = docEl.scrollWidth > docEl.clientWidth + 2;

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

     // 2) Detect suspected untranslated raw i18n keys (e.g., common.action.saveBtn)
     const keyPattern = /^[a-z][a-zA-Z0-9_-]*(\.[a-zA-Z0-9_-]+){2,}$/;
     const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
     let node;
     while ((node = walker.nextNode())) {
       const text = node.textContent?.trim();
       if (!text || text.length > 80 || text.includes(" ") || text.includes("/")) continue;
       if (keyPattern.test(text) && !/^https?:|^\d+(\.\d+)+$/.test(text)) {
         const parent = node.parentElement;
         if (parent && parent.offsetParent !== null && !["CODE", "PRE", "SCRIPT", "STYLE"].includes(parent.tagName)) {
           findings.suspectI18nKeys.push(text);
         }
       }
     }
     findings.clippedButtons = findings.clippedButtons.slice(0, 15);
     findings.suspectI18nKeys = [...new Set(findings.suspectI18nKeys)].slice(0, 20);
     return findings;
   });
   console.log(JSON.stringify(audit, null, 2));
   ```
2. **Restore original locale** after auditing.

---

## 3. Narrow / Responsive Viewport Check

1. Emulate narrow desktop width (`1024×768`; add `390×844` for mobile-facing views) via Chrome DevTools Protocol:
   ```js
   await page.cdp("Emulation.setDeviceMetricsOverride", {
     width: 1024, height: 768, deviceScaleFactor: 2, mobile: false,
   });
   ```
2. Capture `fuzz/viewport-1024.png` (and `fuzz/viewport-390.png` if applicable), check `document.documentElement.scrollWidth > window.innerWidth + 2`, and visually review for:
   - Unexpected horizontal scrollbars
   - Overlapping elements, clipped controls, or modals overflowing the viewport
3. **Always clear the override** before Warm Handoff:
   ```js
   await page.cdp("Emulation.clearDeviceMetricsOverride");
   ```
