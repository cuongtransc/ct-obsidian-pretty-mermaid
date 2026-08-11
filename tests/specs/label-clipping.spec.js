const { test, expect } = require('@playwright/test');
const { spawn } = require('child_process');

let server;

test.describe('Pretty Mermaid Plugin - Label clipping', () => {
  test.beforeAll(async () => {
    server = spawn('node', ['tests/e2e/test-server.js'], { cwd: process.cwd() });
    await new Promise((r) => setTimeout(r, 2000));
  });
  test.afterAll(async () => { if (server) server.kill(); });

  test('restyled label text is not clipped by its foreignObject', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      // Labels + a subgraph title that mermaid measures in its own font but the
      // plugin restyles wider (Helvetica + bold), the exact truncation case.
      window.__injectDiagram(
        'graph TD\n  A[Funding Account] --> B[Trading Account]\n  subgraph ON-CHAIN ASSET LAYER\n  A\n  B\n  end',
        { mermaidDivDelay: 10, svgRenderDelay: 50 }
      );
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1200);

    const overflows = await page.evaluate(() => {
      const bad = [];
      document.querySelectorAll('.mermaid svg foreignObject').forEach((fo) => {
        const inner = fo.firstElementChild;
        if (!inner) return;
        const content = inner.scrollWidth;
        const w = fo.width.baseVal.value;
        // A label whose rendered content is wider than its foreignObject is clipped.
        if (w > 0 && content > w + 0.5) {
          bad.push({ text: inner.textContent, content, w: Math.round(w * 100) / 100 });
        }
      });
      return bad;
    });

    expect(overflows).toEqual([]);
  });
});
