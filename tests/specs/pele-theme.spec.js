const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { rgb, open, inject, paint } = require('./pele-helpers');

const FLOW = 'flowchart TB\n subgraph SG[Group]\n A[Plain] --> B[Styled]\n end\n B --> C[Classed]\n style B fill:#0f766e,stroke:#134e4a,color:#fff\n classDef hot fill:#b45309,stroke:#7c4a00,color:#fff\n class C hot';
const PIE = 'pie title Share\n "One" : 40\n "Two" : 35\n "Three" : 25';

const THEMES = {
  classic: {
    light: { bg: '#ffffff', surface: '#ECECFF', border: '#9370DB', alt: '#ffffde', ink: '#333333', series: ['#9370DB', '#aaaa33', '#4CAF50', '#FF9800', '#E91E63', '#2196F3', '#FFC107', '#9C27B0'] },
    dark: { bg: '#1e1e2e', surface: '#2A2A4A', border: '#B39DDB', alt: '#3A3A20', ink: '#e0e0e0', series: ['#B39DDB', '#D4D466', '#66BB6A', '#FFB74D', '#F06292', '#64B5F6', '#FFD54F', '#CE93D8'] },
  },
  monochrome: {
    light: { bg: '#f9fafb', surface: '#ffffff', border: '#6b7280', alt: '#f3f4f6', ink: '#374151', series: ['#6b7280', '#4b5563', '#374151', '#6b7280', '#9ca3af', '#4b5563', '#374151', '#9ca3af'] },
    dark: { bg: '#1f2937', surface: '#374151', border: '#9ca3af', alt: '#3f4756', ink: '#f3f4f6', series: ['#9ca3af', '#d1d5db', '#e5e7eb', '#6b7280', '#9ca3af', '#d1d5db', '#e5e7eb', '#6b7280'] },
  },
};

const settings = (theme, enabled = true) => ({ enabled, theme, exportScale: 2, exportFolder: '' });
const clusterFill = (page) => page.evaluate(() => getComputedStyle(document.querySelector('.pele-cluster rect')).fill);
const edgeStroke = (page) => page.evaluate(() => getComputedStyle(document.querySelector('.pele-edge path:not(.pele-marker)')).stroke);

for (const theme of Object.keys(THEMES)) {
  for (const mode of ['light', 'dark']) {
    const want = THEMES[theme][mode];

    test(`${theme} ${mode}: default shapes take the theme table`, async ({ page }) => {
      await open(page, { settings: settings(theme), dark: mode === 'dark' });
      await inject(page, FLOW);
      const a = await paint(page, 'A');
      expect(a.fill).toBe(rgb(want.surface));
      expect(a.stroke).toBe(rgb(want.border));
      expect(a.text).toBe(rgb(want.ink));
      expect(a.font).toContain('Helvetica Neue');
      expect(await clusterFill(page)).toBe(rgb(want.alt));
      expect(await edgeStroke(page)).toBe(rgb(want.ink));
      const frame = await page.evaluate(() => getComputedStyle(document.querySelector('.pretty-mermaid-enhanced')).backgroundColor);
      expect(frame).toBe(rgb(want.bg));
    });

    test(`${theme} ${mode}: author colors are kept`, async ({ page }) => {
      await open(page, { settings: settings(theme), dark: mode === 'dark' });
      await inject(page, FLOW);
      expect(await paint(page, 'B')).toMatchObject({ fill: rgb('#0f766e'), stroke: rgb('#134e4a'), text: rgb('#ffffff') });
      expect(await paint(page, 'C')).toMatchObject({ fill: rgb('#b45309'), stroke: rgb('#7c4a00'), text: rgb('#ffffff') });
    });

    test(`${theme} ${mode}: pie slices use the theme series`, async ({ page }) => {
      await open(page, { settings: settings(theme), dark: mode === 'dark' });
      await inject(page, PIE);
      const fills = await page.evaluate(() => [...document.querySelectorAll('.pele-slice')].map((s) => getComputedStyle(s).fill));
      expect(fills.length).toBe(3);
      for (const f of fills) expect(want.series.map(rgb)).toContain(f);
    });
  }
}

test('disabled plugin leaves Obsidian\'s values', async ({ page }) => {
  await open(page, { settings: settings('classic', false) });
  await inject(page, FLOW);
  expect((await paint(page, 'A')).fill).toBe(rgb('#f6f6f6'));
  expect(await page.locator('.pretty-mermaid-enhanced').count()).toBe(0);
});

test('turning the plugin off restores Obsidian\'s values without a re-render', async ({ page }) => {
  await open(page, { settings: settings('classic') });
  await inject(page, FLOW);
  await page.evaluate(() => { document.querySelector('.mermaid svg').setAttribute('data-same', '1'); });
  await page.evaluate(() => window.__setSettings({ enabled: false }));
  await expect.poll(async () => (await paint(page, 'A')).fill).toBe(rgb('#f6f6f6'));
  expect(await page.locator('.pretty-mermaid-enhanced').count()).toBe(0);
  expect(await page.locator('.mermaid svg[data-same="1"]').count()).toBe(1);
});

test('changing the theme setting re-themes without a re-render', async ({ page }) => {
  await open(page, { settings: settings('classic') });
  await inject(page, FLOW);
  await page.evaluate(() => { document.querySelector('.mermaid svg').setAttribute('data-same', '1'); });
  await page.evaluate(() => window.__setSettings({ theme: 'monochrome' }));
  await expect.poll(async () => (await paint(page, 'A')).fill).toBe(rgb('#ffffff'));
  expect(await page.locator('.mermaid svg[data-same="1"]').count()).toBe(1);
});

test('mode switch re-themes without a re-render', async ({ page }) => {
  await open(page, { settings: settings('classic') });
  await inject(page, FLOW);
  await page.evaluate(() => { document.querySelector('.mermaid svg').setAttribute('data-same', '1'); });
  await page.evaluate(() => document.body.classList.add('theme-dark'));
  await expect.poll(async () => (await paint(page, 'A')).fill).toBe(rgb('#2A2A4A'));
  expect(await page.locator('.mermaid svg[data-same="1"]').count()).toBe(1);
});

test('theme survives a snippet on .mermaid', async ({ page }) => {
  await open(page, { settings: settings('classic') });
  await page.addStyleTag({ content: '.mermaid { --mermaid-surface: #123456; }' });
  await inject(page, FLOW);
  expect((await paint(page, 'A')).fill).toBe(rgb('#ECECFF'));
});

test('dark mode: a theme\'s inversion filter on the diagram svg is cancelled', async ({ page }) => {
  await open(page, { settings: settings('classic'), dark: true });
  await page.addStyleTag({ content: '.theme-dark .mermaid > svg { filter: invert(100%) hue-rotate(180deg); }' });
  await inject(page, FLOW);
  const filter = await page.evaluate(() => getComputedStyle(document.querySelector('.pretty-mermaid-enhanced > svg')).filter);
  expect(filter).toBe('none');
});

test('container without svg is left alone', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, { settings: settings('classic') });
  await page.evaluate(() => window.__injectEmptyContainer());
  await page.waitForTimeout(400);
  expect(await page.locator('.pretty-mermaid-enhanced').count()).toBe(0);
  expect(await page.locator('.pretty-mermaid-download-btn').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('src names no renderer markup', () => {
  const dir = path.resolve(__dirname, '..', '..', 'src');
  const banned = /pele-|\.nodeLabel|\.cluster|\.node\b|\.actor|foreignObject|data-pm-user-/;
  for (const file of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    expect(banned.test(text), `${file} names renderer markup`).toBe(false);
  }
});
