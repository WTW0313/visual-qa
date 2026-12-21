# Fuzzing Lite Smoke Checklist (Phase 4)

After verifying the main flow, run these 3 fast regression sweeps whenever changes touch UI styles, components, layout, or copy.

> **Hard rule**: Save all screenshots under `/tmp/vqa-runs/<run-id>/fuzz/`, and **always restore** the user's original theme, locale, and viewport before Warm Handoff. Using the wrappers in [scripts/fuzz-audit.mjs](../scripts/fuzz-audit.mjs) guarantees automatic restoration via `finally`.

---

## 1. Dark / Light Mode Contrast & Theme Check

1. Prefer toggling the application's built-in theme switch (e.g., user menu / settings) and switching back afterward.
2. If the app follows system preference, use `withColorScheme()` from [scripts/fuzz-audit.mjs](../scripts/fuzz-audit.mjs) (automatically clears `Emulation.setEmulatedMedia` when done):
   ```js
   const { withColorScheme } = await import("<skill-dir>/scripts/fuzz-audit.mjs");

   await withColorScheme(page, "dark", async () => {
     await page.screenshot({ path: "/tmp/vqa-runs/<run-id>/fuzz/theme-dark.png" });
   });
   await withColorScheme(page, "light", async () => {
     await page.screenshot({ path: "/tmp/vqa-runs/<run-id>/fuzz/theme-light.png" });
   });
   ```
3. Inspect both screenshots visually for:
   - White-on-white / black-on-black / low-contrast unreadable text
   - Borders, dividers, shadows, icons, or focus rings disappearing or glaring in Dark Mode
   - Hardcoded light background surfaces (modals, cards, code blocks missing theme tokens)

---

## 2. i18n Overflow & Missing-Key Check

1. If the app supports multiple locales, switch between a short and long locale pair (e.g., `zh-Hans` ↔ `en-US`), capture `fuzz/locale-zh.png` and `fuzz/locale-en.png`, and run `auditI18nAndOverflow(page)` from [scripts/fuzz-audit.mjs](../scripts/fuzz-audit.mjs):
   ```js
   const { auditI18nAndOverflow } = await import("<skill-dir>/scripts/fuzz-audit.mjs");

   const audit = await auditI18nAndOverflow(page);
   console.log(JSON.stringify(audit, null, 2));
   ```
   It reports `horizontalOverflow`, `clippedButtons` (overflowing controls without `text-overflow: ellipsis`), and `suspectI18nKeys` (untranslated raw dotted keys).
2. **Restore the original locale** after auditing.

---

## 3. Narrow / Responsive Viewport Check

1. Emulate narrow desktop width (`1024×768`; add `390×844` with `mobile: true` for mobile-facing views) using `withViewport()` (automatically calls `Emulation.clearDeviceMetricsOverride` in `finally`):
   ```js
   const { withViewport, auditI18nAndOverflow } = await import("<skill-dir>/scripts/fuzz-audit.mjs");

   await withViewport(page, { width: 1024, height: 768 }, async () => {
     await page.screenshot({ path: "/tmp/vqa-runs/<run-id>/fuzz/viewport-1024.png" });
     console.log(await auditI18nAndOverflow(page));
   });
   ```
2. Visually inspect the screenshots for unexpected horizontal scrollbars, overlapping elements, clipped controls, or modals overflowing the viewport.
