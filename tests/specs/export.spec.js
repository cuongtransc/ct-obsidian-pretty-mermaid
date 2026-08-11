const { test, expect } = require('@playwright/test');
const { spawn } = require('child_process');

let server;

test.describe('Pretty Mermaid Plugin - Export: serializeStyledSvg', () => {
  test.beforeAll(async () => {
    server = spawn('node', ['tests/e2e/test-server.js'], { cwd: process.cwd() });
    await new Promise(resolve => setTimeout(resolve, 2000));
  });
  test.afterAll(async () => { if (server) server.kill(); });

  test('produces a standalone SVG with inline palette colors and embedded theme CSS', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    const result = await page.evaluate(() => {
      const svg = document.querySelector('.mermaid svg');
      // Force an inline palette color so the assertion is meaningful.
      const shape = svg.querySelector('rect, .node rect, polygon');
      if (shape) shape.style.setProperty('fill', 'rgb(1, 2, 3)', 'important');
      const out = window.PluginModule.serializeStyledSvg(svg, 'svg{font-family:PMTEST;}');
      return out;
    });

    expect(result).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(result).toContain('viewBox');
    expect(result).toMatch(/<style[^>]*>[\s\S]*PMTEST[\s\S]*<\/style>/);
    expect(result).toContain('rgb(1, 2, 3)');
    expect(result).toMatch(/width="\d/);
    expect(result).toMatch(/height="\d/);
  });
});
