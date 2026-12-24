const { test, expect } = require('@playwright/test');
const { rgb, open, inject, paint } = require('./pele-helpers');

// Pele itself picks the label color on author fills.
// D: mid-tone author fill where Pele's pick is unreadable.
// L: dark author fill with a deliberately low-contrast author text color.
// Y: pale author fill where Pele's pick is readable.
// P: default node, readable as themed.
const CODE = 'flowchart TB\n D[Dark] --> L[Low]\n L --> Y[Pale]\n Y --> P[Plain]\n style D fill:#808080,stroke:#111827\n style L fill:#1f2937,stroke:#111827,color:#4b5563\n style Y fill:#fef3c7,stroke:#92400e';
const settings = { enabled: true, theme: 'classic', exportScale: 2, exportFolder: '' };
const fixed = (page, id) => page.evaluate((i) => document.querySelector(`.pele-node[data-id="${i}"] [data-pm-contrast-fixed]`) !== null, id);
const setDark = (page, on) => page.evaluate((v) => document.body.classList.toggle('theme-dark', v), on);

test('a label on an author fill with no author text color is repaired', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  expect((await paint(page, 'D')).text).toBe(rgb('#000000'));
  expect(await fixed(page, 'D')).toBe(true);
});

test('an author text color is never repainted', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  expect((await paint(page, 'L')).text).toBe(rgb('#4b5563'));
  expect(await fixed(page, 'L')).toBe(false);
});

test('a readable label is not touched', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  expect((await paint(page, 'P')).text).toBe(rgb('#333333'));
  expect(await fixed(page, 'P')).toBe(false);
  expect(await fixed(page, 'Y')).toBe(false);
  expect((await paint(page, 'Y')).text).toBe(rgb('#1f1f1f'));
});

test('a repair survives re-grading on a mode switch', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  const same = async () => {
    expect(await fixed(page, 'D')).toBe(true);
    expect((await paint(page, 'D')).text).toBe(rgb('#000000'));
    expect((await paint(page, 'L')).text).toBe(rgb('#4b5563'));
    expect(await fixed(page, 'L')).toBe(false);
    expect(await fixed(page, 'Y')).toBe(false);
  };
  await setDark(page, true);
  await expect.poll(async () => (await paint(page, 'P')).fill).toBe(rgb('#2A2A4A'));
  await same();
  await setDark(page, false);
  await expect.poll(async () => (await paint(page, 'P')).fill).toBe(rgb('#ECECFF'));
  await same();
});

test('turning the plugin off removes the repairs', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  expect(await fixed(page, 'D')).toBe(true);
  await page.evaluate(() => window.__setSettings({ enabled: false }));
  await expect.poll(() => fixed(page, 'D')).toBe(false);
  expect((await paint(page, 'D')).text).toBe(rgb('#1f1f1f'));
});

test('unloading the plugin removes the repairs', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  await page.evaluate(() => window.__unloadPlugin());
  await expect.poll(() => fixed(page, 'D')).toBe(false);
  expect((await paint(page, 'D')).text).toBe(rgb('#1f1f1f'));
});

// Readability across diagram types, graded by an oracle that shares no code with
// src/contrast.ts: the browser's own hit-testing finds what is painted under each glyph.
const TYPES = {
  flowchart: 'flowchart TB\n subgraph SG[Group]\n A[One] -->|label| B[Two]\n end\n B --> C{Choice}',
  sequence: 'sequenceDiagram\n participant A\n participant B\n A->>B: request\n Note over A,B: a note\n B-->>A: reply',
  class: 'classDiagram\n class Animal {\n +String name\n +eat()\n }\n Animal <|-- Dog',
  state: 'stateDiagram-v2\n [*] --> Idle\n Idle --> Busy : start\n Busy --> [*]',
  gantt: 'gantt\n title Plan\n section One\n Done task :done, a1, 2026-01-01, 3d\n Active task :active, a2, after a1, 3d\n Critical task :crit, a3, after a2, 2d',
  pie: 'pie title Share\n "One" : 40\n "Two" : 35\n "Three" : 25',
  er: 'erDiagram\n CUSTOMER ||--o{ ORDER : places\n CUSTOMER {\n string name\n }',
  mindmap: 'mindmap\n root((Root))\n  Branch one\n  Branch two',
};

async function unreadable(page) {
  return page.evaluate(() => {
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const p = m[1].split(',').map(Number); return p.length > 3 && p[3] === 0 ? null : p.slice(0, 3); };
    const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const frame = document.querySelector('.pretty-mermaid-enhanced');
    const bad = [];
    for (const text of frame.querySelectorAll('svg text')) {
      const carriers = text.querySelectorAll('tspan').length ? [...text.querySelectorAll('tspan')] : [text];
      for (const el of carriers) {
        if (!el.textContent.trim()) continue;
        el.scrollIntoView({ block: 'center' });
        const box = el.getBoundingClientRect();
        const fg = parse(getComputedStyle(el).fill);
        if (!fg || box.width === 0) continue;
        let bg = parse(getComputedStyle(frame).backgroundColor);
        for (const under of document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2)) {
          if (!frame.contains(under) || under.closest('text') || under.tagName === 'svg' || under.tagName === 'g') continue;
          const fill = under instanceof SVGElement ? parse(getComputedStyle(under).fill) : null;
          if (fill) { bg = fill; break; }
        }
        const r = ratio(fg, bg);
        if (r < 4.5) bad.push(`${el.textContent.trim()}: ${r.toFixed(2)}`);
      }
    }
    return bad;
  });
}

for (const theme of ['classic', 'monochrome']) {
  for (const dark of [false, true]) {
    for (const [name, code] of Object.entries(TYPES)) {
      test(`readable labels: ${name}, ${theme}, ${dark ? 'dark' : 'light'}`, async ({ page }) => {
        await open(page, { settings: { ...settings, theme }, dark });
        await inject(page, code);
        expect(await unreadable(page)).toEqual([]);
      });
    }
  }
}
