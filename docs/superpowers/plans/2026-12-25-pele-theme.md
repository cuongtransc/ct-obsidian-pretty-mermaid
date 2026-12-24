# Pele Theme (v2.0.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The plugin themes Obsidian 1.15+ diagrams (drawn by Pele) through Obsidian's `--mermaid-*` CSS variables, and its tests render with Pele.

**Architecture:** A theme is a table of `--mermaid-*` values written as one CSS rule on the diagram container (`.mermaid.pretty-mermaid-<theme>`). The plugin stops painting SVG elements; the renderer keeps author colors by itself. Export resolves every `var(...)` to a concrete value so a saved file does not depend on Obsidian.

**Tech Stack:** TypeScript 7, esbuild, Playwright (Chromium), npm `pele` 1.13.0 (dev dependency, tests only).

**Spec:** `docs/superpowers/specs/2026-12-25-pele-theme-design.md`

## Global Constraints

- Working directory for every command: the repo's worktree `.worktrees/feat-pele-theme`, branch `feat/pele-theme`. Never commit on `main`.
- Dependencies are added only with `ct deps add npm <name>@<version> --dev` (it applies the package-age rule and runs `osv-scanner`). Never `npm install <pkg>`, never `npx` a package the project lacks. `pele` is pinned to exactly `1.13.0`.
- Playwright binary: `./node_modules/.bin/playwright test --config tests/playwright.config.ts <spec> --workers=1`. Run only the spec the step names; `mise run ci:fast` (typecheck) before each commit; the whole suite runs once, in Task 6.
- No string containing `pele-` (a Pele class name) and no Mermaid.js selector (`.node`, `.cluster`, `.nodeLabel`, `.actor`, `foreignObject`) may appear under `src/`. Pele class names are allowed under `tests/` only. Task 4 adds the test that pins this (`src/export.ts` is the last file to lose them).
- The harness page for every new or rewritten spec is `http://localhost:3002/pele`. Specs import `PELE_URL` and the helpers from `tests/specs/pele-helpers.js` (Task 1); no spec repeats that setup.
- Colors in assertions are compared as computed `rgb(r, g, b)` strings through the helper `rgb('#RRGGBB')`.
- Theme rule selector, exactly: `.mermaid.pretty-mermaid-classic` / `.mermaid.pretty-mermaid-monochrome`. Style element id stays `pretty-mermaid-theme-<theme>`.
- Commits: conventional prefix, no AI attribution lines, `git commit` in the foreground, never `--no-verify`.
- Checks that judge every task: `.github/workflows/ci.yml` (typecheck, build, Playwright on the pull request); `mise.toml` `ci:fast` and `ci`; `tsconfig.json` (TypeScript 7 strict defaults); `ct deps add` (package age, `osv-scanner`); the pre-push `ct-leak-guard` (committer identity); `.github/workflows/release.yml` (tag must equal `manifest.json` version).

## Pele 1.13.0 markup the tests rely on

Measured on 2026-12-25 by rendering flowchart, sequence, pie, mindmap and gantt with the Pele file Obsidian 1.16.2 ships:

- No `<style>` element and no `foreignObject` in any of the five; the root carries `xmlns` and a `viewBox`.
- Colors arrive as presentation attributes (`fill="var(--_s)"`, `fill="var(--pele-series-1,#4c78a8)"`, `font-weight="var(--_tw)"`) or are inherited from the root's inline `style`; a default shape's only inline declaration is `rx:var(--_r)`. Author colors are plain inline declarations (`fill:#b45309;stroke:#7c4a00;`, label `fill:#fff;`).
- Labels are `<text>`; a multi-line label and a title hold `<tspan>` children.
- Flowchart edge: `<g class="pele-edge"><path d=…/><path class="pele-marker"/></g>`. Mindmap edge: `<path class="pele-edge">`. Pie slice: `<path class="pele-slice" data-id="One">`. Cluster: `<g class="pele-cluster"><rect fill="var(--_a)" fill-opacity="0.5"/><text class="pele-cluster-label" fill="var(--_m)">`. Sequence note: `<g class="pele-note"><rect/><text class="pele-label">`.

## Review Focus

1. A community theme or snippet sets `--mermaid-surface` on `.mermaid`: the plugin's theme still wins. Test in Task 2 (`theme survives a snippet on .mermaid`).
2. A diagram type with a color series (pie): slices take the theme's `--mermaid-color-N`, not Obsidian's. Test in Task 2 (`pie slices use the theme series`).
3. A `.mermaid` container whose diagram failed to render (no `svg`): the plugin adds no class, no button and throws nothing. Test in Task 2 (`container without svg is left alone`).
4. Export of a value with a nested fallback or an undefined variable (`var(--a, var(--b, #fff))`): the file holds the fallback, never `var(`. Test in Task 4 (`resolveCssVars`).
5. Switching Obsidian between light and dark while a diagram is on screen: colors follow without a re-render, and a repaired label is re-graded. Tests in Task 2 (`mode switch`) and Task 3 (`repair is redone after a mode switch`).

---

### Task 1: Test harness renders with Pele

**Files:**
- Modify: `package.json`, `package-lock.json` (through `ct deps add`), `tests/e2e/build-test-bundle.mjs`, `tests/e2e/test-server.js`, `.gitignore`
- Create: `tests/e2e/pele-page.html`, `tests/e2e/obsidian-mermaid-vars.css`, `tests/specs/pele-helpers.js`, `tests/specs/pele-contract.spec.js`

**Interfaces:**
- Produces: route `GET /pele` (the page), `GET /pele-bundle.js`, `GET /obsidian-mermaid-vars.css`; page globals `window.pele.render(code) -> { svg: string }`, `window.__initPlugin(settings?)`, `window.__injectDiagram(code, opts?)`, `window.__injectPreExistingDiagram(code, delay?)`, `window.__injectEmptyContainer()`, `window.__setSettings(partial)`, `window.__triggerLeafChange()`, `window.__unloadPlugin()`, `window.__clearDiagrams()`, `window.PluginModule` (unchanged from the existing page).
- Produces: `tests/specs/pele-helpers.js` exporting `PELE_URL`, `rgb(hex)`, `open(page, {settings, dark})`, `inject(page, code)`, `paint(page, dataId)`.

- [ ] **Step 1: Add the dependency**

Run: `ct deps add npm pele@1.13.0 --dev`
Expected: exit 0; `package.json` devDependencies holds `"pele": "1.13.0"` (edit the range to the exact version if it wrote `^1.13.0`, then `npm install --package-lock-only --ignore-scripts`).

Then read `node_modules/pele/dist/index.d.ts` and confirm it exports a function `render`. If it does not, stop and report the exported names; do not guess a different entry.

- [ ] **Step 2: Write the fixture stylesheet `tests/e2e/obsidian-mermaid-vars.css`**

Exact content (the first rule is copied from Obsidian 1.16.2 `app.css`; the second holds stand-in values for Obsidian's theme, which the harness does not have):

```css
/* Mapping rule copied from Obsidian 1.16.2 app.css (selector `body, .mermaid`). */
body, .mermaid {
  --pele-bg: var(--mermaid-background);
  --pele-fg: var(--mermaid-text-color);
  --pele-muted: var(--mermaid-muted-color);
  --pele-line: var(--mermaid-line-color);
  --pele-surface: var(--mermaid-surface);
  --pele-surface-alt: var(--mermaid-surface-alt);
  --pele-border: var(--mermaid-border-color);
  --pele-accent: var(--mermaid-accent);
  --pele-critical: var(--mermaid-critical);
  --pele-error: var(--mermaid-error);
  --pele-font: var(--font-mermaid);
  --pele-font-mono: var(--font-monospace);
  --pele-radius: var(--mermaid-radius);
  --pele-title-weight: var(--mermaid-title-weight);
  --pele-heading-weight: var(--mermaid-heading-weight);
  --pele-bold-weight: var(--mermaid-bold-weight);
  --pele-series-1: var(--mermaid-color-1);
  --pele-series-2: var(--mermaid-color-2);
  --pele-series-3: var(--mermaid-color-3);
  --pele-series-4: var(--mermaid-color-4);
  --pele-series-5: var(--mermaid-color-5);
  --pele-series-6: var(--mermaid-color-6);
  --pele-series-7: var(--mermaid-color-7);
  --pele-series-8: var(--mermaid-color-8);
}

/* Stand-ins for the values Obsidian's own theme gives these variables. */
body {
  --mermaid-background: #ffffff;
  --mermaid-text-color: #222222;
  --mermaid-muted-color: #5c5c5c;
  --mermaid-line-color: #222222;
  --mermaid-surface: #f6f6f6;
  --mermaid-surface-alt: #e6e6e6;
  --mermaid-border-color: #bdbdbd;
  --mermaid-accent: #8a5cf5;
  --mermaid-critical: #e93147;
  --mermaid-error: #e93147;
  --mermaid-radius: 4px;
  --mermaid-title-weight: 600;
  --mermaid-heading-weight: 600;
  --mermaid-bold-weight: 600;
  --mermaid-color-1: #086ddd;
  --mermaid-color-2: #ec7500;
  --mermaid-color-3: #08b94e;
  --mermaid-color-4: #e93147;
  --mermaid-color-5: #00bfbc;
  --mermaid-color-6: #e0ac00;
  --mermaid-color-7: #7852ee;
  --mermaid-color-8: #d53984;
  --font-mermaid: Arial, sans-serif;
  --font-monospace: monospace;
}
```

- [ ] **Step 3: Write the helpers `tests/specs/pele-helpers.js`**

```js
const PELE_URL = 'http://localhost:3002/pele';

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

async function open(page, { settings = null, dark = false } = {}) {
  await page.goto(PELE_URL);
  await page.waitForLoadState('load');
  if (dark) await page.evaluate(() => document.body.classList.add('theme-dark'));
  await page.evaluate((s) => window.__initPlugin(s), settings);
}

async function inject(page, code) {
  const before = await page.locator('.mermaid svg').count();
  await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), code);
  await page.waitForFunction((n) => document.querySelectorAll('.mermaid svg').length > n, before);
  await page.waitForTimeout(250);
}

/** Computed paint of the flowchart node whose id is `dataId`. */
async function paint(page, dataId) {
  return page.evaluate((id) => {
    const node = document.querySelector(`.pele-node[data-id="${id}"]`);
    const shape = node.querySelector('rect, polygon, circle, path');
    const textEl = node.querySelector('text');
    const label = textEl.querySelector('tspan') || textEl;
    return {
      fill: getComputedStyle(shape).fill,
      stroke: getComputedStyle(shape).stroke,
      text: getComputedStyle(label).fill,
      font: getComputedStyle(label).fontFamily,
    };
  }, dataId);
}

module.exports = { PELE_URL, rgb, open, inject, paint };
```

- [ ] **Step 4: Write the failing canary `tests/specs/pele-contract.spec.js`**

```js
const { test, expect } = require('@playwright/test');
const { PELE_URL, rgb } = require('./pele-helpers');

const CODE = 'flowchart TB\n A[Plain] --> B[Authored]\n style B fill:#0f766e,stroke:#134e4a,color:#fff';

async function render(page, containerStyle) {
  return page.evaluate(({ code, containerStyle }) => {
    const host = document.createElement('div');
    host.className = 'mermaid';
    if (containerStyle) host.setAttribute('style', containerStyle);
    document.getElementById('reading-view').appendChild(host);
    host.innerHTML = window.pele.render(code).svg;
    const fill = (id) => getComputedStyle(host.querySelector(`.pele-node[data-id="${id}"] rect`)).fill;
    return { cls: host.querySelector('svg').getAttribute('class'), plain: fill('A'), authored: fill('B') };
  }, { code: CODE, containerStyle });
}

test.describe('Obsidian contract: --mermaid-* variables reach Pele', () => {
  test.beforeEach(async ({ page }) => { await page.goto(PELE_URL); });

  test('Pele draws the diagram', async ({ page }) => {
    const out = await render(page, '');
    expect(out.cls).toContain('pele');
    expect(out.plain).toBe(rgb('#f6f6f6'));
  });

  test('a variable set on the container changes a default node and not an authored one', async ({ page }) => {
    const out = await render(page, '--mermaid-surface: #ECECFF');
    expect(out.plain).toBe(rgb('#ECECFF'));
    expect(out.authored).toBe(rgb('#0f766e'));
  });
});
```

- [ ] **Step 5: Run it to see it fail**

Run: `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/pele-contract.spec.js --workers=1`
Expected: FAIL, both tests (the `/pele` route answers 404, so `#reading-view` does not exist).

- [ ] **Step 6: Build and serve the harness**

- `tests/e2e/build-test-bundle.mjs`: after the existing build, a second `esbuild.build` with `entryPoints: ['pele']` (resolved from `root`), `bundle: true`, `format: 'iife'`, `globalName: 'pele'`, `platform: 'browser'`, `target: 'es2020'`, `outfile: tests/e2e/pele-bundle.js`.
- `.gitignore`: add `tests/e2e/pele-bundle.js` next to the existing `plugin-bundle.js` entry (add that one too if it is missing).
- `tests/e2e/test-server.js`: routes `/pele` (serves `pele-page.html`), `/pele-bundle.js`, `/obsidian-mermaid-vars.css`. Leave the existing routes.
- `tests/e2e/pele-page.html`: a copy of `tests/e2e/test-page.html` with these changes only: the CDN `<script>` for Mermaid.js is replaced by `<script src="/pele-bundle.js"></script>`; `<link rel="stylesheet" href="/obsidian-mermaid-vars.css">` is added before `/styles.css`; the `mermaid.initialize(...)` line is removed; `renderMermaidSvgInto(mermaidDiv, diagramCode)` parses `window.pele.render(diagramCode).svg` with the same `DOMParser` code and returns a resolved Promise; two new functions (the second sits beside `__initPlugin`, where `pluginInstance` is in scope):

```js
window.__setSettings = async function(partial) {
  Object.assign(pluginInstance.settings, partial);
  await pluginInstance.saveSettings();
};

window.__injectEmptyContainer = function() {
  const codeBlock = document.createElement('div');
  codeBlock.className = 'cm-preview-code-block';
  const mermaidDiv = document.createElement('div');
  mermaidDiv.className = 'mermaid';
  codeBlock.appendChild(mermaidDiv);
  document.getElementById('reading-view').appendChild(codeBlock);
  (window.__pluginPostProcessors || []).forEach(function(pp) { pp(codeBlock); });
};
```

- [ ] **Step 7: Run the canary to see it pass**

Run: the command of Step 5. Expected: 2 passed. Then `mise run ci:fast`: exit 0.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json .gitignore tests/e2e/build-test-bundle.mjs tests/e2e/test-server.js tests/e2e/pele-page.html tests/e2e/obsidian-mermaid-vars.css tests/specs/pele-helpers.js tests/specs/pele-contract.spec.js
git commit -m "test: render the e2e harness with Pele 1.13.0 and pin the --mermaid-* contract"
```

---

### Task 2: Themes are variable tables; the plugin stops painting

**Files:**
- Modify: `src/themes.ts`, `src/main.ts`, `src/types.ts`, `src/contrast.ts`, `src/styles.css`, `tests/playwright.config.ts`, `tests/e2e/test-server.js`, `package.json`, `mise.toml`
- Create: `tests/specs/pele-theme.spec.js`
- Rewrite: `tests/specs/e2e-plugin.spec.js`
- Delete: `tests/specs/mermaid-directive-contract.spec.js`, `user-style-detection.spec.js`, `classdef-contrast.spec.js`, `color-override.spec.js`, `e2e-css-override.spec.js`, `subgraph-styling.spec.js`, `label-clipping.spec.js`, `basic.spec.ts`, `label-contrast-matrix.spec.js`, `label-tspan-contrast.spec.js` (all under `tests/specs/`); `tests/test-server.js`, `tests/test-server-color.js`, `tests/manual/`, `tests/e2e/test-page.html`

**Interfaces:**
- Consumes: Task 1's page and helpers.
- Produces, in `src/themes.ts`: `THEME_VARIABLES: Record<PrettyMermaidSettings['theme'], { light: Record<string, string>; dark: Record<string, string> }>` (keys are CSS variable names), `getThemeVariables(theme, isDark = isDarkMode()): Record<string, string>`, `generateThemeCss(theme, isDark = isDarkMode()): string`, and the unchanged `THEME_INKS`, `isDarkMode`. Removed exports: `THEME_PALETTES`, `getActivePalette`, `getMermaidThemeVariables`.
- Produces, in `src/contrast.ts`: `export function hasAuthorColor(el: Element): boolean`, a stub returning `false` in this task (Task 3 implements it).

Theme values (every theme also sets `--font-mermaid: "Helvetica Neue", Helvetica, Arial, sans-serif`; no other variable is set). `--mermaid-background` equals the container frame's background, which `src/styles.css` already sets per theme and mode:

| Variable | classic light | classic dark | monochrome light | monochrome dark |
|---|---|---|---|---|
| `--mermaid-background` | `#ffffff` | `#1e1e2e` | `#f9fafb` | `#1f2937` |
| `--mermaid-surface` | `#ECECFF` | `#2A2A4A` | `#ffffff` | `#374151` |
| `--mermaid-border-color` | `#9370DB` | `#B39DDB` | `#6b7280` | `#9ca3af` |
| `--mermaid-surface-alt` | `#ffffde` | `#3A3A20` | `#f3f4f6` | `#3f4756` |
| `--mermaid-text-color` | `#333333` | `#e0e0e0` | `#374151` | `#f3f4f6` |
| `--mermaid-line-color` | `#333333` | `#e0e0e0` | `#374151` | `#f3f4f6` |
| `--mermaid-color-1` … `-8` | `#9370DB #aaaa33 #4CAF50 #FF9800 #E91E63 #2196F3 #FFC107 #9C27B0` | `#B39DDB #D4D466 #66BB6A #FFB74D #F06292 #64B5F6 #FFD54F #CE93D8` | `#6b7280 #4b5563 #374151 #6b7280 #9ca3af #4b5563 #374151 #9ca3af` | `#9ca3af #d1d5db #e5e7eb #6b7280 #9ca3af #d1d5db #e5e7eb #6b7280` |

- [ ] **Step 1: Write the failing spec `tests/specs/pele-theme.spec.js`**

```js
const { test, expect } = require('@playwright/test');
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
```

- [ ] **Step 2: Run it to see it fail**

Run: `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/pele-theme.spec.js --workers=1`
Expected: FAIL. `classic light: default shapes` fails with fill `rgb(246, 246, 246)` instead of `rgb(236, 236, 255)`.

- [ ] **Step 3: Replace the theme module**

In `src/themes.ts`: add `THEME_VARIABLES` with the table above, `getThemeVariables`, and a `generateThemeCss` that returns exactly one rule, `.mermaid.pretty-mermaid-<theme> { <name>: <value>; … }`, holding the active mode's entries. Delete `THEME_PALETTES`, `getActivePalette`, `getMermaidThemeVariables`, `lightThemeVariables`, `DARK_OVERRIDES` and every Mermaid.js selector block. Keep `THEME_INKS` and `isDarkMode`.

- [ ] **Step 4: Remove painting from the plugin**

- `src/main.ts`: delete `markUserStyledElements`, `isUserStyled`, `applyMultiColorElements`, `colorElements`, `colorFlowchartNodes`, `colorGanttTasks`, `fixLabelClipping`. `enhanceMermaidDiagram` keeps, in order: the enhanced-class guard, the svg-ready wait, the two `addClass` calls, `applyMermaidTheme()`, `enforceLabelContrast(element, THEME_INKS[this.settings.theme], hasAuthorColor)`, the two button calls. Update the imports.
- `src/contrast.ts`: add `export function hasAuthorColor(el: Element): boolean { return false; }` and remove `foreignObject` handling from `collectCarriers` (Pele draws labels as `<text>`).
- `src/types.ts`: delete `ColorPalette`, `ThemePalettes`, `USER_STYLED_ATTR`, `USER_SCAN_ATTR`.
- `src/styles.css`: keep exactly these rules and delete every other one: `.theme-dark .pretty-mermaid-enhanced > svg` (filter guard); `.pretty-mermaid-enhanced` (minus the `--pm-font-family` declaration), `.pretty-mermaid-enhanced:hover`, `.pretty-mermaid-enhanced svg`; the four frame rules `.pretty-mermaid-enhanced.pretty-mermaid-classic` (minus its `font-family` and `font-size`), `.theme-dark .pretty-mermaid-classic`, `.pretty-mermaid-enhanced.pretty-mermaid-monochrome`, `.theme-dark .pretty-mermaid-monochrome` (each with only its `border`/`border-color` and `background`); every button and modal rule; the `@media print` block. The two `foreignObject` rules go.

- [ ] **Step 5: Remove the Mermaid.js harness**

Delete the files listed under "Delete". `tests/playwright.config.ts`: keep only the port 3002 server and make its readiness `url` `http://localhost:3002/pele` (Playwright waits for a 2xx–403 answer on that URL; `/` will answer 404). `mise.toml`: correct the two task comments that say a spec reads `dist/main.js`. `tests/e2e/test-server.js`: drop the `/` route. `package.json`: remove the `test:server` script.

- [ ] **Step 6: Rewrite `tests/specs/e2e-plugin.spec.js`**

```js
const { test, expect } = require('@playwright/test');
const { PELE_URL, rgb, paint } = require('./pele-helpers');

const FLOW = 'flowchart TD\n A[Start] --> B[End]';
const enhanced = (page) => page.locator('.pretty-mermaid-enhanced');

test.describe('Plugin lifecycle on Pele', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PELE_URL);
    await page.evaluate(() => window.__initPlugin());
  });

  test('diagram whose .mermaid div appears after the post-processor is themed', async ({ page }) => {
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 50, svgRenderDelay: 100 }), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    expect((await paint(page, 'A')).fill).toBe(rgb('#ECECFF'));
  });

  test('diagram whose svg arrives late is themed', async ({ page }) => {
    await page.evaluate((c) => window.__injectPreExistingDiagram(c, 500), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    expect((await paint(page, 'A')).fill).toBe(rgb('#ECECFF'));
  });

  test('several diagrams injected together are all themed', async ({ page }) => {
    await page.evaluate((c) => { for (let i = 0; i < 3; i++) window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 30 }); }, FLOW);
    await expect(enhanced(page)).toHaveCount(3);
  });

  test('the svg viewBox and its shapes are not modified', async ({ page }) => {
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    const out = await page.evaluate((c) => {
      const live = document.querySelector('.mermaid svg');
      const fresh = new DOMParser().parseFromString(window.pele.render(c).svg, 'image/svg+xml').documentElement;
      const rect = live.querySelector('.pele-node rect');
      return { same: live.getAttribute('viewBox') === fresh.getAttribute('viewBox'), fill: rect.style.fill, stroke: rect.style.stroke };
    }, FLOW);
    expect(out).toEqual({ same: true, fill: '', stroke: '' });
  });

  test('active-leaf-change does not enhance a diagram twice', async ({ page }) => {
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    await page.evaluate(() => window.__triggerLeafChange());
    await page.waitForTimeout(300);
    await expect(page.locator('.pretty-mermaid-download-btn')).toHaveCount(1);
  });

  test('unload removes classes and the theme rule', async ({ page }) => {
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    await expect(page.locator('style#pretty-mermaid-theme-classic')).toHaveCount(1);
    await page.evaluate(() => window.__unloadPlugin());
    await expect(enhanced(page)).toHaveCount(0);
    expect(await page.locator('style[id^="pretty-mermaid-theme-"]').count()).toBe(0);
    expect((await paint(page, 'A')).fill).toBe(rgb('#f6f6f6'));
  });
});
```

- [ ] **Step 7: Keep `tests/specs/export.spec.js` running on the new page**

The file has no `beforeEach`: each test opens the page itself. Change every `page.goto('http://localhost:3002')` to `page.goto(PELE_URL)` (import it from `./pele-helpers`). Delete its first five tests (the ones named `produces a standalone SVG with inline palette colors…`, `serialized SVG embeds a concrete resolved font-family…`, `serialized SVG preserves computed font-weight…`, and the two `inlineSelfContainedStyles…` tests); Task 4 replaces them. If a remaining test selects a Mermaid.js element, change that selector to `svg` or `text`.

- [ ] **Step 8: Run the specs to see them pass**

Run: `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/pele-theme.spec.js tests/specs/e2e-plugin.spec.js tests/specs/export.spec.js tests/specs/pele-contract.spec.js --workers=1`
Expected: all pass, 0 failed. Then `mise run ci:fast`: exit 0.

If `pie slices use the theme series` fails because Pele 1.13.0 does not paint slices from `--pele-series-N`, stop and report the slice's markup; do not change the assertion.

- [ ] **Step 9: Commit**

```bash
git add -A src tests package.json mise.toml
git commit -m "feat!: theme diagrams through --mermaid-* variables; stop painting SVG elements"
```

---

### Task 3: Label contrast on Pele

**Files:**
- Modify: `src/contrast.ts`, `src/main.ts`
- Create: `tests/specs/pele-contrast.spec.js`

**Interfaces:**
- Consumes: `hasAuthorColor` stub and `enforceLabelContrast(container, inks, isUserStyled)` (unchanged signature); attribute `data-pm-contrast-fixed` set on a repaired label; `window.__setSettings` (Task 1).
- Produces: `hasAuthorColor(el: Element): boolean`, true when `el` or its nearest `text` ancestor has an inline `fill` or `color` whose value does not contain `var(`. (A repair is also an inline `fill`, but `enforceLabelContrast` clears its own repairs before grading, so the predicate never sees one.)
- Produces: `clearContrastRepairs(container: HTMLElement): void` in `src/contrast.ts`: removes the inline `fill` / `color` and the `data-pm-contrast-fixed` attribute from every repaired label under `container`. `enforceLabelContrast` uses it for its own reset; `removePrettyMermaidStyles` in `src/main.ts` calls it for each enhanced element before removing the classes.

- [ ] **Step 1: Write the failing spec `tests/specs/pele-contrast.spec.js`**

```js
const { test, expect } = require('@playwright/test');
const { rgb, open, inject, paint } = require('./pele-helpers');

// D: dark author fill, no author text color (unreadable with the light theme's ink).
// L: dark author fill with a deliberately low-contrast author text color.
// Y: pale author fill, no author text color (unreadable only with the dark theme's ink).
// P: default node, readable as themed.
const CODE = 'flowchart TB\n D[Dark] --> L[Low]\n L --> Y[Pale]\n Y --> P[Plain]\n style D fill:#1f2937,stroke:#111827\n style L fill:#1f2937,stroke:#111827,color:#4b5563\n style Y fill:#fef3c7,stroke:#92400e';
const settings = { enabled: true, theme: 'classic', exportScale: 2, exportFolder: '' };
const fixed = (page, id) => page.evaluate((i) => document.querySelector(`.pele-node[data-id="${i}"] [data-pm-contrast-fixed]`) !== null, id);
const setDark = (page, on) => page.evaluate((v) => document.body.classList.toggle('theme-dark', v), on);

test('a label on an author fill with no author text color is repaired', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  expect((await paint(page, 'D')).text).toBe(rgb('#e0e0e0'));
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
});

test('repairs are re-graded on every mode switch', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  await setDark(page, true);
  await expect.poll(async () => (await paint(page, 'P')).fill).toBe(rgb('#2A2A4A'));
  await expect.poll(() => fixed(page, 'Y')).toBe(true);
  expect((await paint(page, 'Y')).text).toBe(rgb('#333333'));
  expect(await fixed(page, 'D')).toBe(false);
  expect((await paint(page, 'D')).text).toBe(rgb('#e0e0e0'));
  expect((await paint(page, 'L')).text).toBe(rgb('#4b5563'));
  await setDark(page, false);
  await expect.poll(() => fixed(page, 'D')).toBe(true);
  expect(await fixed(page, 'Y')).toBe(false);
});

test('turning the plugin off removes the repairs', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  expect(await fixed(page, 'D')).toBe(true);
  await page.evaluate(() => window.__setSettings({ enabled: false }));
  await expect.poll(() => fixed(page, 'D')).toBe(false);
  expect((await paint(page, 'D')).text).toBe(rgb('#222222'));
});

test('unloading the plugin removes the repairs', async ({ page }) => {
  await open(page, { settings });
  await inject(page, CODE);
  await page.evaluate(() => window.__unloadPlugin());
  await expect.poll(() => fixed(page, 'D')).toBe(false);
  expect((await paint(page, 'D')).text).toBe(rgb('#222222'));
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
```

- [ ] **Step 2: Run it to see it fail**

Run: `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/pele-contrast.spec.js --workers=1`
Expected: FAIL on at least `an author text color is never repainted` (text is `rgb(224, 224, 224)`, not `rgb(75, 85, 99)`), `repairs are re-graded on every mode switch` (same assertion on L), `turning the plugin off removes the repairs` and `unloading the plugin removes the repairs` (D stays fixed). Note which `readable labels` cases fail, if any.

- [ ] **Step 3: Implement `hasAuthorColor` and `clearContrastRepairs`** as defined under Interfaces, and the call from `removePrettyMermaidStyles`. Update the file's comments that describe Mermaid.js or `foreignObject`.

- [ ] **Step 4: Run the spec to see it pass**

Run: the command of Step 2. Expected: 0 failed. Then `mise run ci:fast`: exit 0.

A `readable labels` case that still fails is fixed in `src/contrast.ts` only when the label sits on a filled shape the pass missed. If the label has no filled shape under it (text on the frame itself in a theme whose ink is unreadable there), or the fix would need a Pele class name, stop and report the case with its ratio; do not lower 4.5 and do not delete the case.

- [ ] **Step 5: Commit**

```bash
git add src/contrast.ts src/main.ts tests/specs/pele-contrast.spec.js
git commit -m "fix: label contrast pass honours author text colors on Pele and cleans up its repairs"
```

---

### Task 4: Exported files carry concrete colors

**Files:**
- Modify: `src/export.ts`, `src/main.ts`, `tests/specs/export.spec.js`

**Interfaces:**
- Produces: `export function resolveCssVars(text: string, lookup: (name: string) => string): string` in `src/export.ts`, re-exported from `src/main.ts` beside the other export functions.
- Changes: `serializeStyledSvg(svg: SVGSVGElement): string` and `inlineSelfContainedStyles(svg: SVGSVGElement): void` lose their `themeCss` parameter; `ExportContext` loses `themeCss`. Update `exportDiagram` and `buildExportContext`, and drop the argument in every remaining call in `tests/specs/export.spec.js`.

`resolveCssVars` rules: every `var(--name)` or `var(--name, fallback)` becomes `lookup('--name')` when that is non-empty after trimming, else the fallback (itself resolved by the same rules, so fallbacks nest), else the empty string. Parentheses are matched by depth, not by regex. The result never contains `var(`.

`serializeStyledSvg` on the clone, in this order: (1) for each element, paired by document order with the live element, every attribute value and the `style` attribute containing `var(` is passed through `resolveCssVars` with `lookup = (n) => getComputedStyle(liveElement).getPropertyValue(n)`; (2) every custom-property declaration (`--…`) is removed from every inline `style` (Pele 1.13.0 emits no `<style>` element, so there is no stylesheet text to resolve); (3) `font-family` on the clone root is set to the computed font family of the first live `<text>`; (4) the existing non-default `font-weight` / `font-style` inlining on `<text>` and `<tspan>` stays; (5) the existing size and `xmlns` handling stays. The `<style data-pm-embedded>` element and the Mermaid.js selectors go. `inlineSelfContainedStyles(svg)` applies steps 1 to 4 to the live svg itself. Save paths, name dedupe and the `Export failed: <message>` notice are not changed by this task.

- [ ] **Step 1: Write the failing tests** at the top of `tests/specs/export.spec.js` (each test opens the page itself with the `open` helper, which also initialises the plugin with its default settings):

```js
const { rgb, open, inject } = require('./pele-helpers');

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
```

Also add this test to `tests/specs/pele-theme.spec.js` (with `const fs = require('fs'); const path = require('path');` at its top):

```js
test('src names no renderer markup', () => {
  const dir = path.resolve(__dirname, '..', '..', 'src');
  const banned = /pele-|\.nodeLabel|\.cluster|\.node\b|\.actor|foreignObject|data-pm-user-/;
  for (const file of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    expect(banned.test(text), `${file} names renderer markup`).toBe(false);
  }
});
```

Add a stub `export function resolveCssVars(text: string, lookup: (name: string) => string): string { return ''; }` and its re-export so the first test fails on its assertion.

- [ ] **Step 2: Run to see them fail**

Run: `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/export.spec.js --workers=1`
Expected: `resolveCssVars…`, `serialized SVG holds…` and `inlineSelfContainedStyles…` FAIL (`resolveCssVars` returns `''`; the serialized text contains `var(`); `serialized SVG keeps a font weight…` and the saved-file tests may already pass.

Run: `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/pele-theme.spec.js --workers=1 -g "renderer markup"`
Expected: FAIL, naming `export.ts`.

- [ ] **Step 3: Implement `resolveCssVars`, then `serializeStyledSvg` and `inlineSelfContainedStyles`** per the rules above. Then run `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/pele-theme.spec.js --workers=1 -g "renderer markup"`: it must pass; if another `src/` file trips it, remove the renderer name there.

- [ ] **Step 4: Run to see them pass**

Run: the command of Step 2. Expected: 0 failed, including `rasterizes to a PNG whose pixel size equals intrinsic × scale`. Then `mise run ci:fast`: exit 0.

- [ ] **Step 5: Commit**

```bash
git add -A src tests
git commit -m "feat: exported SVG and PNG resolve theme variables to concrete values"
```

---

### Task 5: Remove the zoom modal

**Files:**
- Modify: `src/zoom.ts`, `src/main.ts`, `src/styles.css`, `tests/specs/export.spec.js`

**Interfaces:**
- Changes: class `ZoomModal` becomes `DiagramButtons` (same file) with one public method, `addExportButton(element: HTMLElement, provide: () => ExportContext): void`. `open`, `close`, `addExpandButton` and the zoom and pan helpers are deleted.

- [ ] **Step 1: Write the failing test** in `tests/specs/export.spec.js`, replacing the test named `hover expand/download buttons do not accumulate across refresh (active-leaf-change)`:

```js
test('a diagram gets one visible export control and nothing else', async ({ page }) => {
  await open(page);
  await inject(page, 'flowchart TD\n A[Start] --> B[End]');
  await page.evaluate(() => window.__triggerLeafChange());
  await page.waitForTimeout(300);
  await expect(page.locator('.pretty-mermaid-download-btn')).toHaveCount(1);
  await expect(page.locator('.pretty-mermaid-expand-btn')).toHaveCount(0);
  const right = await page.evaluate(() => getComputedStyle(document.querySelector('.pretty-mermaid-download-btn')).right);
  expect(right).toBe('8px');
  await page.locator('.mermaid').first().hover();
  await expect(page.locator('.pretty-mermaid-download-btn')).toHaveCSS('opacity', '1');
});
```

- [ ] **Step 2: Run to see it fail**

Run: `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/export.spec.js --workers=1 -g "one visible export control"`
Expected: FAIL, `.pretty-mermaid-expand-btn` count is 1.

- [ ] **Step 3: Remove the modal.** `src/zoom.ts` per Interfaces; `src/main.ts` uses `DiagramButtons`, drops the `addExpandButton` call and the `close()` call in `onunload`; `src/styles.css` loses the `.pretty-mermaid-expand-btn`, `.pretty-mermaid-zoom-*` and modal rules, and `.pretty-mermaid-download-btn` gets `right: 8px`. `addExportButton` now adds the class `pretty-mermaid-zoomable` to the container itself, before its early return (today only the deleted `addExpandButton` adds it, and the button is `opacity: 0` without the `.pretty-mermaid-zoomable:hover` rule, which stays).

- [ ] **Step 4: Run to see it pass**

Run: `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/export.spec.js tests/specs/e2e-plugin.spec.js --workers=1`
Expected: 0 failed. Then `mise run ci:fast`: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/zoom.ts src/main.ts src/styles.css tests/specs/export.spec.js
git commit -m "feat!: drop the zoom modal; Obsidian 1.15 zooms and pans diagrams itself"
```

---

### Task 6: Version 2.0.0, documents, full run

**Files:**
- Modify: `manifest.json`, `versions.json`, `package.json`, `package-lock.json`, `README.md`, `docs/01-architecture.md`, `docs/03-showcase.md`, `CLAUDE.md`, `tests/fixtures/` (delete files no spec reads)

- [ ] **Step 1: Versions.** `manifest.json`: `"version": "2.0.0"`, `"minAppVersion": "1.15.0"`. `versions.json`: add `"2.0.0": "1.15.0"`, keep `"1.1.0": "0.15.0"`. `package.json` and the root entries of `package-lock.json`: `2.0.0`.

- [ ] **Step 2: Documents describe the plugin as built.** In `README.md`, `docs/01-architecture.md`, `docs/03-showcase.md`: requires Obsidian 1.15 or later (older versions stay on 1.1.0); themes set Obsidian's `--mermaid-*` variables on the diagram; all default nodes share one surface color, clusters and notes use the alternate surface, pie and mindmap use the eight series colors; author `style` and `classDef` colors are kept by the renderer; the zoom modal is gone because Obsidian zooms and pans; export writes concrete colors; tests render with npm `pele` 1.13.0. Remove every sentence about multi-color nodes, the zoom modal, label-clipping fixes, Mermaid.js theme variables and the Mermaid.js test pages. `CLAUDE.md` "Current State": one line saying diagrams are drawn by Obsidian's Pele and themed through `--mermaid-*` variables.

- [ ] **Step 3: Check the claims the documents make**

Run: `grep -nEi "multi-color|alternat(e|ing) (node )?colors|expand button|foreignObject|label clipping|test-page\.html|cdn\.jsdelivr" README.md docs/01-architecture.md docs/03-showcase.md CLAUDE.md; grep -rnE "cdn\.jsdelivr|test-server-color|localhost:300[01]|test-page\.html" tests mise.toml package.json`
Expected: no output from either command. `docs/02-development-plan.md` is the historical plan and is not edited.

- [ ] **Step 4: The print cap still applies**

Run: `./node_modules/.bin/playwright test --config tests/playwright.config.ts tests/specs/pdf-export.spec.js --workers=1`
Expected: 0 failed (its cross-repo checks may report skipped).

- [ ] **Step 5: Whole suite, once**

Run: `mise run build > "$TMPDIR/pele-ci.log" 2>&1 && ./node_modules/.bin/playwright test --config tests/playwright.config.ts --workers=1 >> "$TMPDIR/pele-ci.log" 2>&1; echo exit=$?`
Expected: `exit=0`; the log's last lines show 0 failed. (`mise run ci` refuses on macOS; the pull request's `CI / check` job is the full judge.)

- [ ] **Step 6: Commit**

```bash
git add -A manifest.json versions.json package.json package-lock.json README.md docs/01-architecture.md docs/03-showcase.md CLAUDE.md tests/fixtures
git commit -m "chore: release 2.0.0 for Obsidian 1.15+ (Pele)"
```

---

## After the last task (orchestrator, not a task)

1. Whole-branch review, then push the branch and open the pull request with `ct mr open`; `CI / check` must be green.
2. After the owner merges: tag `2.0.0` on `main` (the owner's go-ahead is needed for the tag push); `Release` publishes `main.js`, `manifest.json`, `styles.css`.
3. Two checks only the owner can make, in real Obsidian on desktop and on the phone after BRAT updates: a flowchart changes color when the plugin's theme setting changes; the export button does not sit on top of Obsidian's own zoom controls.
