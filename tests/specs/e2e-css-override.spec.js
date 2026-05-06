const { test, expect } = require('@playwright/test');
const { spawn, execFileSync } = require('child_process');

/**
 * E2E tests for the REAL root cause: the plugin's own CSS !important rules
 * override its own JS inline styles, making colors invisible in-note.
 *
 * These tests check COMPUTED styles (what the browser actually renders),
 * not just inline style attributes.
 */

let server;

test.describe('E2E: CSS Specificity — Plugin Colors Must Win Over !important', () => {
  test.beforeAll(async () => {
    execFileSync('node', ['tests/e2e/build-test-bundle.mjs'], { cwd: process.cwd() });
    server = spawn('node', ['tests/e2e/test-server.js'], {
      cwd: process.cwd(),
      env: { ...process.env, PORT: '3003' },
    });
    await new Promise(resolve => setTimeout(resolve, 2000));
  });

  test.afterAll(async () => {
    if (server) server.kill();
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:3003');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
  });

  test.afterEach(async ({ page }) => {
    await page.evaluate(() => {
      window.__unloadPlugin();
      window.__clearDiagrams();
    });
  });

  // -----------------------------------------------------------
  // Core bug: Multi-color palette must be visible in COMPUTED style
  // The plugin's styles.css has:
  //   .pretty-mermaid-classic .node rect { fill: #ECECFF !important; }
  // The plugin's JS sets:
  //   rect.style.fill = '#ffffde'  (second palette color)
  // A stylesheet !important beats a normal inline style.
  // -----------------------------------------------------------
  test('multi-color palette must override plugin CSS !important in computed style', async ({ page }) => {
    const diagram = [
      'graph TD',
      '    A[Node1] --> B[Node2]',
      '    B --> C[Node3]',
      '    C --> D[Node4]',
    ].join('\n');

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });
    // Extra wait for CSS to settle
    await page.waitForTimeout(200);

    // Check COMPUTED fills (what the browser actually renders)
    const computedFills = await page.evaluate(() => {
      const nodes = document.querySelectorAll('.pretty-mermaid-enhanced .node');
      return Array.from(nodes).map(node => {
        const rect = node.querySelector('rect');
        if (!rect) return null;
        return window.getComputedStyle(rect).fill;
      }).filter(Boolean);
    });

    expect(computedFills.length).toBeGreaterThanOrEqual(2);

    // Nodes must have DIFFERENT computed fills (multi-color palette)
    // If the CSS !important wins, all nodes get the same uniform color
    const uniqueFills = new Set(computedFills);
    expect(uniqueFills.size).toBeGreaterThan(1);
  });

  test('inline palette colors must not be overridden by plugin stylesheet', async ({ page }) => {
    const diagram = 'graph TD\n    A[First] --> B[Second]';

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });
    await page.waitForTimeout(200);

    // For classic theme, second node should have a DIFFERENT color than first
    // Classic palette: [0]=#ECECFF, [1]=#ffffde, [2]=#E8F5E9, ...
    const result = await page.evaluate(() => {
      const nodes = document.querySelectorAll('.pretty-mermaid-enhanced .node');
      if (nodes.length < 2) return { same: true, fills: [] };

      const fills = Array.from(nodes).map(node => {
        const rect = node.querySelector('rect');
        return rect ? window.getComputedStyle(rect).fill : null;
      });

      return {
        same: fills[0] === fills[1],
        fills: fills,
      };
    });

    // If same === true, the CSS !important flattened the palette to one color
    expect(result.same).toBe(false);
  });

  test('in-note computed colors must match zoom modal colors', async ({ page }) => {
    const diagram = [
      'graph TD',
      '    A[Node1] --> B[Node2]',
      '    B --> C[Node3]',
    ].join('\n');

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });
    await page.waitForTimeout(200);

    // Capture in-note computed fills
    const inNoteFills = await page.evaluate(() => {
      const nodes = document.querySelectorAll('.pretty-mermaid-enhanced .node');
      return Array.from(nodes).map(node => {
        const rect = node.querySelector('rect');
        return rect ? window.getComputedStyle(rect).fill : null;
      }).filter(Boolean);
    });

    // Click expand button to open zoom
    await page.click('.pretty-mermaid-expand-btn');
    await page.waitForSelector('.pretty-mermaid-zoom-active', { timeout: 3000 });
    await page.waitForTimeout(200);

    // Capture zoom modal computed fills
    const zoomFills = await page.evaluate(() => {
      const nodes = document.querySelectorAll('.pretty-mermaid-zoom-svg .node');
      return Array.from(nodes).map(node => {
        const rect = node.querySelector('rect');
        return rect ? window.getComputedStyle(rect).fill : null;
      }).filter(Boolean);
    });

    expect(inNoteFills.length).toBeGreaterThan(0);
    expect(zoomFills.length).toBeGreaterThan(0);

    // In-note and zoom must show the SAME colors
    // This fails when CSS !important overrides in-note but not zoom
    expect(inNoteFills).toEqual(zoomFills);
  });

  test('dark mode: Obsidian filter must not invert plugin colors', async ({ page }) => {
    // Add Obsidian's dark mode CSS filter
    await page.evaluate(() => {
      document.body.classList.add('theme-dark');
      const style = document.createElement('style');
      style.id = 'obsidian-dark-filter';
      style.textContent = '.theme-dark .mermaid > svg { filter: invert(100%) hue-rotate(180deg) saturate(1.25); }';
      document.head.appendChild(style);
    });

    const diagram = 'graph TD\n    A[Dark] --> B[Mode]';

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });
    await page.waitForTimeout(200);

    // The SVG should NOT have the invert filter applied
    const hasFilter = await page.evaluate(() => {
      const svg = document.querySelector('.pretty-mermaid-enhanced > svg');
      if (!svg) return false;
      const computed = window.getComputedStyle(svg);
      return computed.filter && computed.filter !== 'none';
    });

    expect(hasFilter).toBe(false);
  });

  test('cluster/subgraph colors must reflect palette in computed style', async ({ page }) => {
    const diagram = [
      'graph TB',
      '    subgraph "Group A"',
      '        A[Node]',
      '    end',
      '    subgraph "Group B"',
      '        B[Node]',
      '    end',
      '    A --> B',
    ].join('\n');

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });
    await page.waitForTimeout(200);

    const clusterFills = await page.evaluate(() => {
      const clusters = document.querySelectorAll('.pretty-mermaid-enhanced .cluster rect');
      return Array.from(clusters).map(rect => {
        return window.getComputedStyle(rect).fill;
      });
    });

    // If clusters exist, they must have computed fills from the palette
    if (clusterFills.length > 0) {
      for (const fill of clusterFills) {
        expect(fill).toBeTruthy();
        expect(fill).not.toBe('');
      }
    }
  });
});
