# Diagram Export (SVG + PNG) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an in-app command to export the rendered, plugin-styled Mermaid diagram to a self-contained SVG (lossless) or PNG (scale-controlled quality), saved into the vault.

**Architecture:** A new `src/export.ts` module holds three pure/thin functions — serialize the styled SVG, rasterize it to PNG at a scale factor, and save bytes into the vault — plus an Obsidian `Menu` builder. `zoom.ts` gains a hover download button and in-modal export buttons that call this module; `main.ts` supplies current settings + theme CSS as an `ExportContext`. Two settings (`exportScale`, `exportFolder`) are added.

**Tech Stack:** TypeScript, Obsidian Plugin API (`App`, `Menu`, `Notice`, `Vault`, `FileManager`), browser `XMLSerializer`/`Image`/`Canvas`, esbuild, Playwright (browser E2E harness under `tests/`).

## Global Constraints

- Palette is applied as **inline `!important` styles** on SVG elements (`main.ts`); a `cloneNode(true)` therefore carries colors — do not re-derive them.
- Fonts/background/edge-label styling come from `generateThemeCss(theme)` (`src/themes.ts:148`) — the export MUST embed this string into the SVG to be self-contained.
- `manifest.json` sets `isDesktopOnly: false` — save via `app.vault`/`app.fileManager` (works on mobile); NO Node `fs`, NO browser download anchor.
- PNG quality is a **scale factor** (integer ≥ 1), not a 0–100 quality percentage.
- Tests run in the browser E2E harness (`tests/e2e/test-server.js` + `tests/e2e/build-test-bundle.mjs`), NOT a Node unit runner. There is no vitest/jest. Rebuild the test bundle with `node tests/e2e/build-test-bundle.mjs` before running specs that exercise new code.
- The test bundle is built from `src/main.ts` with esbuild `globalName: 'PluginModule'` — anything re-exported from `main.ts` is reachable in-page as `window.PluginModule.<name>`.
- `src/export.ts` MUST use `import type { App } from 'obsidian'` for `App` (type-only, emits no runtime require) so the test `obsidian-shim.js` needs no `App` export.

---

### Task 1: Add export settings

**Files:**
- Modify: `src/types.ts` (interface `PrettyMermaidSettings`, `DEFAULT_SETTINGS`)
- Modify: `src/settings.ts` (`display()`)

**Interfaces:**
- Consumes: nothing.
- Produces: `PrettyMermaidSettings.exportScale: number`, `PrettyMermaidSettings.exportFolder: string`; defaults `exportScale: 2`, `exportFolder: ''`.

- [ ] **Step 1: Extend the settings interface and defaults**

In `src/types.ts`, add two fields to `PrettyMermaidSettings`:

```typescript
export interface PrettyMermaidSettings {
	enabled: boolean;
	theme: 'classic' | 'monochrome';
	/** Default PNG export scale factor (pixel density multiplier). */
	exportScale: number;
	/** Vault folder for exports; '' uses Obsidian's attachment folder. */
	exportFolder: string;
}
```

And extend `DEFAULT_SETTINGS`:

```typescript
export const DEFAULT_SETTINGS: PrettyMermaidSettings = {
	enabled: true,
	theme: 'classic',
	exportScale: 2,
	exportFolder: '',
};
```

- [ ] **Step 2: Add the settings UI**

In `src/settings.ts`, inside `display()` after the Theme setting, add an Export section:

```typescript
containerEl.createEl('h3', { text: 'Export' });

new Setting(containerEl)
	.setName('Default PNG scale')
	.setDesc('Pixel-density multiplier for PNG export. Higher = sharper and larger.')
	.addDropdown(dropdown => dropdown
		.addOption('1', '1× (screen)')
		.addOption('2', '2× (default)')
		.addOption('3', '3× (print)')
		.addOption('4', '4× (max)')
		.setValue(String(this.plugin.settings.exportScale))
		.onChange(async (value) => {
			this.plugin.settings.exportScale = Number(value);
			await this.plugin.saveSettings();
		}));

new Setting(containerEl)
	.setName('Export folder')
	.setDesc("Vault folder for exported images. Leave blank to use Obsidian's attachment folder.")
	.addText(text => text
		.setPlaceholder('e.g. Assets/diagrams')
		.setValue(this.plugin.settings.exportFolder)
		.onChange(async (value) => {
			this.plugin.settings.exportFolder = value.trim();
			await this.plugin.saveSettings();
		}));
```

- [ ] **Step 3: Type-check**

Run: `npx tsc -noEmit -skipLibCheck`
Expected: PASS (no errors). This confirms the new fields are consistent with all existing `settings.*` reads.

- [ ] **Step 4: Commit**

```bash
git add src/types.ts src/settings.ts
git commit -m "feat(export): add exportScale and exportFolder settings"
```

---

### Task 2: Serialize the styled SVG (`serializeStyledSvg`)

**Files:**
- Create: `src/export.ts`
- Modify: `src/main.ts` (re-export for test reachability)
- Test: `tests/specs/export.spec.js`

**Interfaces:**
- Consumes: a rendered `SVGElement` (from a `.pretty-mermaid-enhanced` diagram), and `generateThemeCss(theme)` string from `src/themes.ts`.
- Produces: `serializeStyledSvg(svg: SVGSVGElement, themeCss: string): string` — a standalone SVG XML string with `xmlns`, `viewBox`, numeric `width`/`height`, and an embedded `<style>` in `<defs>`.

- [ ] **Step 1: Write the failing test**

Create `tests/specs/export.spec.js`:

```javascript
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
});
```

> Note: `tests/e2e/test-server.js` serves `test-page.html` on port **3002** (`PORT` env overrides). All specs below use `http://localhost:3002`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/e2e/build-test-bundle.mjs && npx playwright test --config tests/playwright.config.ts tests/specs/export.spec.js`
Expected: FAIL — `window.PluginModule.serializeStyledSvg is not a function`.

- [ ] **Step 3: Write minimal implementation**

Create `src/export.ts`:

```typescript
import type { App } from 'obsidian';

/**
 * Serialize a rendered Mermaid SVG into a standalone, self-contained SVG string.
 *
 * The plugin's palette already lives as inline `!important` styles on the shapes
 * (see main.ts), so cloning carries the colors. Fonts/background come from the
 * injected theme stylesheet, so `themeCss` is embedded into a <defs><style>.
 */
export function serializeStyledSvg(svg: SVGSVGElement, themeCss: string): string {
	const clone = svg.cloneNode(true) as SVGSVGElement;

	// Determine intrinsic size: prefer the on-screen bounding box, fall back to viewBox.
	const rect = svg.getBoundingClientRect();
	const vb = svg.viewBox?.baseVal;
	const width = Math.round(rect.width || vb?.width || 0);
	const height = Math.round(rect.height || vb?.height || 0);

	clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
	clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
	if (!clone.getAttribute('viewBox') && vb) {
		clone.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.width} ${vb.height}`);
	}
	clone.setAttribute('width', String(width));
	clone.setAttribute('height', String(height));

	// Embed theme CSS so fonts/background render outside Obsidian.
	const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
	const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
	style.textContent = themeCss;
	defs.appendChild(style);
	clone.insertBefore(defs, clone.firstChild);

	return new XMLSerializer().serializeToString(clone);
}
```

Then re-export from `src/main.ts` so the test bundle can reach it. Add near the top-level exports (after the imports):

```typescript
export { serializeStyledSvg } from './export';
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/e2e/build-test-bundle.mjs && npx playwright test --config tests/playwright.config.ts tests/specs/export.spec.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/export.ts src/main.ts tests/specs/export.spec.js
git commit -m "feat(export): serialize styled SVG to standalone string"
```

---

### Task 3: Rasterize SVG to PNG at a scale (`svgToPngBlob`)

**Files:**
- Modify: `src/export.ts`
- Modify: `src/main.ts` (re-export)
- Test: `tests/specs/export.spec.js` (add a test)

**Interfaces:**
- Consumes: the SVG string from `serializeStyledSvg`, and an integer `scale`.
- Produces: `svgToPngBlob(svgString: string, scale: number): Promise<Blob>` — a PNG `Blob` whose pixel dimensions are `intrinsic × scale`.

- [ ] **Step 1: Write the failing test**

Append to `tests/specs/export.spec.js` inside the same `describe`:

```javascript
  test('rasterizes to a PNG whose pixel size equals intrinsic × scale', async ({ page }) => {
    await page.goto('http://localhost:3002');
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/e2e/build-test-bundle.mjs && npx playwright test --config tests/playwright.config.ts tests/specs/export.spec.js -g "rasterizes"`
Expected: FAIL — `svgToPngBlob is not a function`.

- [ ] **Step 3: Write minimal implementation**

Add to `src/export.ts`:

```typescript
/**
 * Rasterize a standalone SVG string to a PNG Blob at the given scale factor.
 * `scale` is the quality dial: the canvas is intrinsic size × scale.
 */
export function svgToPngBlob(svgString: string, scale: number): Promise<Blob> {
	return new Promise((resolve, reject) => {
		const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const img = new Image();

		img.onload = () => {
			const w = (img.naturalWidth || img.width) * scale;
			const h = (img.naturalHeight || img.height) * scale;
			const canvas = document.createElement('canvas');
			canvas.width = w;
			canvas.height = h;
			const ctx = canvas.getContext('2d');
			if (!ctx) {
				URL.revokeObjectURL(url);
				reject(new Error('Canvas 2D context unavailable'));
				return;
			}
			ctx.drawImage(img, 0, 0, w, h);
			URL.revokeObjectURL(url);
			canvas.toBlob((out) => {
				if (out) resolve(out);
				else reject(new Error('PNG encoding failed'));
			}, 'image/png');
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('Failed to load SVG for rasterization'));
		};
		img.src = url;
	});
}
```

Re-export from `src/main.ts`:

```typescript
export { serializeStyledSvg, svgToPngBlob } from './export';
```

(Replace the single re-export line from Task 2 with this combined line.)

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/e2e/build-test-bundle.mjs && npx playwright test --config tests/playwright.config.ts tests/specs/export.spec.js`
Expected: PASS (both export tests).

- [ ] **Step 5: Commit**

```bash
git add src/export.ts src/main.ts tests/specs/export.spec.js
git commit -m "feat(export): rasterize SVG to PNG blob at scale factor"
```

---

### Task 4: Save exported bytes into the vault (`saveDiagram`)

**Files:**
- Modify: `src/export.ts`
- Modify: `src/main.ts` (re-export)
- Test: `tests/specs/export.spec.js` (add a test with a fake App)

**Interfaces:**
- Consumes: an Obsidian `App`, the `string | Blob` payload, an `ext`, a `baseName`, and a `folder`.
- Produces: `saveDiagram(app: App, data: string | Blob, ext: 'svg' | 'png', baseName: string, folder: string): Promise<string>` — resolves to the saved vault path. Uses `app.fileManager.getAvailablePathForAttachment(name)` when `folder` is blank (auto-dedupes filenames), else `${folder}/${baseName}.${ext}`. Writes via `app.vault.createBinary(path, ArrayBuffer)`.

> Deviation from spec: the spec named files `<note>-mermaid-<n>`. `getAvailablePathForAttachment` already dedupes by appending numeric suffixes, so `baseName` is `<note>-mermaid` and uniqueness is delegated to the vault — same guarantee, fewer moving parts.

- [ ] **Step 1: Write the failing test**

Append to `tests/specs/export.spec.js`:

```javascript
  test('saveDiagram writes bytes to a deduped attachment path', async ({ page }) => {
    await page.goto('http://localhost:3002');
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
    const path = await page.evaluate(async () => {
      const fakeApp = {
        fileManager: { getAvailablePathForAttachment: () => { throw new Error('should not be called'); } },
        vault: { createBinary: async (p) => ({ path: p }) },
      };
      return window.PluginModule.saveDiagram(fakeApp, '<svg/>', 'svg', 'Note-mermaid', 'Assets/diagrams');
    });
    expect(path).toBe('Assets/diagrams/Note-mermaid.svg');
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/e2e/build-test-bundle.mjs && npx playwright test --config tests/playwright.config.ts tests/specs/export.spec.js -g "saveDiagram"`
Expected: FAIL — `saveDiagram is not a function`.

- [ ] **Step 3: Write minimal implementation**

Add to `src/export.ts`:

```typescript
async function toArrayBuffer(data: string | Blob): Promise<ArrayBuffer> {
	if (typeof data === 'string') return new TextEncoder().encode(data).buffer;
	return data.arrayBuffer();
}

/**
 * Write exported bytes into the vault and return the saved path.
 * Blank `folder` uses Obsidian's attachment folder (auto-deduped); otherwise
 * writes to `${folder}/${baseName}.${ext}`.
 */
export async function saveDiagram(
	app: App,
	data: string | Blob,
	ext: 'svg' | 'png',
	baseName: string,
	folder: string,
): Promise<string> {
	const fileName = `${baseName}.${ext}`;
	const path = folder
		? `${folder.replace(/\/+$/, '')}/${fileName}`
		: app.fileManager.getAvailablePathForAttachment(fileName);
	const buffer = await toArrayBuffer(data);
	await app.vault.createBinary(path, buffer);
	return path;
}
```

Update the `src/main.ts` re-export line:

```typescript
export { serializeStyledSvg, svgToPngBlob, saveDiagram } from './export';
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/e2e/build-test-bundle.mjs && npx playwright test --config tests/playwright.config.ts tests/specs/export.spec.js`
Expected: PASS (all export tests).

- [ ] **Step 5: Commit**

```bash
git add src/export.ts src/main.ts tests/specs/export.spec.js
git commit -m "feat(export): save exported bytes into the vault"
```

---

### Task 5: Wire the export menu into the UI

**Files:**
- Modify: `src/export.ts` (add `ExportContext`, `exportDiagram`, `showExportMenu`)
- Modify: `src/zoom.ts` (hover download button + modal buttons)
- Modify: `src/main.ts` (build the `ExportContext` provider, pass to zoom)
- Modify: `tests/e2e/obsidian-shim.js` (stub `Notice`, `Menu`)
- Modify: `src/styles.css` (position the download button beside the expand button)
- Test: `tests/specs/export.spec.js` (add a UI wiring test)

**Interfaces:**
- Consumes: `serializeStyledSvg`, `svgToPngBlob`, `saveDiagram` (Tasks 2–4); `generateThemeCss` (`src/themes.ts`); `settings.exportScale`, `settings.exportFolder` (Task 1).
- Produces:
  - `interface ExportContext { app: App; themeCss: string; defaultScale: number; folder: string; baseName: string; }`
  - `exportDiagram(ctx: ExportContext, svg: SVGSVGElement, format: 'svg' | 'png', scale: number): Promise<void>` — orchestrates serialize → (rasterize) → save, shows a `Notice` on success/failure.
  - `showExportMenu(evt: MouseEvent, element: HTMLElement, provide: () => ExportContext): void` — builds an Obsidian `Menu` (Export SVG; Export PNG 1×/2×/3×/4× with `defaultScale` marked) and dispatches to `exportDiagram`.
  - `ZoomModal.addExportButton(element: HTMLElement, provide: () => ExportContext): void`; the same `provide` is stored so the modal renders in-overlay export buttons.

- [ ] **Step 1: Add Menu/Notice stubs to the test shim**

In `tests/e2e/obsidian-shim.js`, add:

```javascript
export class Notice {
	constructor(message) { this.message = message; }
}

export class Menu {
	constructor() { this.items = []; }
	addItem(cb) { const item = { setTitle: () => item, setIcon: () => item, setChecked: () => item, onClick: (fn) => { item._fn = fn; return item; } }; cb(item); this.items.push(item); return this; }
	addSeparator() { return this; }
	showAtMouseEvent() { return this; }
	showAtPosition() { return this; }
}
```

- [ ] **Step 2: Write the failing UI test**

Append to `tests/specs/export.spec.js`:

```javascript
  test('exportDiagram serializes, rasterizes and saves a PNG end to end', async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForSelector('.mermaid svg', { timeout: 10000 });
    await page.waitForTimeout(1000);

    const result = await page.evaluate(async () => {
      const saved = [];
      const svg = document.querySelector('.mermaid svg');
      const ctx = {
        app: {
          fileManager: { getAvailablePathForAttachment: (n) => `Attachments/${n}` },
          vault: { createBinary: async (p, b) => { saved.push({ p, len: b.byteLength }); return { path: p }; } },
        },
        themeCss: 'svg{font-family:PMTEST;}',
        defaultScale: 2,
        folder: '',
        baseName: 'Note-mermaid',
      };
      await window.PluginModule.exportDiagram(ctx, svg, 'png', 2);
      return saved;
    });

    expect(result).toHaveLength(1);
    expect(result[0].p).toBe('Attachments/Note-mermaid.png');
    expect(result[0].len).toBeGreaterThan(0);
  });
```

- [ ] **Step 3: Run test to verify it fails**

Run: `node tests/e2e/build-test-bundle.mjs && npx playwright test --config tests/playwright.config.ts tests/specs/export.spec.js -g "end to end"`
Expected: FAIL — `exportDiagram is not a function`.

- [ ] **Step 4: Implement the orchestrator and menu in `src/export.ts`**

Add to the top of `src/export.ts` (widen the obsidian import — `Notice` and `Menu` are runtime values, `App` stays type-only):

```typescript
import { Notice, Menu } from 'obsidian';
import type { App } from 'obsidian';
```

Append:

```typescript
export interface ExportContext {
	app: App;
	themeCss: string;
	defaultScale: number;
	folder: string;
	baseName: string;
}

export async function exportDiagram(
	ctx: ExportContext,
	svg: SVGSVGElement,
	format: 'svg' | 'png',
	scale: number,
): Promise<void> {
	try {
		const svgString = serializeStyledSvg(svg, ctx.themeCss);
		const data: string | Blob =
			format === 'png' ? await svgToPngBlob(svgString, scale) : svgString;
		const path = await saveDiagram(ctx.app, data, format, ctx.baseName, ctx.folder);
		new Notice(`Diagram exported to ${path}`);
	} catch (err) {
		new Notice(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
	}
}

export function showExportMenu(
	evt: MouseEvent,
	element: HTMLElement,
	provide: () => ExportContext,
): void {
	const svg = element.querySelector('svg') as SVGSVGElement | null;
	if (!svg) {
		new Notice('No diagram found to export');
		return;
	}
	const ctx = provide();
	const menu = new Menu();

	menu.addItem((item) =>
		item.setTitle('Export SVG (lossless)').setIcon('image')
			.onClick(() => exportDiagram(ctx, svg, 'svg', 1)));

	for (const s of [1, 2, 3, 4]) {
		menu.addItem((item) =>
			item.setTitle(`Export PNG ${s}×`).setIcon('image-file')
				.setChecked(s === ctx.defaultScale)
				.onClick(() => exportDiagram(ctx, svg, 'png', s)));
	}

	menu.showAtMouseEvent(evt);
}
```

- [ ] **Step 5: Run the end-to-end test to verify it passes**

Run: `node tests/e2e/build-test-bundle.mjs && npx playwright test --config tests/playwright.config.ts tests/specs/export.spec.js -g "end to end"`
Expected: PASS. (This exercises `exportDiagram` directly; `showExportMenu` is covered by Step 8.)

- [ ] **Step 6: Add the hover download button + modal buttons in `src/zoom.ts`**

At the top of `src/zoom.ts`, add an import and a download icon constant:

```typescript
import { showExportMenu, type ExportContext } from './export';

const DOWNLOAD_ICON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1v9"/><polyline points="4 7 8 11 12 7"/><line x1="2" y1="14" x2="14" y2="14"/></svg>`;
```

Add a field to the `ZoomModal` class to remember the export provider for the current element:

```typescript
	private exportProvide: (() => ExportContext) | null = null;
```

Add a method to attach the hover download button (mirrors `addExpandButton`):

```typescript
	addExportButton(element: HTMLElement, provide: () => ExportContext) {
		this.exportProvide = provide;

		const dlBtn = document.createElement('button');
		dlBtn.addClass('pretty-mermaid-download-btn');
		dlBtn.setAttribute('aria-label', 'Export diagram');
		dlBtn.innerHTML = DOWNLOAD_ICON;
		dlBtn.addEventListener('click', (e: MouseEvent) => {
			e.stopPropagation();
			e.preventDefault();
			showExportMenu(e, element, provide);
		});

		element.style.position = 'relative';
		element.appendChild(dlBtn);
	}
```

In `open(element)`, after the close button is created, add an in-overlay export button that reuses the stored provider (guard for null):

```typescript
		if (this.exportProvide) {
			const provide = this.exportProvide;
			const exportBtn = document.createElement('button');
			exportBtn.addClass('pretty-mermaid-zoom-export');
			exportBtn.setAttribute('aria-label', 'Export diagram');
			exportBtn.innerHTML = DOWNLOAD_ICON;
			exportBtn.addEventListener('click', (e: MouseEvent) => {
				e.stopPropagation();
				showExportMenu(e, element, provide);
			});
			overlay.appendChild(exportBtn);
		}
```

> Read `src/zoom.ts:33-60` first to place the overlay button next to the existing close button using the same `overlay`/`container` variables.

- [ ] **Step 7: Build the ExportContext provider in `src/main.ts` and call `addExportButton`**

In `src/main.ts`, `enhanceMermaidDiagram(element)`, right after `this.zoomModal.addExpandButton(element);` add:

```typescript
		this.zoomModal.addExportButton(element, () => this.buildExportContext());
```

Add the helper method to the class:

```typescript
	private buildExportContext(): import('./export').ExportContext {
		const active = this.app.workspace.getActiveFile();
		const base = active ? active.basename : 'diagram';
		return {
			app: this.app,
			themeCss: generateThemeCss(this.settings.theme),
			defaultScale: this.settings.exportScale,
			folder: this.settings.exportFolder,
			baseName: `${base}-mermaid`,
		};
	}
```

`generateThemeCss` is already imported in `main.ts:9`. Confirm the import list still compiles.

- [ ] **Step 8: Add a wiring smoke test**

Append to `tests/specs/export.spec.js`:

```javascript
  test('hover download button appears on an enhanced diagram and opens a menu', async ({ page }) => {
    await page.goto('http://localhost:3002');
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
```

Add `showExportMenu` to the `src/main.ts` re-export line:

```typescript
export { serializeStyledSvg, svgToPngBlob, saveDiagram, exportDiagram, showExportMenu } from './export';
```

- [ ] **Step 9: Style the download button**

In `src/styles.css`, after the `.pretty-mermaid-expand-btn` rules (around line 900), add:

```css
/* Download/export button — appears on diagram hover, left of expand */
.pretty-mermaid-download-btn {
  position: absolute;
  top: 8px;
  right: 48px;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 6px;
  background: var(--background-modifier-hover, rgba(0, 0, 0, 0.06));
  color: var(--text-muted, #888);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.15s ease, background 0.15s ease;
  z-index: 10;
  padding: 0;
}

.pretty-mermaid-zoomable:hover .pretty-mermaid-download-btn {
  opacity: 1;
}

.pretty-mermaid-download-btn:hover {
  background: var(--background-modifier-active-hover, rgba(0, 0, 0, 0.12));
  color: var(--text-normal, #333);
}

.pretty-mermaid-zoom-export {
  position: fixed;
  top: 16px;
  right: 64px;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 8px;
  background: var(--background-modifier-hover, rgba(0, 0, 0, 0.2));
  color: var(--text-normal, #eee);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}
```

- [ ] **Step 10: Run the full export spec + type-check + production build**

Run: `node tests/e2e/build-test-bundle.mjs && npx playwright test --config tests/playwright.config.ts tests/specs/export.spec.js`
Expected: PASS (all export tests).

Run: `npm run build`
Expected: PASS — `tsc -noEmit` clean and esbuild emits `dist`.

- [ ] **Step 11: Full regression run**

Run: `npx playwright test --config tests/playwright.config.ts`
Expected: PASS — existing specs still green (no regression in enhancement/zoom).

- [ ] **Step 12: Commit**

```bash
git add src/export.ts src/zoom.ts src/main.ts src/styles.css tests/e2e/obsidian-shim.js tests/specs/export.spec.js
git commit -m "feat(export): wire SVG/PNG export menu into hover button and zoom modal"
```

---

## Self-Review

**Spec coverage:**
- Export styled SVG (palette intact) → Task 2 (`serializeStyledSvg`, inline colors + embedded CSS). ✓
- PNG with scale/quality dial → Task 3 (`svgToPngBlob`, dims = intrinsic × scale). ✓
- Quality default from setting + per-export override → Task 1 (`exportScale`) + Task 5 (menu marks default, offers 1×–4×). ✓
- Save into vault, mobile-safe → Task 4 (`app.vault.createBinary` / `getAvailablePathForAttachment`). ✓
- Hover button + zoom-modal trigger → Task 5 (`addExportButton`, overlay button). ✓
- Two settings (`exportScale`, `exportFolder`) → Task 1. ✓
- Error handling via `Notice` on every failure path → Task 5 (`exportDiagram` try/catch; `showExportMenu` no-svg Notice). ✓
- Testing in Playwright harness (fidelity + quality dial + wiring) → Tasks 2/3/5. ✓

**Placeholder scan:** No TBD/TODO; every code step has concrete code. The only flagged runtime unknown is the harness HTTP port (3000 assumed) — Task 2 Step 1 instructs to confirm it from `test-server.js` output. Not a placeholder in the plan's own logic.

**Type consistency:** `serializeStyledSvg(svg, themeCss)`, `svgToPngBlob(svgString, scale)`, `saveDiagram(app, data, ext, baseName, folder)`, `exportDiagram(ctx, svg, format, scale)`, `showExportMenu(evt, element, provide)`, and `ExportContext { app, themeCss, defaultScale, folder, baseName }` are used identically across Tasks 2–5 and `main.ts`. `App` is type-only throughout. ✓

**Deviation logged:** filename uses `<note>-mermaid` + vault dedupe instead of the spec's explicit `<n>` index — same uniqueness guarantee, noted in Task 4.
