const { test, expect } = require('@playwright/test');
const { spawn } = require('child_process');

let server;

test.describe('Pretty Mermaid Plugin - Color Override & Sizing', () => {
  test.beforeAll(async () => {
    server = spawn('node', ['tests/test-server-color.js'], { cwd: process.cwd() });
    await new Promise(resolve => setTimeout(resolve, 2000));
  });

  test.afterAll(async () => {
    if (server) server.kill();
  });

  test('should override Mermaid default inline styles on initial render', async ({ page }) => {
    await page.goto('http://localhost:3001');

    // Wait for mermaid to render SVGs
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    // Simulate plugin enhancement (applies classes + inline colors like the real plugin)
    await page.evaluate(() => {
      window.__applyPluginStyles();
    });

    // Verify flowchart nodes got plugin colors, not Mermaid defaults
    const nodeColors = await page.evaluate(() => {
      const nodes = document.querySelectorAll('.mermaid .node rect');
      return Array.from(nodes).map(el => ({
        fill: el.style.fill,
        stroke: el.style.stroke,
      }));
    });

    expect(nodeColors.length).toBeGreaterThan(0);

    // All nodes should have plugin-applied inline styles (not empty)
    for (const node of nodeColors) {
      expect(node.fill).toBeTruthy();
      expect(node.stroke).toBeTruthy();
    }

    // Verify nodes have DIFFERENT colors (multi-color palette rotation)
    if (nodeColors.length >= 2) {
      const uniqueFills = new Set(nodeColors.map(n => n.fill));
      expect(uniqueFills.size).toBeGreaterThan(1);
    }
  });

  test('should not skip elements that have Mermaid default inline styles', async ({ page }) => {
    await page.goto('http://localhost:3001');
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    // Verify Mermaid sets its own inline styles on elements
    const hasMermaidDefaults = await page.evaluate(() => {
      const rects = document.querySelectorAll('.mermaid .node rect');
      return Array.from(rects).some(el => {
        const style = el.getAttribute('style');
        return style && (style.includes('fill') || style.includes('stroke'));
      });
    });

    // Mermaid.js typically sets inline styles — even if it doesn't in this version,
    // we verify the plugin still applies its colors
    await page.evaluate(() => {
      window.__applyPluginStyles();
    });

    // After plugin runs, every node rect must have plugin colors
    const allStyled = await page.evaluate(() => {
      const rects = document.querySelectorAll('.mermaid .node rect');
      return Array.from(rects).every(el => el.style.fill && el.style.stroke);
    });

    expect(allStyled).toBe(true);
  });

  test('should not tag diagrams without style directives as user-styled', async ({ page }) => {
    await page.goto('http://localhost:3001');
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    await page.evaluate(() => {
      window.__applyPluginStyles();
    });

    // These diagrams carry no style/classDef directives, so markUserStyledElements
    // must leave them untagged — tagging Mermaid's own defaults would freeze the palette.
    const userStyledCount = await page.evaluate(() => {
      return document.querySelectorAll('[data-pm-user-styled]').length;
    });

    expect(userStyledCount).toBe(0);
  });

  test('should not shrink SVG viewBox on enhancement', async ({ page }) => {
    await page.goto('http://localhost:3001');
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    // Capture original viewBox before plugin runs
    const originalViewBoxes = await page.evaluate(() => {
      const svgs = document.querySelectorAll('.mermaid svg');
      return Array.from(svgs).map(svg => svg.getAttribute('viewBox'));
    });

    // Apply plugin styling
    await page.evaluate(() => {
      window.__applyPluginStyles();
    });

    // Capture viewBox after plugin runs
    const afterViewBoxes = await page.evaluate(() => {
      const svgs = document.querySelectorAll('.mermaid svg');
      return Array.from(svgs).map(svg => svg.getAttribute('viewBox'));
    });

    // ViewBoxes should be unchanged (no expandSvgViewBox shrinking)
    expect(afterViewBoxes).toEqual(originalViewBoxes);
  });

  test('should not compound viewBox changes on multiple refreshes', async ({ page }) => {
    await page.goto('http://localhost:3001');
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    // Apply plugin styling once
    await page.evaluate(() => {
      window.__applyPluginStyles();
    });

    // Capture viewBox after first application
    const afterFirst = await page.evaluate(() => {
      const svgs = document.querySelectorAll('.mermaid svg');
      return Array.from(svgs).map(svg => svg.getAttribute('viewBox'));
    });

    // Refresh multiple times (simulates leaf-change, theme-change cycles)
    await page.evaluate(() => {
      window.__refreshPluginStyles();
      window.__refreshPluginStyles();
      window.__refreshPluginStyles();
    });

    // Capture viewBox after multiple refreshes
    const afterRefreshes = await page.evaluate(() => {
      const svgs = document.querySelectorAll('.mermaid svg');
      return Array.from(svgs).map(svg => svg.getAttribute('viewBox'));
    });

    // ViewBoxes must be identical — no compounding changes
    expect(afterRefreshes).toEqual(afterFirst);
  });

  test('should apply multi-color palette to sequence diagram actors', async ({ page }) => {
    await page.goto('http://localhost:3001');
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    await page.evaluate(() => {
      window.__applyPluginStyles();
    });

    const actorColors = await page.evaluate(() => {
      const actors = document.querySelectorAll('.mermaid rect.actor');
      return Array.from(actors).map(el => ({
        fill: el.style.fill,
        stroke: el.style.stroke,
      }));
    });

    // If sequence diagram rendered, actors should be styled
    if (actorColors.length > 0) {
      for (const actor of actorColors) {
        expect(actor.fill).toBeTruthy();
        expect(actor.stroke).toBeTruthy();
      }
    }
  });

  test('SVG should fit within container width', async ({ page }) => {
    await page.goto('http://localhost:3001');
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    await page.evaluate(() => {
      window.__applyPluginStyles();
    });

    const diagrams = await page.locator('.mermaid').all();
    for (const diagram of diagrams) {
      const svg = diagram.locator('svg').first();
      const fits = await svg.evaluate(el => {
        const svgRect = el.getBoundingClientRect();
        const containerRect = el.parentElement.getBoundingClientRect();
        return svgRect.width <= containerRect.width + 1; // 1px tolerance
      });
      expect(fits).toBe(true);
    }
  });
});
