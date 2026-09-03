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

/**
 * A canary on the ONE undocumented Mermaid behavior the plugin bets on.
 *
 * markUserStyledElements() tells an author's `style` / `classDef` colors apart
 * from Mermaid's own inline defaults by priority alone: Mermaid marks author
 * directives `!important` so they beat its theme stylesheet, and writes its own
 * defaults (`stroke` on g.actor-man, `fill: none` on .messageLine0) plain.
 * Presence of an inline value proves nothing; only the priority does.
 *
 * Nothing in Mermaid's docs promises that. If an upgrade drops the
 * `!important`, every diagram silently loses its palette (detection tags
 * everything) or every author color gets overpainted (detection tags nothing) —
 * the plugin has already had this pass deleted once over exactly that.
 *
 * So this spec renders Mermaid WITHOUT the plugin and asserts the contract
 * directly. It failing means Mermaid changed, not that the plugin broke — which
 * is the whole point of keeping it separate from user-style-detection.spec.js.
 */

const MERMAID_THEMES = ['default', 'neutral', 'dark', 'forest', 'base'];

const CLASSDEF = [
  'flowchart TB',
  '    CF[Cloudflare edge]',
  '    KONG[Kong API Gateway]',
  '    CF --> KONG',
  '    classDef edge fill:#b45309,stroke:#7c4a00,color:#fff',
  '    class CF,KONG edge',
].join('\n');

const STYLE = [
  'flowchart TB',
  '    A[Alpha] --> B[Beta]',
  '    style A fill:#0b5394,stroke:#03396c,color:#ffffff',
].join('\n');

const UNSTYLED = 'flowchart TB\n    A[Alpha] --> B[Beta]';

/** Inline declarations Mermaid wrote at `!important` priority, by property. */
const IMPORTANT_INLINE = `(() => {
  const found = { fill: 0, stroke: 0, color: 0 };
  document.querySelectorAll('#reading-view .mermaid > svg [style]').forEach((el) => {
    const style = el.style;
    ['fill', 'stroke', 'color'].forEach((prop) => {
      if (style.getPropertyPriority(prop) === 'important') found[prop] += 1;
    });
  });
  return found;
})()`;

async function render(page, code) {
  await page.evaluate(() => window.__clearDiagrams());
  await page.evaluate((c) => window.__injectDiagram(c), code);
  await page.waitForSelector('#reading-view .mermaid > svg', { timeout: 10000 });
  await page.waitForTimeout(200);
}

test.describe('Mermaid still marks author directives !important', () => {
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
    // Deliberately no __initPlugin(): this measures Mermaid, not the plugin.
  });

  for (const theme of MERMAID_THEMES) {
    test(`classDef and style write !important inline (mermaid:${theme})`, async ({ page }) => {
      await render(page, `%%{init: {'theme':'${theme}'}}%%\n${CLASSDEF}`);
      const classDef = await page.evaluate(IMPORTANT_INLINE);
      expect(classDef.fill, 'classDef fill lost its !important').toBeGreaterThan(0);
      expect(classDef.stroke, 'classDef stroke lost its !important').toBeGreaterThan(0);
      expect(classDef.color, 'classDef label color lost its !important').toBeGreaterThan(0);

      await render(page, `%%{init: {'theme':'${theme}'}}%%\n${STYLE}`);
      const style = await page.evaluate(IMPORTANT_INLINE);
      expect(style.fill, 'style directive fill lost its !important').toBeGreaterThan(0);
      expect(style.stroke, 'style directive stroke lost its !important').toBeGreaterThan(0);
      expect(style.color, 'style directive label color lost its !important').toBeGreaterThan(0);
    });

    test(`Mermaid's own defaults stay plain (mermaid:${theme})`, async ({ page }) => {
      await render(page, `%%{init: {'theme':'${theme}'}}%%\n${UNSTYLED}`);
      const plain = await page.evaluate(IMPORTANT_INLINE);
      // The other half of the bet: if Mermaid ever promotes its defaults to
      // !important, detection tags every diagram and the palette silently dies.
      expect(plain, 'Mermaid promoted its own defaults to !important').toEqual({ fill: 0, stroke: 0, color: 0 });
    });
  }
});
