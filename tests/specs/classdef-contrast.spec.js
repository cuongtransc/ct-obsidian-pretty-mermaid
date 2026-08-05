const { test, expect } = require('@playwright/test');
const { spawn, execFileSync } = require('child_process');
const net = require('net');

let server;

/** The e2e harness pins port 3002; reuse a server another spec file already started. */
function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.on('connect', () => { socket.destroy(); resolve(true); });
    socket.on('error', () => resolve(false));
    socket.setTimeout(500, () => { socket.destroy(); resolve(false); });
  });
}

// Mirrors the classDef usage in real-world docs: dark fill + white label text.
const CLASSDEF_DIAGRAM = [
  'flowchart TB',
  '    USER([Flutter FE])',
  '    CF[/Cloudflare edge/]',
  '    KONG[/Kong API Gateway/]',
  '    IDENT[Identity / Auth / KYC]',
  '    WALLET[Wallet Service]',
  '    USER --> CF --> KONG',
  '    KONG --> IDENT',
  '    KONG --> WALLET',
  '    classDef edge fill:#b45309,stroke:#7c4a00,color:#fff',
  '    classDef plat fill:#1f7a3a,stroke:#0d4d22,color:#fff',
  '    class CF,KONG edge',
  '    class IDENT,WALLET plat',
].join('\n');

const STYLE_DIAGRAM = [
  'flowchart TB',
  '    A[Alpha] --> B[Beta]',
  '    style A fill:#0b5394,stroke:#03396c,color:#ffffff',
].join('\n');

function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance([r, g, b]) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

function parseRgb(value) {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(value || '');
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * Collect, for every flowchart node, the resolved label text color and the
 * resolved shape fill — exactly the two colors the reader sees stacked.
 */
async function collectNodeColorPairs(page) {
  return page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.pretty-mermaid-enhanced .node').forEach((node) => {
      const shape = node.querySelector('rect, polygon, circle, ellipse, path');
      const labelEl =
        node.querySelector('.nodeLabel') ||
        node.querySelector('foreignObject span') ||
        node.querySelector('.label');
      if (!shape || !labelEl) return;
      const shapeStyle = getComputedStyle(shape);
      const labelStyle = getComputedStyle(labelEl);
      out.push({
        id: node.id,
        classes: node.getAttribute('class'),
        fill: shapeStyle.fill,
        textColor: labelStyle.color,
        textFill: labelStyle.fill,
        text: (labelEl.textContent || '').trim(),
      });
    });
    return out;
  });
}

test.describe('classDef / style directives keep readable text contrast', () => {
  // One shared server + one shared bundle build on port 3002.
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    if (await isPortOpen(3002)) return;
    execFileSync('node', ['tests/e2e/build-test-bundle.mjs'], { cwd: process.cwd() });
    server = spawn('node', ['tests/e2e/test-server.js'], { cwd: process.cwd() });
    await new Promise((resolve) => setTimeout(resolve, 2000));
  });

  test.afterAll(async () => {
    if (server) server.kill();
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
  });

  test.afterEach(async ({ page }) => {
    await page.evaluate(() => {
      window.__unloadPlugin();
      window.__clearDiagrams();
    });
  });

  test('classDef nodes keep their user fill so white label text stays readable', async ({ page }) => {
    await page.evaluate((code) => window.__injectDiagram(code), CLASSDEF_DIAGRAM);
    await page.waitForSelector('.pretty-mermaid-enhanced .node', { state: 'attached', timeout: 5000 });
    await page.waitForTimeout(300);

    const pairs = await collectNodeColorPairs(page);
    expect(pairs.length).toBeGreaterThan(0);

    const unreadable = pairs
      .map((p) => {
        const fg = parseRgb(p.textColor) || parseRgb(p.textFill);
        const bg = parseRgb(p.fill);
        if (!fg || !bg) return null;
        return { ...p, ratio: contrastRatio(fg, bg) };
      })
      .filter((p) => p && p.ratio < 4.5);

    expect(unreadable, JSON.stringify(unreadable, null, 2)).toEqual([]);
  });

  test('style directive nodes keep their user fill so white label text stays readable', async ({ page }) => {
    await page.evaluate((code) => window.__injectDiagram(code), STYLE_DIAGRAM);
    await page.waitForSelector('.pretty-mermaid-enhanced .node', { state: 'attached', timeout: 5000 });
    await page.waitForTimeout(300);

    const pairs = await collectNodeColorPairs(page);
    const alpha = pairs.find((p) => p.text === 'Alpha');
    expect(alpha, JSON.stringify(pairs, null, 2)).toBeTruthy();

    const fg = parseRgb(alpha.textColor) || parseRgb(alpha.textFill);
    const bg = parseRgb(alpha.fill);
    expect(contrastRatio(fg, bg), JSON.stringify(alpha, null, 2)).toBeGreaterThanOrEqual(4.5);
  });

  // The doc that surfaced this bug puts classDef'd nodes inside subgraphs. The
  // author styled the nodes, not the subgraphs, so the clusters must still get
  // palette backgrounds — a mark must not propagate from a node to its cluster.
  //
  // Forward guard, not a live regression: this Mermaid version renders .cluster and
  // .node as siblings, so a containment-based promotion happens to pass here too.
  // It stops passing the moment Mermaid nests nodes inside their cluster group.
  test('a styled node inside a subgraph does not un-style the subgraph', async ({ page }) => {
    const diagram = [
      'flowchart TB',
      '    subgraph SG[Group]',
      '      A[Styled]',
      '      B[Plain]',
      '    end',
      '    A --> B',
      '    classDef plat fill:#1f7a3a,stroke:#0d4d22,color:#fff',
      '    class A plat',
    ].join('\n');

    await page.evaluate((code) => window.__injectDiagram(code), diagram);
    await page.waitForSelector('.pretty-mermaid-enhanced .cluster', { state: 'attached', timeout: 5000 });
    await page.waitForTimeout(300);

    const result = await page.evaluate(() => {
      const cluster = document.querySelector('.pretty-mermaid-enhanced .cluster rect');
      return {
        clusterPainted: Boolean(cluster && cluster.style.fill && cluster.style.stroke),
        clusterTagged: Boolean(cluster && cluster.closest('[data-pm-user-styled]')),
      };
    });

    expect(result.clusterTagged, 'cluster wrongly inherited the node mark').toBe(false);
    expect(result.clusterPainted, 'cluster lost its palette background').toBe(true);
  });

  test('classDef contrast also holds in dark mode', async ({ page }) => {
    await page.evaluate(() => document.body.classList.add('theme-dark'));
    await page.evaluate((code) => window.__injectDiagram(code), CLASSDEF_DIAGRAM);
    await page.waitForSelector('.pretty-mermaid-enhanced .node', { state: 'attached', timeout: 5000 });
    await page.waitForTimeout(300);

    const pairs = await collectNodeColorPairs(page);
    expect(pairs.length).toBeGreaterThan(0);

    const unreadable = pairs
      .map((p) => {
        const fg = parseRgb(p.textColor) || parseRgb(p.textFill);
        const bg = parseRgb(p.fill);
        if (!fg || !bg) return null;
        return { ...p, ratio: contrastRatio(fg, bg) };
      })
      .filter((p) => p && p.ratio < 4.5);

    expect(unreadable, JSON.stringify(unreadable, null, 2)).toEqual([]);
    await page.evaluate(() => document.body.classList.remove('theme-dark'));
  });

  // Guards the detection pass against reading the plugin's OWN inline fills as
  // author styles on a re-run: that would tag every node after first paint and
  // freeze the palette, so a dark-mode switch would never recolor anything.
  test('unstyled nodes still repaint on dark-mode refresh after first paint', async ({ page }) => {
    await page.evaluate((code) => window.__injectDiagram(code), 'flowchart TB\n    A[One] --> B[Two]');
    await page.waitForSelector('.pretty-mermaid-enhanced .node', { state: 'attached', timeout: 5000 });
    await page.waitForTimeout(300);

    const lightFills = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.pretty-mermaid-enhanced .node rect')).map((r) => r.style.fill)
    );
    expect(lightFills.length).toBeGreaterThan(0);

    // Flipping the body class is what Obsidian does; the plugin's theme observer refreshes.
    await page.evaluate(() => document.body.classList.add('theme-dark'));
    await page.waitForTimeout(600);

    const darkFills = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.pretty-mermaid-enhanced .node rect')).map((r) => r.style.fill)
    );

    expect(darkFills, `light=${lightFills} dark=${darkFills}`).not.toEqual(lightFills);
    await page.evaluate(() => document.body.classList.remove('theme-dark'));
  });
});
