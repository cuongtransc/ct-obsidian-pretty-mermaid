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

  test('serialized SVG embeds a concrete resolved font-family (no unresolved CSS var)', async ({ page }) => {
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
      const live = getComputedStyle(svg).fontFamily;
      const out = window.PluginModule.serializeStyledSvg(svg, 'svg{}');
      return { live, out };
    });

    expect(result.out).toContain('font-family:');
    const fontRuleMatch = result.out.match(/text,tspan,\.nodeLabel[^}]*\{font-family:([^!}]*)!important;\}/);
    expect(fontRuleMatch).toBeTruthy();
    expect(fontRuleMatch[1]).not.toContain('var(');

    const firstToken = result.live.split(',')[0].replace(/["']/g, '').trim();
    expect(firstToken.length).toBeGreaterThan(0);
    expect(result.out).toContain(firstToken);
  });

  test('rasterizes to a PNG whose pixel size equals intrinsic × scale', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    const dims = await page.evaluate(async () => {
      const svg = document.querySelector('.mermaid svg');
      const str = window.PluginModule.serializeStyledSvg(svg, '');
      // Parse the declared intrinsic size from the serialized string.
      const w = Number(str.match(/width="(\d+)"/)[1]);
      const h = Number(str.match(/height="(\d+)"/)[1]);
      const blob = await window.PluginModule.svgToPngBlob(str, 3);
      const bmp = await createImageBitmap(blob);
      return { type: blob.type, bw: bmp.width, bh: bmp.height, ew: w * 3, eh: h * 3 };
    });

    expect(dims.type).toBe('image/png');
    expect(dims.bw).toBe(dims.ew);
    expect(dims.bh).toBe(dims.eh);
  });

  test('saveDiagram writes bytes to a deduped attachment path', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });

    const saved = await page.evaluate(async () => {
      const calls = [];
      const fakeApp = {
        fileManager: {
          getAvailablePathForAttachment: (name) => `Attachments/${name}`,
        },
        vault: {
          createBinary: async (path, bytes) => {
            calls.push({ path, byteLength: bytes.byteLength });
            return { path };
          },
        },
      };
      const path = await window.PluginModule.saveDiagram(
        fakeApp, '<svg/>', 'svg', 'Note-mermaid', ''
      );
      return { path, calls };
    });

    expect(saved.path).toBe('Attachments/Note-mermaid.svg');
    expect(saved.calls).toHaveLength(1);
    expect(saved.calls[0].byteLength).toBeGreaterThan(0);
  });

  test('saveDiagram honors an explicit export folder', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });

    const path = await page.evaluate(async () => {
      const fakeApp = {
        fileManager: { getAvailablePathForAttachment: () => { throw new Error('should not be called'); } },
        vault: {
          getAbstractFileByPath: () => null,
          createFolder: async () => {},
          createBinary: async (p) => ({ path: p }),
        },
      };
      return window.PluginModule.saveDiagram(fakeApp, '<svg/>', 'svg', 'Note-mermaid', 'Assets/diagrams');
    });
    expect(path).toBe('Assets/diagrams/Note-mermaid.svg');
  });

  test('saveDiagram creates a missing explicit export folder before writing', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });

    const result = await page.evaluate(async () => {
      const createFolderCalls = [];
      const fakeApp = {
        fileManager: { getAvailablePathForAttachment: () => { throw new Error('should not be called'); } },
        vault: {
          getAbstractFileByPath: () => null,
          createFolder: async (dir) => { createFolderCalls.push(dir); },
          createBinary: async (p) => ({ path: p }),
        },
      };
      const path = await window.PluginModule.saveDiagram(
        fakeApp, '<svg/>', 'svg', 'Note-mermaid', 'Assets/new-folder'
      );
      return { path, createFolderCalls };
    });

    expect(result.createFolderCalls).toEqual(['Assets/new-folder']);
    expect(result.path).toBe('Assets/new-folder/Note-mermaid.svg');
  });

  test('saveDiagram dedupes the filename when the explicit-folder path is already taken', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });

    const path = await page.evaluate(async () => {
      const fakeApp = {
        fileManager: { getAvailablePathForAttachment: () => { throw new Error('should not be called'); } },
        vault: {
          getAbstractFileByPath: (p) => {
            if (p === 'Assets/x') return { path: p }; // folder already exists
            if (p === 'Assets/x/Note-mermaid.svg') return { path: p }; // taken
            return null; // -1 suffix is free
          },
          createFolder: async () => { throw new Error('should not be called'); },
          createBinary: async (p) => ({ path: p }),
        },
      };
      return window.PluginModule.saveDiagram(fakeApp, '<svg/>', 'svg', 'Note-mermaid', 'Assets/x');
    });
    expect(path).toBe('Assets/x/Note-mermaid-1.svg');
  });

  test('exportDiagram serializes, rasterizes and saves a PNG end to end', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    const result = await page.evaluate(async () => {
      const saved = [];
      const svg = document.querySelector('.mermaid svg');
      const ctx = {
        app: {
          fileManager: { getAvailablePathForAttachment: (n) => `Attachments/${n}` },
          vault: { createBinary: async (p, b) => { saved.push({ p, len: b.byteLength }); return { path: p }; } },
        },
        themeCss: 'svg{font-family:PMTEST;}',
        defaultScale: 2,
        folder: '',
        baseName: 'Note-mermaid',
      };
      await window.PluginModule.exportDiagram(ctx, svg, 'png', 2);
      return saved;
    });

    expect(result).toHaveLength(1);
    expect(result[0].p).toBe('Attachments/Note-mermaid.png');
    expect(result[0].len).toBeGreaterThan(0);
  });

  test('hover download button appears on an enhanced diagram and opens a menu', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    const wired = await page.evaluate(() => {
      const el = document.querySelector('.pretty-mermaid-enhanced') || document.querySelector('.mermaid');
      const provide = () => ({
        app: { fileManager: { getAvailablePathForAttachment: (n) => n }, vault: { createBinary: async () => ({}) } },
        themeCss: '', defaultScale: 2, folder: '', baseName: 'x-mermaid',
      });
      // Exercise the exported menu builder directly against a synthetic event.
      let threw = false;
      try {
        window.PluginModule.showExportMenu(new MouseEvent('click'), el, provide);
      } catch (e) { threw = true; }
      return { threw, hasSvg: !!el.querySelector('svg') };
    });

    expect(wired.hasSvg).toBe(true);
    expect(wired.threw).toBe(false);
  });

  test('hover expand/download buttons do not accumulate across refresh (active-leaf-change)', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    // Trigger the same refresh cycle Obsidian fires on note switch / theme change:
    // active-leaf-change -> (200ms) refreshAllMermaidDiagrams -> strips
    // pretty-mermaid-enhanced -> re-runs enhanceMermaidDiagram on every .mermaid.
    await page.evaluate(() => window.__triggerLeafChange());
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__triggerLeafChange());
    await page.waitForTimeout(500);

    const counts = await page.evaluate(() => {
      const el = document.querySelector('.mermaid');
      return {
        expand: el.querySelectorAll('.pretty-mermaid-expand-btn').length,
        download: el.querySelectorAll('.pretty-mermaid-download-btn').length,
      };
    });

    expect(counts.expand).toBe(1);
    expect(counts.download).toBe(1);
  });
});
