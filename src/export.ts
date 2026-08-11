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
