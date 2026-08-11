import { Notice, Menu } from 'obsidian';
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

	// Resolve the current computed font-family from the live diagram so exported
	// text matches what the user sees on-screen (CSS variables don't survive standalone).
	const sample = svg.querySelector('text, tspan, .nodeLabel, .edgeLabel, .label, foreignObject') ?? svg;
	const fontFamily = getComputedStyle(sample).fontFamily;
	const rootColor = getComputedStyle(svg).color;

	// Embed theme CSS so fonts/background render outside Obsidian.
	const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
	const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
	let styleText = themeCss;
	if (fontFamily) {
		const esc = fontFamily.replace(/[\n\r]/g, ' ');
		const fontRule = `text,tspan,.nodeLabel,.edgeLabel,.label,foreignObject div,foreignObject span,foreignObject p{font-family:${esc} !important;}`;
		styleText = themeCss + '\n' + fontRule;
		clone.style.setProperty('font-family', fontFamily);
	}
	style.textContent = styleText;
	defs.appendChild(style);
	clone.insertBefore(defs, clone.firstChild);

	// Inline color on HTML labels inside <foreignObject> (flowchart node labels),
	// since their color also comes from a CSS variable that won't survive standalone.
	const liveHtml = svg.querySelectorAll('foreignObject div, foreignObject span, foreignObject p');
	const cloneHtml = clone.querySelectorAll('foreignObject div, foreignObject span, foreignObject p');
	for (let i = 0; i < liveHtml.length && i < cloneHtml.length; i++) {
		const el = cloneHtml[i] as HTMLElement;
		if (!el.style.color) el.style.color = getComputedStyle(liveHtml[i]).color;
	}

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
