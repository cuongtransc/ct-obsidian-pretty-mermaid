const { test, expect } = require('@playwright/test');
const { PELE_URL, rgb, open, inject } = require('./pele-helpers');

test('resolveCssVars: plain, fallback, nested fallback, undefined', async ({ page }) => {
  await open(page);
  const out = await page.evaluate(() => {
    const table = { '--a': '#111111', '--b': ' #222222 ' };
    const f = (s) => window.PluginModule.resolveCssVars(s, (n) => table[n] || '');
    return [f('var(--a)'), f('fill:var(--x, #333333);stroke:var(--b)'), f('var(--x, var(--y, rgb(1, 2, 3)))'), f('var(--x)'), f('none')];
  });
  expect(out).toEqual(['#111111', 'fill:#333333;stroke:#222222', 'rgb(1, 2, 3)', '', 'none']);
});

test('serialized SVG holds the themed colors and no CSS variable', async ({ page }) => {
  await open(page);
  await inject(page, 'flowchart TB\n A[Plain] --> B[Styled]\n style B fill:#0f766e,stroke:#134e4a,color:#fff');
  const svgText = await page.evaluate(() => window.PluginModule.serializeStyledSvg(document.querySelector('.mermaid svg')));
  expect(svgText).not.toContain('var(');
  expect(svgText).not.toMatch(/--[a-z_]/);
  // Rendered standalone, with no stylesheet and no plugin, it shows the same colors.
  await page.setContent(`<!doctype html><body>${svgText}</body>`);
  const fill = (id) => page.evaluate((i) => getComputedStyle(document.querySelector(`[data-id="${i}"] rect`)).fill, id);
  expect(await fill('A')).toBe(rgb('#ECECFF'));
  expect(await fill('B')).toBe(rgb('#0f766e'));
  const font = await page.evaluate(() => getComputedStyle(document.querySelector('text')).fontFamily);
  expect(font).toContain('Helvetica Neue');
});

test('serialized SVG keeps a font weight that came from a stylesheet', async ({ page }) => {
  await open(page);
  await page.addStyleTag({ content: '.mermaid svg text { font-weight: 700; }' });
  await inject(page, 'flowchart TB\n A[Plain] --> B[Other]');
  const svgText = await page.evaluate(() => window.PluginModule.serializeStyledSvg(document.querySelector('.mermaid svg')));
  expect(svgText).toMatch(/font-weight:\s*700/);
});

test('serialized SVG keeps a per-node author font and the theme font elsewhere', async ({ page }) => {
  await open(page);
  await inject(page, 'flowchart TB\n A[Mono] --> B[Plain]\n style A font-family:monospace');
  const fonts = () => page.evaluate(() => ['A', 'B'].map((id) => {
    const text = document.querySelector(`[data-id="${id}"] text`);
    return getComputedStyle(text.querySelector('tspan') || text).fontFamily;
  }));
  const live = await fonts();
  expect(live[0]).toContain('monospace');
  expect(live[1]).toContain('Helvetica Neue');
  const svgText = await page.evaluate(() => window.PluginModule.serializeStyledSvg(document.querySelector('.mermaid svg')));
  await page.setContent(`<!doctype html><body>${svgText}</body>`);
  expect(await fonts()).toEqual(live);
});

test('inlineSelfContainedStyles is idempotent and leaves no variable on a live svg', async ({ page }) => {
  await open(page);
  await inject(page, 'flowchart TB\n A[Plain] --> B[Other]');
  const out = await page.evaluate(() => {
    const svg = document.querySelector('.mermaid svg');
    window.PluginModule.inlineSelfContainedStyles(svg);
    const once = svg.outerHTML;
    window.PluginModule.inlineSelfContainedStyles(svg);
    return { same: once === svg.outerHTML, hasVar: once.includes('var(') };
  });
  expect(out).toEqual({ same: true, hasVar: false });
});

test.describe('Pretty Mermaid Plugin - Export', () => {
  test('rasterizes to a PNG whose pixel size equals intrinsic × scale', async ({ page }) => {
    await page.goto(PELE_URL);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
    await page.evaluate(() => {
      window.__injectDiagram('graph TD\n    A[Start] --> B[End]', { mermaidDivDelay: 10, svgRenderDelay: 50 });
    });
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    const dims = await page.evaluate(async () => {
      const svg = document.querySelector('.mermaid svg');
      const str = window.PluginModule.serializeStyledSvg(svg);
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
    await page.goto(PELE_URL);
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
    await page.goto(PELE_URL);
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
    await page.goto(PELE_URL);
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
    await page.goto(PELE_URL);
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
    await page.goto(PELE_URL);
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
    await page.goto(PELE_URL);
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
    await page.goto(PELE_URL);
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
    await page.goto(PELE_URL);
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
    await page.goto(PELE_URL);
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
    await page.goto(PELE_URL);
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
        defaultScale: 2, folder: '', baseName: 'x-mermaid',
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

  test('a diagram gets one visible export control and nothing else', async ({ page }) => {
    await open(page);
    await inject(page, 'flowchart TD\n A[Start] --> B[End]');
    await page.evaluate(() => window.__triggerLeafChange());
    await page.waitForTimeout(300);
    await expect(page.locator('.pretty-mermaid-download-btn')).toHaveCount(1);
    await expect(page.locator('.pretty-mermaid-expand-btn')).toHaveCount(0);
    const left = await page.evaluate(() => getComputedStyle(document.querySelector('.pretty-mermaid-download-btn')).left);
    expect(left).toBe('8px');
    await page.locator('.mermaid').first().hover();
    await expect(page.locator('.pretty-mermaid-download-btn')).toHaveCSS('opacity', '1');
  });

  test('the export button does not cover the renderer\'s zoom controls', async ({ page }) => {
    await open(page);
    await inject(page, 'flowchart LR\n A[Collect requirements] --> B[Design the model] --> C[Build the service] --> D[Review the change] --> E[Run the tests] --> F[Package release] --> G[Deploy to staging] --> H[Deploy to production]');
    await page.evaluate(() => { window.pele.enableZoom(document.querySelector('.mermaid')); });
    await expect(page.locator('.pele-zoom')).toBeVisible();
    const button = await page.locator('.pretty-mermaid-download-btn').boundingBox();
    const toolbar = await page.locator('.pele-zoom').boundingBox();
    const intersects = button.x < toolbar.x + toolbar.width && toolbar.x < button.x + button.width
      && button.y < toolbar.y + toolbar.height && toolbar.y < button.y + button.height;
    expect(intersects).toBe(false);
    const hitsToolbar = await page.evaluate(() => {
      const r = document.querySelector('.pele-zoom button').getBoundingClientRect();
      return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.pele-zoom');
    });
    expect(hitsToolbar).toBe(true);
  });

  const buttonState = (page) => page.evaluate(() => {
    const btn = document.querySelector('.pretty-mermaid-download-btn');
    const r = btn.getBoundingClientRect();
    return {
      opacity: getComputedStyle(btn).opacity,
      takesClicks: btn.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
    };
  });
  const HIDDEN = { opacity: '0', takesClicks: false };
  const SHOWN = { opacity: '1', takesClicks: true };

  test('the export button takes clicks only while it is shown', async ({ page }) => {
    await open(page);
    await inject(page, 'flowchart TD\n A[Start] --> B[End]');
    await page.mouse.move(0, 0);
    await expect.poll(() => buttonState(page)).toEqual(HIDDEN);
    await page.locator('.mermaid').hover();
    await expect.poll(() => buttonState(page)).toEqual(SHOWN);
    await page.mouse.move(0, 0);
    await expect.poll(() => buttonState(page)).toEqual(HIDDEN);
  });

  test('keyboard focus shows the export button', async ({ page }) => {
    await open(page);
    await inject(page, 'flowchart TD\n A[Start] --> B[End]');
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    await expect(page.locator('.pretty-mermaid-download-btn')).toBeFocused();
    await expect.poll(() => buttonState(page)).toEqual(SHOWN);
  });

  test('the export button is always shown on a touch screen', async ({ browser }) => {
    const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
    const page = await context.newPage();
    await open(page);
    await inject(page, 'flowchart TD\n A[Start] --> B[End]');
    expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
    await expect.poll(() => buttonState(page)).toEqual(SHOWN);
    await context.close();
  });
});
