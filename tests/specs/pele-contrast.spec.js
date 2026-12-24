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

// The renderer writes percentages in the background color: white on the light slice is
// unreadable, the dark background color on the dark slice is not.
test('a repair disappears and comes back with the light/dark mode', async ({ page }) => {
  await open(page, { settings });
  await inject(page, TYPES.pie);
  const label = async () => (await gradeLabels(page)).find((l) => l.label === '40%');
  const light = { fixed: true, color: rgb('#000000') };
  expect(await label()).toMatchObject(light);
  await setDark(page, true);
  await expect.poll(label).toMatchObject({ fixed: false, color: rgb('#1e1e2e') });
  expect((await label()).ratio).toBeGreaterThan(4.5);
  await setDark(page, false);
  await expect.poll(label).toMatchObject(light);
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

// Readability across diagram types, graded on what the browser painted: a screenshot
// gives the background under each label, so translucent fills, stacking and curved
// shapes count as a reader sees them. Nothing is re-derived from the svg.
const TYPES = {
  flowchart: 'flowchart TB\n subgraph SG[Group]\n A[One] -->|label| B[Two]\n end\n B --> C{Choice}',
  sequence: 'sequenceDiagram\n participant A\n participant B\n A->>B: request\n Note over A,B: a note\n B-->>A: reply',
  class: 'classDiagram\n class Animal {\n +String name\n +eat()\n }\n Animal <|-- Dog',
  state: 'stateDiagram-v2\n [*] --> Idle\n Idle --> Busy : start\n Busy --> [*]',
  gantt: 'gantt\n title Plan\n section One\n Done task :done, a1, 2026-01-01, 3d\n Active task :active, a2, after a1, 3d\n Critical task :crit, a3, after a2, 2d',
  pie: 'pie title Share\n "One" : 40\n "Two" : 35\n "Three" : 25',
  er: 'erDiagram\n CUSTOMER ||--o{ ORDER : places\n CUSTOMER {\n string name\n }',
  mindmap: 'mindmap\n root((Root))\n  Branch one\n  Branch two',
  // Branches with children are drawn as translucent shapes; leaf-only branches have none.
  mindmapNested: 'mindmap\n root((Root))\n  Branch one\n   Leaf a\n   [Square]\n  Branch two\n   Leaf b',
  timeline: 'timeline\n title History\n 2002 : LinkedIn\n 2004 : Facebook : Google\n 2005 : YouTube',
};

/** Each label's color, the most frequent pixel color in its box, and their contrast ratio. */
async function gradeLabels(page) {
  await page.mouse.move(0, 0);
  const png = (await page.screenshot({ fullPage: true })).toString('base64');
  return page.evaluate(async (b64) => {
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (x, y) => { const [hi, lo] = [lum(x), lum(y)].sort((m, n) => n - m); return (hi + 0.05) / (lo + 0.05); };
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const labels = [...document.querySelectorAll('.pretty-mermaid-enhanced > svg text')]
      .flatMap((t) => (t.querySelector('tspan') ? [...t.querySelectorAll('tspan')] : [t]))
      .filter((el) => el.textContent.trim());
    return labels.map((el) => {
      const box = el.getBoundingClientRect();
      const { data } = ctx.getImageData(
        Math.floor(box.left + window.scrollX), Math.floor(box.top + window.scrollY),
        Math.max(1, Math.ceil(box.width)), Math.max(1, Math.ceil(box.height)));
      const seen = new Map();
      for (let i = 0; i < data.length; i += 4) {
        const key = `${data[i]},${data[i + 1]},${data[i + 2]}`;
        seen.set(key, (seen.get(key) || 0) + 1);
      }
      const background = [...seen].sort((x, y) => y[1] - x[1])[0][0];
      const color = getComputedStyle(el).fill;
      return {
        label: el.textContent.trim(),
        color,
        background,
        fixed: el.hasAttribute('data-pm-contrast-fixed'),
        ratio: ratio(color.match(/[\d.]+/g).slice(0, 3).map(Number), background.split(',').map(Number)),
      };
    });
  }, png);
}

async function unreadable(page) {
  const labels = await gradeLabels(page);
  expect(labels.length).toBeGreaterThan(0);
  return labels.filter((l) => l.ratio < 4.5).map((l) => `${l.label}: ${l.ratio.toFixed(2)}`);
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

// A shape can be faint because of its own color, its fill-opacity, or a group around it.
for (const [name, shape] of Object.entries({
  'an alpha fill': '<rect width="200" height="60" fill="rgba(0, 0, 0, 0.1)"/>',
  'fill-opacity': '<rect width="200" height="60" fill="#000" fill-opacity="0.1"/>',
  'opacity on an ancestor group': '<g opacity="0.1"><g><rect width="200" height="60" fill="#000"/></g></g>',
})) {
  test(`a readable label on a shape made faint by ${name} is not touched`, async ({ page }) => {
    await open(page, { settings });
    await inject(page, CODE);
    await page.evaluate((markup) => {
      document.querySelector('.mermaid > svg').innerHTML = `${markup}<text x="20" y="35" fill="#333333">Faint</text>`;
      window.__triggerLeafChange();
    }, shape);
    await page.waitForTimeout(400);
    const [label] = await gradeLabels(page);
    expect(label.fixed).toBe(false);
    expect(label.ratio).toBeGreaterThan(4.5);
  });
}
