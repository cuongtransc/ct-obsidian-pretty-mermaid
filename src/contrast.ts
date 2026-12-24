/**
 * Last line of defense for label readability.
 *
 * Label and backdrop colors are coordinated pairs, and they come from more than
 * one source: the theme variables, the renderer and the diagram author. When one
 * half is changed without the other, a label can end up unreadable, and no
 * stylesheet can know every pair in advance.
 *
 * So this pass names no renderer markup. It measures what was actually rendered
 * (each glyph against the shape behind it) and repairs only what a reader could
 * not read. A surface nobody enumerated cannot hide from it.
 */

/** WCAG AA for body text. */
const MIN_RATIO = 4.5;

/** Marks a fill this pass forced, so it can be undone. */
const FIXED_ATTR = 'data-pm-contrast-fixed';

const BACKDROP_TAGS = new Set(['rect', 'circle', 'ellipse', 'polygon', 'path']);

type Rgb = [number, number, number];

interface Backdrop {
	el: Element;
	color: Rgb;
	/** 0–1: how much of `color` covers what is behind the shape. */
	alpha: number;
	box: DOMRect;
	area: number;
}

export function parseColor(value: string | null | undefined): Rgb | null {
	if (!value) return null;
	const rgb = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.%]+))?/.exec(value);
	if (rgb) {
		// A fully transparent color is not something a reader sees.
		if (rgb[4] !== undefined && parseFloat(rgb[4]) === 0) return null;
		return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
	}
	const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
	if (!hex) return null;
	const h = hex[1].length === 3 ? hex[1].replace(/./g, (c) => c + c) : hex[1];
	return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** The alpha channel of a computed color; 1 when it has none. */
function colorAlpha(value: string): number {
	const alpha = /rgba\(.*[,/]\s*([\d.]+)\s*\)/.exec(value);
	return alpha ? Number(alpha[1]) : 1;
}

function relativeLuminance([r, g, b]: Rgb): number {
	const channel = (c: number) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	};
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(fg: Rgb, bg: Rgb): number {
	const a = relativeLuminance(fg);
	const b = relativeLuminance(bg);
	const [hi, lo] = a > b ? [a, b] : [b, a];
	return (hi + 0.05) / (lo + 0.05);
}

/** Product of `opacity` from `el` up to and including `svg`. */
function groupOpacity(el: Element, svg: SVGElement): number {
	let opacity = 1;
	for (let node: Element | null = el; node; node = node === svg ? null : node.parentElement) {
		opacity *= Number(getComputedStyle(node).opacity);
	}
	return opacity;
}

/** Every filled shape that could sit behind a label, with its on-screen box. */
function collectBackdrops(svg: SVGElement): Backdrop[] {
	const out: Backdrop[] = [];
	svg.querySelectorAll('rect, circle, ellipse, polygon, path').forEach((el) => {
		if (!BACKDROP_TAGS.has(el.tagName.toLowerCase())) return;
		const { fill, fillOpacity } = getComputedStyle(el);
		const color = parseColor(fill);
		if (!color) return;
		const alpha = colorAlpha(fill) * Number(fillOpacity) * groupOpacity(el, svg);
		if (alpha <= 0) return;
		const box = el.getBoundingClientRect();
		if (box.width <= 0 || box.height <= 0) return;
		out.push({ el, color, alpha, box, area: box.width * box.height });
	});
	return out;
}

/**
 * The elements that actually paint glyphs. A <tspan> paints over its parent
 * <text>, so when one is present the <text> is not what the reader sees — which
 * is precisely how white note text survived on a repainted yellow note box.
 */
function collectCarriers(svg: SVGElement): Element[] {
	const out: Element[] = [];
	svg.querySelectorAll('text').forEach((textEl) => {
		const tspans = textEl.querySelectorAll('tspan');
		if (tspans.length) out.push(...Array.from(tspans));
		else out.push(textEl);
	});
	return out;
}

/**
 * The color a reader sees behind the glyph's center: every filled shape that
 * contains it, painted over `base` from the largest to the smallest. Smallest
 * last matters: a node rect and the cluster rect around it both contain the
 * label, and the node is what the text sits on. A translucent shape only tints
 * what is behind it. Null when nothing opaque lies behind the glyph.
 */
function backdropFor(carrier: Element, box: DOMRect, backdrops: Backdrop[], base: Rgb | null): Rgb | null {
	const cx = box.left + box.width / 2;
	const cy = box.top + box.height / 2;
	const behind = backdrops
		.filter((b) => b.el !== carrier && !b.el.contains(carrier))
		.filter((b) => cx >= b.box.left && cx <= b.box.right && cy >= b.box.top && cy <= b.box.bottom)
		.sort((a, b) => b.area - a.area);
	let seen = base;
	for (const { color, alpha } of behind) {
		if (alpha >= 1) seen = color;
		else if (seen) seen = seen.map((under, i) => under + (color[i] - under) * alpha) as Rgb;
	}
	return seen;
}

/** The candidate that reads best against this backdrop. */
function pickInk(candidates: Rgb[], bg: Rgb): { ink: Rgb; ratio: number } {
	let best = { ink: candidates[0], ratio: contrastRatio(candidates[0], bg) };
	for (const ink of candidates.slice(1)) {
		const ratio = contrastRatio(ink, bg);
		if (ratio > best.ratio) best = { ink, ratio };
	}
	return best;
}

/**
 * Whether the diagram author chose this label's color: a literal inline `fill`
 * or `color` on the label or its `text`. A `var(...)` value is the renderer's.
 */
export function hasAuthorColor(el: Element): boolean {
	return [el, el.closest('text')].some((node) => {
		if (!node) return false;
		const { style } = node as SVGElement;
		return ['fill', 'color'].some((prop) => {
			const value = style.getPropertyValue(prop);
			return value !== '' && !value.includes('var(');
		});
	});
}

/** Undo every repair under `container`. */
export function clearContrastRepairs(container: HTMLElement): void {
	container.querySelectorAll(`[${FIXED_ATTR}]`).forEach((el) => {
		(el as HTMLElement).style.removeProperty('fill');
		el.removeAttribute(FIXED_ATTR);
	});
}

/**
 * Repaint any label a reader could not read, in place.
 *
 * `inks` are the theme's two label colors — the one meant for light backdrops
 * and the one meant for dark. Whichever reads better against the measured
 * backdrop wins, so a repair still looks like the active theme rather than
 * dropping to raw black or white.
 *
 * A label `isUserStyled` accepts is left alone: a color the author wrote is the
 * author's call, even when it is hard to read.
 */
export function enforceLabelContrast(
	container: HTMLElement,
	inks: { onLight: string; onDark: string },
	isUserStyled: (el: Element) => boolean
): void {
	const svg = container.querySelector(':scope > svg');
	if (!svg) return;

	// Re-measure from the diagram's own colors, not from a previous run's repair:
	// otherwise a dark-mode toggle would grade this pass against its own output.
	clearContrastRepairs(container);

	const themeInks: Rgb[] = [];
	const onLight = parseColor(inks.onLight);
	const onDark = parseColor(inks.onDark);
	if (onLight) themeInks.push(onLight);
	if (onDark) themeInks.push(onDark);
	if (!themeInks.length) return;

	// A mid-tone backdrop admits neither of a theme's two inks at AA — a gitGraph
	// branch label on mid-gray is the case in practice. Pure black or white
	// always clears one side of it, so keep them as an escalation the theme inks
	// get first refusal on.
	const lastResort: Rgb[] = [[0, 0, 0], [255, 255, 255]];

	const backdrops = collectBackdrops(svg as SVGElement);
	const containerBg = parseColor(getComputedStyle(container).backgroundColor);

	collectCarriers(svg as SVGElement).forEach((el) => {
		if (!(el.textContent || '').trim()) return;
		if (isUserStyled(el)) return;

		const box = el.getBoundingClientRect();
		if (box.width <= 0 || box.height <= 0) return;

		const fg = parseColor(getComputedStyle(el).fill);
		if (!fg) return;

		const bg = backdropFor(el, box, backdrops, containerBg);
		if (!bg) return;
		const current = contrastRatio(fg, bg);
		if (current >= MIN_RATIO) return;

		let best = pickInk(themeInks, bg);
		if (best.ratio < MIN_RATIO) {
			const escalated = pickInk(themeInks.concat(lastResort), bg);
			if (escalated.ratio > best.ratio) best = escalated;
		}
		// Only swap if it is an actual improvement — never make a label worse.
		if (best.ratio <= current) return;

		(el as HTMLElement).style.setProperty('fill', `rgb(${best.ink.join(', ')})`, 'important');
		el.setAttribute(FIXED_ATTR, '');
	});
}
