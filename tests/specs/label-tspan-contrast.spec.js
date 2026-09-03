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
 * Mirrors the real-world doc that surfaced the bug: a sequence diagram pinned to
 * Mermaid's `neutral` theme, which styles `.noteText > tspan { fill: #fff }` to
 * pair with its own dark note box. The plugin repaints the box pale yellow.
 */
const SEQUENCE_DIAGRAM = [
  "%%{init: {'theme':'neutral'}}%%",
  'sequenceDiagram',
  '    participant FE as Frontend',
  '    participant PG as API Gateway',
  '    FE->>PG: User login',
  '    Note over FE,PG: Gateway uses IdP public key / JWKS',
  '    loop Every 15 minutes',
  '        PG->>PG: Refresh JWKS cache',
  '    end',
  '    alt Token valid',
  '        PG-->>FE: 200 OK',
  '    else Token rejected',
  '        PG-->>FE: 401',
  '    end',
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
 * A `<tspan>` paints over whatever the parent `<text>` resolved to, so the two
 * disagreeing is the defect itself — the plugin only ever colors the parent.
 * `.actor` is excluded: that class selects the actor BOX and its label alike,
 * so the pair legitimately differs there.
 */
async function collectTspanMismatches(page) {
  return page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.pretty-mermaid-enhanced svg text').forEach((textEl) => {
      if (textEl.classList.contains('actor')) return;
      const parentFill = getComputedStyle(textEl).fill;
      textEl.querySelectorAll('tspan').forEach((tspan) => {
        const fill = getComputedStyle(tspan).fill;
        if (fill !== parentFill) {
          out.push({
            cls: textEl.getAttribute('class'),
            text: (tspan.textContent || '').trim(),
            parentFill,
            tspanFill: fill,
          });
        }
      });
    });
    return out;
  });
}

/** The colors a reader actually sees stacked on a sequence note. */
async function collectNoteColors(page) {
  return page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.pretty-mermaid-enhanced svg .noteText').forEach((textEl) => {
      const rect = textEl.ownerSVGElement.querySelector('rect.note, .note');
      if (!rect) return;
      const glyph = textEl.querySelector('tspan') || textEl;
      out.push({
        text: (textEl.textContent || '').trim(),
        textFill: getComputedStyle(glyph).fill,
        noteFill: getComputedStyle(rect).fill,
      });
    });
    return out;
  });
}

test.describe('label tspans inherit the plugin-applied text color', () => {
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

  for (const mode of ['theme-light', 'theme-dark']) {
    test.describe(mode, () => {
      test.beforeEach(async ({ page }) => {
        await page.goto('http://localhost:3002');
        await page.waitForLoadState('networkidle');
        await page.evaluate((m) => document.body.classList.add(m), mode);
        await page.evaluate(() => window.__initPlugin());
        await page.evaluate((code) => window.__injectDiagram(code), SEQUENCE_DIAGRAM);
        await page.waitForSelector('.pretty-mermaid-enhanced svg .noteText tspan');
        await page.waitForTimeout(400);
      });

      test.afterEach(async ({ page }) => {
        await page.evaluate(() => {
          window.__unloadPlugin();
          window.__clearDiagrams();
        });
      });

      test('no tspan overrides the color the plugin set on its parent text', async ({ page }) => {
        const mismatches = await collectTspanMismatches(page);
        expect(mismatches, JSON.stringify(mismatches, null, 2)).toEqual([]);
      });

      test('sequence note text stays readable against the note background', async ({ page }) => {
        const notes = await collectNoteColors(page);
        expect(notes.length).toBeGreaterThan(0);

        for (const note of notes) {
          const fg = parseRgb(note.textFill);
          const bg = parseRgb(note.noteFill);
          expect(fg, `unparseable text fill: ${note.textFill}`).not.toBeNull();
          expect(bg, `unparseable note fill: ${note.noteFill}`).not.toBeNull();

          const ratio = contrastRatio(fg, bg);
          expect(
            ratio,
            `"${note.text}" renders ${note.textFill} on ${note.noteFill} (${ratio.toFixed(2)}:1)`
          ).toBeGreaterThanOrEqual(4.5);
        }
      });
    });
  }
});
