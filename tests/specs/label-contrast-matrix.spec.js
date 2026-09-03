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
 * ONE invariant over the whole axis space, replacing the per-incident specs that
 * only ever re-checked what had already broken once.
 *
 * Every readability bug this plugin has shipped had the same shape: it repaints
 * half of a color pair Mermaid emits (box fill / label fill) and the other half
 * keeps the old theme's value. The axis that decides the other half is the
 * Mermaid theme the diagram author pinned — which no spec exercised before.
 *
 * So: every diagram type x every stock Mermaid theme x both plugin themes x both
 * Obsidian color schemes, asserting one thing — a reader can read the label.
 * A selector nobody enumerated cannot hide from this, because it names no
 * selectors; it measures the rendered result.
 */

/** WCAG AA for body text. Mermaid's own stock themes clear this comfortably. */
const MIN_RATIO = 4.5;

const MERMAID_THEMES = ['default', 'neutral', 'dark', 'forest', 'base'];
const PLUGIN_THEMES = ['classic', 'monochrome'];
const COLOR_SCHEMES = ['theme-light', 'theme-dark'];

/**
 * Mostly author-neutral fixtures — no style/classDef directives, so every color
 * on screen came from Mermaid's theme or from the plugin. Kept in sync with
 * user-style-detection.spec.js. The harness parses SVG with DOMParser
 * (XML-strict), so no <br/> in labels.
 *
 * The last fixture is the deliberate exception: it DOES carry classDef colors,
 * and the contrast guard skips author-styled elements on purpose. So its labels
 * are only readable if the plugin left the author's pair intact — which turns
 * this one fixture into an end-to-end check of user-style detection across all
 * twenty axes, not just the default theme classdef-contrast.spec.js covers.
 */
const DIAGRAMS = [
  {
    name: 'flowchart',
    code: 'flowchart TD\n    A[Start] --> B{Choice}\n    B -->|yes| C[Done]\n    B -->|no| D((Stop))',
  },
  {
    name: 'flowchart with subgraphs',
    code: 'flowchart TB\n    subgraph One\n      A[A]\n    end\n    subgraph Two\n      B[B]\n    end\n    A --> B',
  },
  {
    name: 'sequence',
    code: [
      'sequenceDiagram',
      '    actor U as User',
      '    participant S as Server',
      '    U->>S: request',
      '    S-->>U: response',
      '    Note over U,S: a note',
      '    loop every 15m',
      '        S->>S: refresh',
      '    end',
      '    alt ok',
      '        S-->>U: 200',
      '    else rejected',
      '        S-->>U: 401',
      '    end',
    ].join('\n'),
  },
  {
    name: 'class',
    code: 'classDiagram\n    class Animal {\n      +String name\n      +eat()\n    }\n    class Dog\n    Animal <|-- Dog',
  },
  { name: 'state', code: 'stateDiagram-v2\n    [*] --> Idle\n    Idle --> Running\n    Running --> [*]' },
  {
    name: 'gantt',
    code: 'gantt\n    title Plan\n    dateFormat YYYY-MM-DD\n    section Work\n    One :a1, 2026-01-01, 30d\n    Two :after a1, 20d',
  },
  { name: 'pie', code: 'pie title Share\n    "A" : 40\n    "B" : 60' },
  { name: 'er', code: 'erDiagram\n    CUSTOMER ||--o{ ORDER : places' },
  { name: 'journey', code: 'journey\n    title Day\n    section Morning\n      Wake: 3: Me\n      Eat: 4: Me' },
  { name: 'gitGraph', code: 'gitGraph\n    commit\n    branch dev\n    commit\n    checkout main\n    merge dev' },
  {
    name: 'flowchart with classDef',
    code: [
      'flowchart TB',
      '    CF[Cloudflare edge]',
      '    KONG[Kong API Gateway]',
      '    IDENT[Identity and Auth]',
      '    CF --> KONG --> IDENT',
      '    classDef edge fill:#b45309,stroke:#7c4a00,color:#fff',
      '    classDef plat fill:#1f7a3a,stroke:#0d4d22,color:#fff',
      '    class CF,KONG edge',
      '    class IDENT plat',
    ].join('\n'),
  },
];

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
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s]+([\d.]+))?/.exec(value || '');
  if (!m) return null;
  if (m[4] !== undefined && Number(m[4]) === 0) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * Deliberately NOT the plugin's own resolver. This is an oracle: it re-derives
 * "what is behind this glyph" from geometry alone, so a bug in the plugin's
 * backdrop logic cannot hide itself inside the assertion.
 */
const COLLECT_PAIRS = `(() => {
  const SHAPES = new Set(['rect', 'circle', 'ellipse', 'polygon', 'path']);
  const out = [];

  document.querySelectorAll('#reading-view .mermaid').forEach((container) => {
    const svg = container.querySelector(':scope > svg');
    if (!svg) return;
    const name = container.getAttribute('data-pm-fixture') || '?';

    // Every filled shape in this diagram, with its on-screen box.
    const shapes = [];
    svg.querySelectorAll('rect, circle, ellipse, polygon, path').forEach((el) => {
      if (!SHAPES.has(el.tagName.toLowerCase())) return;
      const fill = getComputedStyle(el).fill;
      if (!fill || fill === 'none') return;
      const box = el.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      shapes.push({ el, fill, box, area: box.width * box.height });
    });

    // Leaf glyph carriers: a <tspan> paints over its parent <text>, and an HTML
    // label paints inside its foreignObject, so measure whatever actually paints.
    const carriers = [];
    svg.querySelectorAll('text').forEach((textEl) => {
      const tspans = textEl.querySelectorAll('tspan');
      if (tspans.length) tspans.forEach((t) => carriers.push({ el: t, prop: 'fill' }));
      else carriers.push({ el: textEl, prop: 'fill' });
    });
    svg.querySelectorAll('foreignObject *').forEach((el) => {
      if (el.childElementCount > 0) return;
      carriers.push({ el, prop: 'color' });
    });

    carriers.forEach(({ el, prop }) => {
      const text = (el.textContent || '').trim();
      if (!text) return;
      const box = el.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;

      const fg = getComputedStyle(el)[prop];
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;

      // Innermost filled shape containing the glyph's center: the node rect wins
      // over the cluster rect that also contains it.
      let backdrop = null;
      for (const s of shapes) {
        if (s.el === el || s.el.contains(el)) continue;
        if (cx < s.box.left || cx > s.box.right || cy < s.box.top || cy > s.box.bottom) continue;
        if (!backdrop || s.area < backdrop.area) backdrop = s;
      }

      const bg = backdrop ? backdrop.fill : getComputedStyle(container).backgroundColor;
      out.push({ diagram: name, text: text.slice(0, 40), fg, bg, onShape: !!backdrop });
    });
  });

  return out;
})()`;

test.describe('every label stays readable across theme, diagram type and color scheme', () => {
  // One shared server + one shared bundle build on port 3002. Not serial: a
  // failing axis must not hide the state of the other nineteen.

  test.beforeAll(async () => {
    if (await isPortOpen(3002)) return;
    execFileSync('node', ['tests/e2e/build-test-bundle.mjs'], { cwd: process.cwd() });
    server = spawn('node', ['tests/e2e/test-server.js'], { cwd: process.cwd() });
    await new Promise((resolve) => setTimeout(resolve, 2000));
  });

  test.afterAll(async () => {
    if (server) server.kill();
  });

  for (const mermaidTheme of MERMAID_THEMES) {
    for (const pluginTheme of PLUGIN_THEMES) {
      for (const scheme of COLOR_SCHEMES) {
        test(`mermaid:${mermaidTheme} + plugin:${pluginTheme} + ${scheme}`, async ({ page }) => {
          await page.goto('http://localhost:3002');
          await page.waitForLoadState('networkidle');
          await page.evaluate((s) => document.body.classList.add(s), scheme);
          await page.evaluate((t) => window.__initPlugin({ theme: t }), pluginTheme);

          await page.evaluate(
            ({ diagrams, theme }) => {
              diagrams.forEach((d) => {
                window.__injectDiagram(`%%{init: {'theme':'${theme}'}}%%\n${d.code}`);
              });
              // Injection appends synchronously, so DOM order is fixture order.
              document.querySelectorAll('#reading-view .cm-preview-code-block').forEach((block, i) => {
                block.setAttribute('data-pm-fixture', diagrams[i].name);
              });
            },
            { diagrams: DIAGRAMS, theme: mermaidTheme }
          );

          // Tag the .mermaid containers once Obsidian's mock has created them.
          await page.waitForFunction(
            (n) => document.querySelectorAll('#reading-view .mermaid > svg').length === n,
            DIAGRAMS.length,
            { timeout: 15000 }
          );
          await page.evaluate(() => {
            document.querySelectorAll('#reading-view .cm-preview-code-block').forEach((block) => {
              const m = block.querySelector('.mermaid');
              if (m) m.setAttribute('data-pm-fixture', block.getAttribute('data-pm-fixture'));
            });
          });
          await page.waitForTimeout(500);

          const pairs = await page.evaluate(COLLECT_PAIRS);
          expect(pairs.length, 'no label was measured — the harness rendered nothing').toBeGreaterThan(20);

          const violations = [];
          for (const p of pairs) {
            const fg = parseRgb(p.fg);
            const bg = parseRgb(p.bg);
            // A transparent foreground or backdrop is not a contrast question.
            if (!fg || !bg) continue;
            const ratio = contrastRatio(fg, bg);
            if (ratio < MIN_RATIO) {
              violations.push(`${p.diagram}: "${p.text}" ${p.fg} on ${p.bg} = ${ratio.toFixed(2)}:1`);
            }
          }

          expect(violations, `${violations.length}/${pairs.length} labels unreadable:\n` + violations.join('\n')).toEqual([]);
        });
      }
    }
  }
});
