# Fuzzing Lite

Choose checks that address the request or a plausible regression. A change to color tokens warrants a theme check. A translated button label may need testing in a narrow layout.

Note the original settings before changing them. The [helpers](../scripts/fuzz-audit.mjs) reset browser emulation automatically, but you still need to restore any in-app settings you changed.

---

## Theme and contrast

1. Use the app's theme switch or `withColorScheme()` if it follows the system preference.
   ```js
   const { withColorScheme } = await import("<skill-dir>/scripts/fuzz-audit.mjs");

   await withColorScheme(page, "dark", async () => {
     await page.screenshot({ path: "/tmp/vqa-runs/<run-id>/fuzz/theme-dark.png" });
   });
   await withColorScheme(page, "light", async () => {
     await page.screenshot({ path: "/tmp/vqa-runs/<run-id>/fuzz/theme-light.png" });
   });
   ```
2. Check text contrast, focus rings, icons, and surfaces that fail to follow the theme.

---

## Translation overflow and missing keys

1. Inspect the affected translation in context. Try a longer language (such as English or German vs. Chinese) if text length could break the layout. The DOM audit can flag possible issues.
   ```js
   const { auditI18nAndOverflow } = await import("<skill-dir>/scripts/fuzz-audit.mjs");

   const audit = await auditI18nAndOverflow(page);
   console.log(JSON.stringify(audit, null, 2));
   ```
2. Verify any flagged `horizontalOverflow`, `clippedButtons`, and `suspectI18nKeys` issues on the rendered page.

---

## Responsive layout

1. Pick a width near the affected breakpoint. Examples include `1024×768` for a narrow desktop or `390×844` with `mobile: true` for a phone.
   ```js
   const { withViewport, auditI18nAndOverflow } = await import("<skill-dir>/scripts/fuzz-audit.mjs");

   await withViewport(page, { width: 1024, height: 768 }, async () => {
     await page.screenshot({ path: "/tmp/vqa-runs/<run-id>/fuzz/viewport-1024.png" });
     console.log(await auditI18nAndOverflow(page));
   });
   ```
2. Visually inspect the screenshots for unexpected horizontal scrollbars, overlapping elements, clipped controls, or modals overflowing the viewport.
