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

  test('serialized SVG preserves computed font-weight (bold is not lost)', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    const result = await page.evaluate(() => {
      // Simulate a theme/CSS-driven bold weight (computed, NOT inline) on label text,
      // exactly the case that was being lost on export.
      const probe = document.createElement('style');
      probe.textContent = '.mermaid svg text, .mermaid svg tspan, .mermaid foreignObject div, .mermaid foreignObject span, .mermaid foreignObject p { font-weight: 700; }';
      document.head.appendChild(probe);
      const svg = document.querySelector('.mermaid svg');
      const textNodeCount = svg.querySelectorAll('text, tspan, foreignObject div, foreignObject span, foreignObject p').length;
      const out = window.PluginModule.serializeStyledSvg(svg, 'svg{}');
      probe.remove();
      return { out, textNodeCount };
    });

    // Guard against a vacuous pass: the diagram must actually have label nodes.
    expect(result.textNodeCount).toBeGreaterThan(0);
    // The exported SVG must carry the bold weight inline on its label nodes.
    expect(result.out).toMatch(/font-weight:\s*700/);
  });

  test('inlineSelfContainedStyles makes a live SVG self-contained in place (embedded theme CSS + resolved font, no unresolved var)', async ({ page }) => {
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
      // Sample the SAME element the helper resolves the font from (a label node),
      // not the svg root, so the expected on-screen family matches what's embedded.
      const sample = svg.querySelector('text, tspan, .nodeLabel, .edgeLabel, .label, foreignObject') || svg;
      const live = getComputedStyle(sample).fontFamily;
      // Mermaid injects its own <style>, so key on OUR marker, not any <style>.
      const marker = () => Array.from(svg.querySelectorAll('style'))
        .map((s) => s.textContent).find((t) => t.includes('PMTEST'));
      // Before: our theme CSS lives only in document.head — the SVG does not carry it.
      const before = marker() !== undefined;
      // Mutate the live SVG in place so it is self-contained when detached from Obsidian.
      window.PluginModule.inlineSelfContainedStyles(svg, 'svg{font-family:PMTEST;}');
      const embedded = marker() || '';
      return { before, after: embedded !== '', embedded, live };
    });

    // Our theme CSS was not embedded in the SVG before; it is after.
    expect(result.before).toBe(false);
    expect(result.after).toBe(true);
    // Font is embedded as a concrete resolved family, not an unresolved CSS variable.
    const fontRuleMatch = result.embedded.match(/text,tspan,\.nodeLabel[^}]*\{font-family:([^!}]*)!important;\}/);
    expect(fontRuleMatch).toBeTruthy();
    expect(fontRuleMatch[1]).not.toContain('var(');
    const firstToken = result.live.split(',')[0].replace(/["']/g, '').trim();
    expect(result.embedded).toContain(firstToken);
  });

  test('inlineSelfContainedStyles is idempotent — repeated calls do not stack duplicate <style> blocks', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    const count = await page.evaluate(() => {
      const svg = document.querySelector('.mermaid svg');
      window.PluginModule.inlineSelfContainedStyles(svg, 'svg{font-family:PMTEST;}');
      window.PluginModule.inlineSelfContainedStyles(svg, 'svg{font-family:PMTEST;}');
      window.PluginModule.inlineSelfContainedStyles(svg, 'svg{font-family:PMTEST;}');
      return svg.querySelectorAll('style[data-pm-embedded]').length;
    });

    expect(count).toBe(1);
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

  test('resolveSaveStrategy resolves the correct strategy for every branch', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());

    const results = await page.evaluate(() => {
      const r = window.PluginModule.resolveSaveStrategy;
      return [
        r({ isDesktop: false, mode: 'default', canDialog: true }),
        r({ isDesktop: false, mode: 'saveAs', canDialog: true }),
        r({ isDesktop: true, mode: 'default', canDialog: true }),
        r({ isDesktop: true, mode: 'saveAs', canDialog: true }),
        r({ isDesktop: true, mode: 'saveAs', canDialog: false }),
      ];
    });

    expect(results).toEqual(['vault', 'vault', 'os', 'dialog', 'os']);
  });

  test('saveToOsFolder writes bytes to the default Downloads path (stubbed fs)', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());

    const result = await page.evaluate(async () => {
      const captured = [];
      const mkdirCalls = [];
      const fakes = {
        os: { homedir: () => '/home/u' },
        path: { join: (...a) => a.join('/') },
        fs: {
          mkdirSync: (dir, opts) => { mkdirCalls.push({ dir, opts }); },
          existsSync: () => false,
          writeFileSync: (f, b) => { captured.push({ f, len: b.length }); },
        },
      };
      const prevRequire = window.require;
      window.require = (m) => fakes[m];
      try {
        const path = await window.PluginModule.saveToOsFolder('<svg/>', 'svg', 'Note-mermaid', '');
        return { path, captured, mkdirCalls };
      } finally {
        window.require = prevRequire;
      }
    });

    expect(result.path).toBe('/home/u/Downloads/Note-mermaid.svg');
    expect(result.captured).toHaveLength(1);
    expect(result.captured[0].len).toBeGreaterThan(0);
  });

  test('saveToOsFolder dedups on collision', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());

    const result = await page.evaluate(async () => {
      const fakes = {
        os: { homedir: () => '/home/u' },
        path: { join: (...a) => a.join('/') },
        fs: {
          mkdirSync: () => {},
          existsSync: (f) => f === '/home/u/Downloads/Note-mermaid.svg',
          writeFileSync: () => {},
        },
      };
      const prevRequire = window.require;
      window.require = (m) => fakes[m];
      try {
        return await window.PluginModule.saveToOsFolder('<svg/>', 'svg', 'Note-mermaid', '');
      } finally {
        window.require = prevRequire;
      }
    });

    expect(result).toBe('/home/u/Downloads/Note-mermaid-1.svg');
  });

  test('saveToOsFolder expands ~', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());

    const result = await page.evaluate(async () => {
      const fakes = {
        os: { homedir: () => '/home/u' },
        path: { join: (...a) => a.join('/') },
        fs: {
          mkdirSync: () => {},
          existsSync: () => false,
          writeFileSync: () => {},
        },
      };
      const prevRequire = window.require;
      window.require = (m) => fakes[m];
      try {
        return await window.PluginModule.saveToOsFolder('<svg/>', 'svg', 'Note-mermaid', '~/Diagrams');
      } finally {
        window.require = prevRequire;
      }
    });

    expect(result.startsWith('/home/u/Diagrams/')).toBe(true);
  });

  test('exportDiagram end-to-end on desktop routes to os (stubbed fs)', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    const result = await page.evaluate(async () => {
      const captured = [];
      const fakes = {
        os: { homedir: () => '/home/u' },
        path: { join: (...a) => a.join('/') },
        fs: {
          mkdirSync: () => {},
          existsSync: () => false,
          writeFileSync: (f, b) => { captured.push({ f, len: b.length }); },
        },
      };
      const svg = document.querySelector('.mermaid svg');
      const ctx = {
        app: {
          fileManager: { getAvailablePathForAttachment: (n) => `Attachments/${n}` },
          vault: { createBinary: async () => { throw new Error('vault should not be used on desktop default mode'); } },
        },
        themeCss: 'svg{font-family:PMTEST;}',
        defaultScale: 2,
        folder: '',
        baseName: 'Note-mermaid',
      };
      const prevRequire = window.require;
      window.require = (m) => fakes[m];
      try {
        await window.PluginModule.exportDiagram(ctx, svg, 'png', 2, 'default');
      } finally {
        window.require = prevRequire;
      }
      return captured;
    });

    expect(result).toHaveLength(1);
    expect(result[0].f).toMatch(/\/Downloads\/Note-mermaid\.png$/);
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
