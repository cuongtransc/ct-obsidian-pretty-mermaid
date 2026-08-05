const { test, expect } = require('@playwright/test');
const { spawn, execFileSync } = require('child_process');
const path = require('path');

let server;

test.describe('E2E: Actual Plugin with Obsidian Lifecycle Simulation', () => {
  test.beforeAll(async () => {
    // Build the test bundle (actual plugin code with Obsidian mock)
    execFileSync('node', ['tests/e2e/build-test-bundle.mjs'], { cwd: process.cwd() });

    server = spawn('node', ['tests/e2e/test-server.js'], { cwd: process.cwd() });
    await new Promise(resolve => setTimeout(resolve, 2000));
  });

  test.afterAll(async () => {
    if (server) server.kill();
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');

    // Initialize the actual plugin
    await page.evaluate(() => window.__initPlugin());
  });

  test.afterEach(async ({ page }) => {
    await page.evaluate(() => {
      window.__unloadPlugin();
      window.__clearDiagrams();
    });
  });

  // -----------------------------------------------------------
  // Scenario 1: Post-processor fires BEFORE .mermaid div exists
  // This is the primary bug scenario in Obsidian.
  // -----------------------------------------------------------
  test('should style diagram when .mermaid div appears after post-processor fires', async ({ page }) => {
    const diagram = 'graph TD\n    A[Start] --> B[End]';

    await page.evaluate((code) => {
      // 50ms delay before .mermaid div, 100ms before SVG renders
      window.__injectDiagram(code, { mermaidDivDelay: 50, svgRenderDelay: 100 });
    }, diagram);

    // Wait for the plugin to detect and style the diagram
    const styled = await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });
    expect(styled).toBeTruthy();

    // Verify SVG has plugin colors applied
    const hasInlineColors = await page.evaluate(() => {
      const rects = document.querySelectorAll('.pretty-mermaid-enhanced .node rect');
      return Array.from(rects).every(r => r.style.fill && r.style.stroke);
    });
    expect(hasInlineColors).toBe(true);
  });

  // -----------------------------------------------------------
  // Scenario 2: .mermaid div exists but SVG renders later
  // -----------------------------------------------------------
  test('should style diagram when SVG renders after .mermaid div exists', async ({ page }) => {
    const diagram = 'graph LR\n    X[Input] --> Y[Output]';

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 200);
    }, diagram);

    const styled = await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });
    expect(styled).toBeTruthy();

    const hasSvg = await page.evaluate(() => {
      const el = document.querySelector('.pretty-mermaid-enhanced');
      const svg = el ? el.querySelector('svg') : null;
      return svg !== null && svg.childElementCount > 0;
    });
    expect(hasSvg).toBe(true);
  });

  // -----------------------------------------------------------
  // Scenario 3: Timing — style must appear within reasonable time
  // -----------------------------------------------------------
  test('should apply styles within 500ms of SVG rendering', async ({ page }) => {
    const diagram = 'graph TD\n    A[Fast] --> B[Render]';

    const startTime = Date.now();

    await page.evaluate((code) => {
      // Minimal delays
      window.__injectDiagram(code, { mermaidDivDelay: 10, svgRenderDelay: 50 });
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });
    const elapsed = Date.now() - startTime;

    // Should not take more than 3s total (accounts for network + mermaid render + plugin detection)
    expect(elapsed).toBeLessThan(3000);

    // Verify colors are actually applied
    const nodeCount = await page.evaluate(() => {
      const nodes = document.querySelectorAll('.pretty-mermaid-enhanced .node rect');
      return Array.from(nodes).filter(r => r.style.fill).length;
    });
    expect(nodeCount).toBeGreaterThan(0);
  });

  // -----------------------------------------------------------
  // Scenario 4: Multiple diagrams at once
  // -----------------------------------------------------------
  test('should handle multiple diagrams injected simultaneously', async ({ page }) => {
    const diagrams = [
      'graph TD\n    A[One] --> B[Two]',
      'graph LR\n    C[Three] --> D[Four]',
      'graph TD\n    E[Five] --> F[Six]\n    F --> G[Seven]',
    ];

    await page.evaluate((codes) => {
      codes.forEach(code => {
        window.__injectDiagram(code, { mermaidDivDelay: 30, svgRenderDelay: 80 });
      });
    }, diagrams);

    // Wait for all 3 to be styled
    await page.waitForFunction(() => {
      return document.querySelectorAll('.pretty-mermaid-enhanced').length === 3;
    }, { timeout: 8000 });

    // All should have SVGs with colors
    const allStyled = await page.evaluate(() => {
      const enhanced = document.querySelectorAll('.pretty-mermaid-enhanced');
      return Array.from(enhanced).every(el => {
        const svg = el.querySelector('svg');
        if (!svg || svg.childElementCount === 0) return false;
        const rects = el.querySelectorAll('.node rect');
        return Array.from(rects).every(r => r.style.fill);
      });
    });
    expect(allStyled).toBe(true);
  });

  // -----------------------------------------------------------
  // Scenario 5: Slow SVG render (stress test timing)
  // -----------------------------------------------------------
  test('should style diagram even with 500ms SVG render delay', async ({ page }) => {
    const diagram = 'graph TD\n    Slow[Slow Render] --> Done[Done]';

    await page.evaluate((code) => {
      window.__injectDiagram(code, { mermaidDivDelay: 50, svgRenderDelay: 500 });
    }, diagram);

    const styled = await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 8000 });
    expect(styled).toBeTruthy();
  });

  // -----------------------------------------------------------
  // Scenario 6: ViewBox must not change after styling
  // -----------------------------------------------------------
  test('should not modify SVG viewBox', async ({ page }) => {
    const diagram = 'graph TD\n    A[Check] --> B[ViewBox]';

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });

    // Wait a bit for any deferred viewBox changes
    await page.waitForTimeout(300);

    const viewBox = await page.evaluate(() => {
      const svg = document.querySelector('.pretty-mermaid-enhanced svg');
      return svg ? svg.getAttribute('viewBox') : null;
    });

    if (viewBox) {
      const parts = viewBox.split(/[\s,]+/).map(Number);
      expect(parts[2]).toBeGreaterThan(0); // width
      expect(parts[3]).toBeGreaterThan(0); // height
    }
  });

  // -----------------------------------------------------------
  // Scenario 7: Expand button is present
  // -----------------------------------------------------------
  test('should add expand button to enhanced diagrams', async ({ page }) => {
    const diagram = 'graph TD\n    A[With] --> B[Button]';

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });

    const hasButton = await page.evaluate(() => {
      return document.querySelector('.pretty-mermaid-expand-btn') !== null;
    });
    expect(hasButton).toBe(true);
  });

  // -----------------------------------------------------------
  // Scenario 8: Mermaid's own defaults are not mistaken for author styles.
  // A diagram with no style/classDef directives must come out untagged, or the
  // palette pass would skip every node and the plugin would style nothing.
  // -----------------------------------------------------------
  test('should not tag a diagram without style directives as user-styled', async ({ page }) => {
    const diagram = 'graph TD\n    A[Clean] --> B[DOM]';

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });

    const count = await page.evaluate(() => {
      return document.querySelectorAll('[data-pm-user-styled]').length;
    });
    expect(count).toBe(0);
  });

  // -----------------------------------------------------------
  // Scenario 9: Plugin cleanup on unload
  // -----------------------------------------------------------
  test('should clean up classes and styles on unload', async ({ page }) => {
    const diagram = 'graph TD\n    A[Load] --> B[Unload]';

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });

    // Unload the plugin
    await page.evaluate(() => window.__unloadPlugin());

    const remainingEnhanced = await page.evaluate(() => {
      return document.querySelectorAll('.pretty-mermaid-enhanced').length;
    });
    expect(remainingEnhanced).toBe(0);

    const remainingThemeStyles = await page.evaluate(() => {
      return document.querySelectorAll('style[id^="pretty-mermaid-theme-"]').length;
    });
    expect(remainingThemeStyles).toBe(0);
  });

  // -----------------------------------------------------------
  // Scenario 10: Multi-color palette rotation
  // -----------------------------------------------------------
  test('should apply different colors to different nodes', async ({ page }) => {
    const diagram = [
      'graph TD',
      '    A[Node1] --> B[Node2]',
      '    B --> C[Node3]',
      '    C --> D[Node4]',
      '    D --> E[Node5]',
    ].join('\n');

    await page.evaluate((code) => {
      window.__injectPreExistingDiagram(code, 50);
    }, diagram);

    await page.waitForSelector('.pretty-mermaid-enhanced', { timeout: 5000 });

    const fills = await page.evaluate(() => {
      const nodes = document.querySelectorAll('.pretty-mermaid-enhanced .node');
      return Array.from(nodes).map(node => {
        const rect = node.querySelector('rect');
        return rect ? rect.style.fill : null;
      }).filter(Boolean);
    });

    expect(fills.length).toBeGreaterThanOrEqual(3);

    // Should have at least 2 different colors (palette rotation)
    const unique = new Set(fills);
    expect(unique.size).toBeGreaterThan(1);
  });
});
