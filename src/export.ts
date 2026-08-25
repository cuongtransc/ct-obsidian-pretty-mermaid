import { Notice, Menu, Platform } from 'obsidian';
import type { App } from 'obsidian';

/**
 * Embed everything a diagram needs to render correctly once detached from
 * Obsidian's stylesheets — reading the resolved styles from `source` and writing
 * them onto `target`.
 *
 * `source` and `target` may be the same element (mutate a live SVG in place, for
 * downstream consumers like PDF export) or `target` may be a clone of `source`
 * (for standalone serialization).
 *
 * The plugin's palette already lives as inline `!important` styles on the shapes
 * (see main.ts), so a clone carries the colors; this only adds what does NOT
 * survive detachment: the theme CSS (fonts/background) plus computed font
 * weight/style/color that come from stylesheets rather than inline attributes.
 *
 * Idempotent: it reuses its own single `<style data-pm-embedded>` instead of
 * stacking duplicates on repeated calls, and never overwrites an already-inlined
 * value.
 */
function embedComputedStyles(source: SVGSVGElement, target: SVGSVGElement, themeCss: string): void {
	// Resolve the current computed font-family from the live diagram so exported
	// text matches what the user sees on-screen (CSS variables don't survive standalone).
	const sample = source.querySelector('text, tspan, .nodeLabel, .edgeLabel, .label, foreignObject') ?? source;
	const fontFamily = getComputedStyle(sample).fontFamily;

	let styleText = themeCss;
	if (fontFamily) {
		const esc = fontFamily.replace(/[\n\r]/g, ' ');
		const fontRule = `text,tspan,.nodeLabel,.edgeLabel,.label,foreignObject div,foreignObject span,foreignObject p{font-family:${esc} !important;}`;
		styleText = themeCss + '\n' + fontRule;
		target.style.setProperty('font-family', fontFamily);
	}

	// Embed theme CSS so fonts/background render outside Obsidian. Reuse our own
	// <style> if one is already present so repeated in-place calls don't stack copies.
	let style: Element | null = target.querySelector('style[data-pm-embedded]');
	if (!style) {
		const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
		style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
		style.setAttribute('data-pm-embedded', '');
		defs.appendChild(style);
		target.insertBefore(defs, target.firstChild);
	}
	style.textContent = styleText;

	// Inline per-element font weight/style from the live diagram. Bold/italic labels get
	// their weight from theme CSS (not inline), so without copying it here the exported
	// text would flatten to normal weight. Covers SVG <text>/<tspan> (used by sequence,
	// class, etc.) and the HTML labels inside <foreignObject> (flowchart node/edge labels).
	// Only inline non-default weight/style, so the output isn't bloated with a redundant
	// `font-weight:400; font-style:normal` on every normal-weight text node.
	const liveText = source.querySelectorAll('text, tspan');
	const targetText = target.querySelectorAll('text, tspan');
	for (let i = 0; i < liveText.length && i < targetText.length; i++) {
		const el = targetText[i] as SVGElement;
		const cs = getComputedStyle(liveText[i]);
		if (!el.style.fontWeight && cs.fontWeight !== '400') el.style.setProperty('font-weight', cs.fontWeight);
		if (!el.style.fontStyle && cs.fontStyle !== 'normal') el.style.setProperty('font-style', cs.fontStyle);
	}

	// HTML labels inside <foreignObject>: also inline color, since it comes from a CSS
	// variable that won't survive standalone.
	const liveHtml = source.querySelectorAll('foreignObject div, foreignObject span, foreignObject p');
	const targetHtml = target.querySelectorAll('foreignObject div, foreignObject span, foreignObject p');
	for (let i = 0; i < liveHtml.length && i < targetHtml.length; i++) {
		const el = targetHtml[i] as HTMLElement;
		const cs = getComputedStyle(liveHtml[i]);
		if (!el.style.color) el.style.color = cs.color;
		if (!el.style.fontWeight && cs.fontWeight !== '400') el.style.fontWeight = cs.fontWeight;
		if (!el.style.fontStyle && cs.fontStyle !== 'normal') el.style.fontStyle = cs.fontStyle;
	}
}

/**
 * Mutate a live diagram SVG in place so it is fully self-contained — carrying its
 * own theme CSS and resolved font styling — and therefore renders correctly when
 * a downstream consumer (PDF export, "copy as SVG") detaches it from Obsidian's
 * stylesheets.
 */
export function inlineSelfContainedStyles(svg: SVGSVGElement, themeCss: string): void {
	embedComputedStyles(svg, svg, themeCss);
}

/**
 * Serialize a rendered Mermaid SVG into a standalone, self-contained SVG string.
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

	// Read resolved styles from the live diagram, write them onto the clone.
	embedComputedStyles(svg, clone, themeCss);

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
	mode: 'default' | 'saveAs' = 'default',
): Promise<void> {
	try {
		const svgString = serializeStyledSvg(svg, ctx.themeCss);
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
