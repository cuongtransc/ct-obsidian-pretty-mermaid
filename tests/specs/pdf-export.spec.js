const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// Guards the plugin's PDF-export behavior against obsidian-better-export-pdf's
// REAL rendering model, learned from its source (l1xnan/obsidian-better-export-pdf):
//
//   - It renders the note into a <webview> then Electron webContents.printToPDF.
//   - getPrintStyle() (src/render.ts) walks document.styleSheets, finds every
//     CSSMediaRule with conditionText === "print", and UNWRAPS it
//     (cssText.replace(/@media print\s*\{(.+)\}/gms, "$1")) so the inner rules
//     apply UNCONDITIONALLY in the exported document.
//
// Consequence for us: our print CSS only reaches the PDF if it's authored as a
// plain `@media print { ... }` block (conditionText exactly "print") — anything
// getPrintStyle can't collect (e.g. `@media print and (...)`) is silently
// dropped. These tests reproduce that pipeline and assert the fix survives it.
//
// This is a pure CSS + layout test: no test-server, no port — safe in parallel.

const REPO = path.resolve(__dirname, '..', '..');
// Read the source CSS (the never-stale source of truth we edit; esbuild copies
// it verbatim into dist/). Falling back to dist/ only if src is somehow absent.
const cssPath = ['src/styles.css', 'dist/styles.css']
  .map((p) => path.join(REPO, p))
  .find((p) => fs.existsSync(p));
const pluginCss = fs.readFileSync(cssPath, 'utf8');

// The document-wide paging snippet lives in the sibling vault-config repo. It's
// optional here (cross-repo), so its checks soft-skip when absent.
const snippetPath = path.resolve(REPO, '..', 'ct-obsidian-vault-config', 'snippets', '01-pdf-export-paging.css');
const snippetCss = fs.existsSync(snippetPath) ? fs.readFileSync(snippetPath, 'utf8') : null;

// A4 at 96dpi — the default better-export-pdf page. Used as "one page" so `100vh`
// (which resolves to the page box during printToPDF) has a concrete value here.
const A4 = { width: 794, height: 1123 };

// Reproduce getPrintStyle(): load each CSS as its own stylesheet, collect every
// `@media print` rule, and return the unwrapped inner text.
async function collectUnwrappedPrintCss(page, cssList) {
  await page.setContent(
    `<!doctype html><html><head>${cssList
      .map((c, i) => `<style id="css${i}">${c}</style>`)
      .join('')}</head><body></body></html>`,
    { waitUntil: 'load' }
  );
  return page.evaluate(() => {
    const out = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules;
      try { rules = sheet.cssRules; } catch { continue; }
      for (const rule of Array.from(rules || [])) {
        if (rule.constructor.name === 'CSSMediaRule' && rule.conditionText === 'print') {
          out.push(rule.cssText.replace(/@media print\s*\{(.+)\}/gms, '$1'));
        }
      }
    }
    return out;
  });
}

test.describe('PDF export (obsidian-better-export-pdf model)', () => {
  test("plugin @media print is collectable by getPrintStyle and caps the diagram", async ({ page }) => {
    const collected = await collectUnwrappedPrintCss(page, [pluginCss]);
    // If this is 0, the block is authored in a form better-export-pdf can't
    // collect (e.g. `@media print and (...)`) — the fix would silently vanish.
    expect(collected.length).toBeGreaterThan(0);
    const joined = collected.join('\n');
    expect(joined).toMatch(/\.pretty-mermaid-enhanced\s+svg/);
    expect(joined).toMatch(/max-height/);
  });

  test('a tall diagram is capped to one page under the export model (no blank page)', async ({ page }) => {
    await page.setViewportSize(A4);
    const collected = await collectUnwrappedPrintCss(page, [pluginCss]);

    // Build the exported document: unwrapped print rules applied UNCONDITIONALLY
    // (as better-export-pdf does), plus a tall monolithic svg like a real
    // rendered Mermaid flowchart (viewBox ~812x1821, width:100%).
    await page.setContent(
      `<!doctype html><html><head>
         <style>${collected.join('\n')}</style>
         <style>body{margin:0}</style>
       </head><body>
         <div class="mermaid pretty-mermaid-enhanced pretty-mermaid-classic">
           <svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 812 1821" style="max-width:812px"><rect width="812" height="1821" fill="#ececff"/></svg>
         </div>
       </body></html>`,
      { waitUntil: 'load' }
    );
    await page.emulateMedia({ media: 'print' });

    const svgHeight = await page.evaluate(
      () => document.querySelector('.pretty-mermaid-enhanced svg').getBoundingClientRect().height
    );

    // The whole point: an uncapped tall svg renders ~1700px (taller than one A4
    // page) and gets pushed to a new page, leaving a blank page. Capped, it must
    // fit within one page.
    expect(svgHeight).toBeGreaterThan(0);
    expect(svgHeight).toBeLessThanOrEqual(A4.height);
  });

  test('snippet keeps headings with their content (no orphaned heading)', async ({ page }) => {
    test.skip(!snippetCss, 'vault-config snippet not present (sibling repo)');
    await page.setViewportSize(A4);
    const collected = await collectUnwrappedPrintCss(page, [pluginCss, snippetCss]);

    await page.setContent(
      `<!doctype html><html><head>
         <style>${collected.join('\n')}</style>
       </head><body><h2 id="h">Flow — defense-in-depth</h2><p>after</p></body></html>`,
      { waitUntil: 'load' }
    );
    await page.emulateMedia({ media: 'print' });

    // break-after: avoid-page on the heading is what prevents the orphan.
    const breakAfter = await page.evaluate(
      () => getComputedStyle(document.getElementById('h')).breakAfter
    );
    expect(breakAfter).toMatch(/avoid/);
  });
});
