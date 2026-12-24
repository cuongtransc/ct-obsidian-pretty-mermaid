import { Notice, Menu, Platform } from 'obsidian';
import type { App } from 'obsidian';

/**
 * Replace every `var(--name)` / `var(--name, fallback)` in `text` with
 * `lookup('--name')`, or with the (likewise resolved) fallback when the lookup is
 * blank. Parentheses are matched by depth, so fallbacks may nest.
 */
export function resolveCssVars(text: string, lookup: (name: string) => string): string {
	const start = text.indexOf('var(');
	if (start === -1) return text;

	let depth = 1;
	let comma = -1;
	let end = start + 4;
	for (; end < text.length; end++) {
		if (text[end] === '(') depth++;
		else if (text[end] === ')' && --depth === 0) break;
		else if (text[end] === ',' && depth === 1 && comma === -1) comma = end;
	}

	const name = text.slice(start + 4, comma === -1 ? end : comma).trim();
	const value = lookup(name).trim() || (comma === -1 ? '' : text.slice(comma + 1, end).trim());
	return text.slice(0, start) + resolveCssVars(value, lookup) + resolveCssVars(text.slice(end + 1), lookup);
}

/**
 * Make `target` render the same without any stylesheet, reading computed values
 * from `source`.
 *
 * `source` and `target` are the same element (mutate a live SVG in place) or
 * `target` is an unmodified clone of `source` (standalone serialization). The
 * diagram is themed only through CSS variables on its container, which do not
 * survive detachment, so every `var()` is replaced by its value.
 *
 * Idempotent: a second call finds no `var()` and never overwrites an
 * already-inlined value.
 */
function embedComputedStyles(source: SVGSVGElement, target: SVGSVGElement): void {
	const live: Element[] = [source, ...source.querySelectorAll('*')];
	const out: Element[] = [target, ...target.querySelectorAll('*')];

	// Every var() is resolved before any custom property is removed: in place,
	// removing one would change what the descendants look up.
	out.forEach((el, i) => {
		let computed: CSSStyleDeclaration | undefined;
		const lookup = (name: string) => (computed ??= getComputedStyle(live[i])).getPropertyValue(name);
		for (const attr of Array.from(el.attributes)) {
			if (attr.value.includes('var(')) attr.value = resolveCssVars(attr.value, lookup);
		}
	});
	for (const el of out) {
		const style = (el as SVGElement).style;
		if (!style) continue;
		for (const name of Array.from(style)) {
			if (name.startsWith('--')) style.removeProperty(name);
		}
	}

	const rootFont = getComputedStyle(source).fontFamily;
	target.style.setProperty('font-family', rootFont);

	// A label's own font (author or stylesheet) is inlined only where it differs
	// from the diagram's. Bold/italic can come from a stylesheet rather than the SVG itself; without
	// copying it the exported text would flatten to normal. Only non-default values
	// are inlined, so the output isn't bloated.
	const liveText = source.querySelectorAll('text, tspan');
	const targetText = target.querySelectorAll('text, tspan');
	for (let i = 0; i < liveText.length && i < targetText.length; i++) {
		const el = targetText[i] as SVGElement;
		const cs = getComputedStyle(liveText[i]);
		if (cs.fontFamily !== rootFont) el.style.setProperty('font-family', cs.fontFamily);
		if (!el.style.fontWeight && cs.fontWeight !== '400') el.style.setProperty('font-weight', cs.fontWeight);
		if (!el.style.fontStyle && cs.fontStyle !== 'normal') el.style.setProperty('font-style', cs.fontStyle);
	}
}

/**
 * Mutate a live diagram SVG in place so it is fully self-contained and therefore
 * renders correctly when a downstream consumer (PDF export, "copy as SVG")
 * detaches it from Obsidian's stylesheets.
 */
export function inlineSelfContainedStyles(svg: SVGSVGElement): void {
	embedComputedStyles(svg, svg);
}

/** Inline styles that only fit the svg to the note, or that the renderer's zoom sets on it. */
const ON_SCREEN_STYLES = ['width', 'height', 'max-width', 'margin', 'display', 'cursor', 'user-select', 'touch-action', 'outline'];

/**
 * Serialize a rendered Mermaid SVG into a standalone, self-contained SVG string:
 * the whole diagram at its natural size, however it is zoomed on screen.
 */
export function serializeStyledSvg(svg: SVGSVGElement): string {
	const clone = svg.cloneNode(true) as SVGSVGElement;

	// The renderer writes the natural size in the width and height attributes. Its zoom
	// leaves them alone and crops through the viewBox, so rebuild the viewBox from them.
	// Without them, fall back to the on-screen box, then the viewBox.
	const vb = svg.viewBox?.baseVal;
	let width = Number(svg.getAttribute('width'));
	let height = Number(svg.getAttribute('height'));
	if (width > 0 && height > 0) {
		clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
	} else {
		const rect = svg.getBoundingClientRect();
		width = Math.round(rect.width || vb?.width || 0);
		height = Math.round(rect.height || vb?.height || 0);
	}
	ON_SCREEN_STYLES.forEach((name) => clone.style.removeProperty(name));
	clone.removeAttribute('tabindex');

	clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
	clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
	if (!clone.getAttribute('viewBox') && vb) {
		clone.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.width} ${vb.height}`);
	}
	clone.setAttribute('width', String(width));
	clone.setAttribute('height', String(height));

	// Read resolved styles from the live diagram, write them onto the clone.
	embedComputedStyles(svg, clone);

	return new XMLSerializer().serializeToString(clone);
}

/**
 * Rasterize a standalone SVG string to a PNG Blob at the given scale factor.
 * `scale` is the quality dial: the canvas is intrinsic size × scale.
 *
 * Loaded via a base64 `data:` URI rather than a `blob:` URL: Chromium taints
 * the canvas (`toBlob` throws SecurityError) for SVG images loaded from a
 * `blob:` URL, but not for `data:` URIs, even though both are same-origin.
 */
export function svgToPngBlob(svgString: string, scale: number): Promise<Blob> {
	return new Promise((resolve, reject) => {
		const encoded = btoa(unescape(encodeURIComponent(svgString)));
		const url = `data:image/svg+xml;base64,${encoded}`;
		const img = new Image();

		img.onload = () => {
			const w = (img.naturalWidth || img.width) * scale;
			const h = (img.naturalHeight || img.height) * scale;
			const canvas = document.createElement('canvas');
			canvas.width = w;
			canvas.height = h;
			const ctx = canvas.getContext('2d');
			if (!ctx) {
				reject(new Error('Canvas 2D context unavailable'));
				return;
			}
			ctx.drawImage(img, 0, 0, w, h);
			canvas.toBlob((out) => {
				if (out) resolve(out);
				else reject(new Error('PNG encoding failed'));
			}, 'image/png');
		};
		img.onerror = () => {
			reject(new Error('Failed to load SVG for rasterization'));
		};
		img.src = url;
	});
}

async function toArrayBuffer(data: string | Blob): Promise<ArrayBuffer> {
	if (typeof data === 'string') return new TextEncoder().encode(data).buffer;
	return data.arrayBuffer();
}

/**
 * Pick the save strategy for an export: mobile always falls back to the vault;
 * desktop uses the native Save-as dialog when requested and available, otherwise
 * writes silently to the configured (or default) OS folder.
 */
export function resolveSaveStrategy(opts: {
	isDesktop: boolean;
	mode: 'default' | 'saveAs';
	canDialog: boolean;
}): 'dialog' | 'os' | 'vault' {
	if (!opts.isDesktop) return 'vault';
	if (opts.mode === 'saveAs' && opts.canDialog) return 'dialog';
	return 'os';
}

function expandTilde(p: string): string {
	if (!p.startsWith('~')) return p;
	const req = (window as any).require;
	if (typeof req !== 'function') return p;
	const os = req('os');
	return os.homedir() + p.slice(1);
}

/**
 * Silently write exported bytes to a real OS folder (desktop only). Blank
 * `folder` falls back to `~/Downloads`; filenames are deduped like `saveDiagram`.
 */
export async function saveToOsFolder(
	data: string | Blob,
	ext: 'svg' | 'png',
	baseName: string,
	folder: string,
): Promise<string> {
	const req = (window as any).require;
	const fs = req('fs');
	const path = req('path');
	const os = req('os');
	const dir = expandTilde(folder && folder.trim() ? folder.trim() : path.join(os.homedir(), 'Downloads'));
	fs.mkdirSync(dir, { recursive: true });
	let file = path.join(dir, `${baseName}.${ext}`);
	let i = 1;
	while (fs.existsSync(file)) {
		file = path.join(dir, `${baseName}-${i}.${ext}`);
		i++;
	}
	const bytes = new Uint8Array(await toArrayBuffer(data));
	fs.writeFileSync(file, bytes);
	return file;
}

/** Open the native "Save as…" dialog (File System Access API, desktop only). */
async function saveViaDialog(data: string | Blob, ext: 'svg' | 'png', baseName: string): Promise<string> {
	const mime = ext === 'png' ? 'image/png' : 'image/svg+xml';
	const handle = await (window as any).showSaveFilePicker({
		suggestedName: `${baseName}.${ext}`,
		types: [{ description: `${ext.toUpperCase()} image`, accept: { [mime]: [`.${ext}`] } }],
	});
	const writable = await handle.createWritable();
	await writable.write(data);
	await writable.close();
	return handle.name;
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
	const buffer = await toArrayBuffer(data);

	if (!folder) {
		const path = await app.fileManager.getAvailablePathForAttachment(fileName);
		await app.vault.createBinary(path, buffer);
		return path;
	}

	const dir = folder.replace(/\/+$/, '');
	if (!app.vault.getAbstractFileByPath(dir)) {
		try {
			await app.vault.createFolder(dir);
		} catch (err) {
			// Folder may have been created concurrently; ignore "already exists" errors.
			const message = err instanceof Error ? err.message : String(err);
			if (!/already exists/i.test(message)) {
				throw err;
			}
		}
	}

	let path = `${dir}/${fileName}`;
	let suffix = 1;
	while (app.vault.getAbstractFileByPath(path)) {
		path = `${dir}/${baseName}-${suffix}.${ext}`;
		suffix += 1;
	}

	await app.vault.createBinary(path, buffer);
	return path;
}

export interface ExportContext {
	app: App;
	defaultScale: number;
	folder: string;
	baseName: string;
}

export async function exportDiagram(
	ctx: ExportContext,
	svg: SVGSVGElement,
	format: 'svg' | 'png',
	scale: number,
	mode: 'default' | 'saveAs' = 'default',
): Promise<void> {
	try {
		const svgString = serializeStyledSvg(svg);
		const data: string | Blob = format === 'png' ? await svgToPngBlob(svgString, scale) : svgString;
		const strategy = resolveSaveStrategy({
			isDesktop: Platform.isDesktopApp,
			mode,
			canDialog: typeof (window as any).showSaveFilePicker === 'function',
		});
		let where: string;
		if (strategy === 'dialog') {
			where = await saveViaDialog(data, format, ctx.baseName);
		} else if (strategy === 'os') {
			where = await saveToOsFolder(data, format, ctx.baseName, ctx.folder);
		} else {
			where = await saveDiagram(ctx.app, data, format, ctx.baseName, ''); // vault: attachment folder (ctx.folder is an OS path, not a vault path)
		}
		new Notice(`Diagram exported to ${where}`);
	} catch (err) {
		if (err instanceof Error && err.name === 'AbortError') return; // user cancelled the Save-as dialog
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
			.onClick(() => exportDiagram(ctx, svg, 'svg', 1, 'default')));

	for (const s of [1, 2, 3, 4]) {
		menu.addItem((item) =>
			item.setTitle(`Export PNG ${s}×`).setIcon('image-file')
				.setChecked(s === ctx.defaultScale)
				.onClick(() => exportDiagram(ctx, svg, 'png', s, 'default')));
	}

	menu.addSeparator();

	menu.addItem((item) =>
		item.setTitle('Save SVG as…').setIcon('save')
			.onClick(() => exportDiagram(ctx, svg, 'svg', 1, 'saveAs')));

	menu.addItem((item) =>
		item.setTitle('Save PNG as…').setIcon('save')
			.onClick(() => exportDiagram(ctx, svg, 'png', ctx.defaultScale, 'saveAs')));

	menu.showAtMouseEvent(evt);
}
