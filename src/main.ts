import { Plugin } from 'obsidian';
import {
	PrettyMermaidSettings,
	ColorPalette,
	DEFAULT_SETTINGS,
	VALID_THEMES,
	USER_STYLED_ATTR,
	USER_SCAN_ATTR,
} from './types';
import { getActivePalette, generateThemeCss, THEME_INKS } from './themes';
import { enforceLabelContrast } from './contrast';
import { ZoomModal } from './zoom';
import { PrettyMermaidSettingTab } from './settings';

export { serializeStyledSvg, inlineSelfContainedStyles, svgToPngBlob, saveDiagram, exportDiagram, showExportMenu, resolveSaveStrategy, saveToOsFolder } from './export';

export default class PrettyMermaidPlugin extends Plugin {
	settings: PrettyMermaidSettings = { ...DEFAULT_SETTINGS };
	private mutationObserver: MutationObserver | null = null;
	private themeObserver: MutationObserver | null = null;
	private mutationDebounceTimer: ReturnType<typeof setTimeout> | null = null;
	private svgWaitObservers: MutationObserver[] = [];
	private zoomModal = new ZoomModal();

	async onload() {
		await this.loadSettings();

		this.addSettingTab(new PrettyMermaidSettingTab(this.app, this));

		this.registerMarkdownPostProcessor((element) => {
			if (this.settings.enabled) {
				this.processMermaidDiagrams(element);
			}
		});

		this.registerEvent(
			this.app.workspace.on('active-leaf-change', () => {
				if (this.settings.enabled) {
					setTimeout(() => {
						this.refreshAllMermaidDiagrams();
					}, 200);
				}
			})
		);

		this.setupMutationObserver();
		this.setupThemeObserver();

		console.log('Pretty Mermaid plugin loaded');
	}

	onunload() {
		this.removePrettyMermaidStyles();

		if (this.mutationDebounceTimer) {
			clearTimeout(this.mutationDebounceTimer);
			this.mutationDebounceTimer = null;
		}

		if (this.mutationObserver) {
			this.mutationObserver.disconnect();
			this.mutationObserver = null;
		}

		if (this.themeObserver) {
			this.themeObserver.disconnect();
			this.themeObserver = null;
		}

		this.svgWaitObservers.forEach((obs) => obs.disconnect());
		this.svgWaitObservers = [];
		document.querySelectorAll('[data-pm-observing]').forEach((el) => {
			el.removeAttribute('data-pm-observing');
		});

		this.zoomModal.close();

		console.log('Pretty Mermaid plugin unloaded');
	}

	async loadSettings() {
		const data = await this.loadData();
		this.settings = { ...DEFAULT_SETTINGS };
		if (data && typeof data === 'object' && !Array.isArray(data)) {
			if (typeof data.enabled === 'boolean') {
				this.settings.enabled = data.enabled;
			}
			if (typeof data.theme === 'string' && VALID_THEMES.includes(data.theme as PrettyMermaidSettings['theme'])) {
				this.settings.theme = data.theme as PrettyMermaidSettings['theme'];
			}
			if (typeof data.exportScale === 'number' && [1, 2, 3, 4].includes(data.exportScale)) {
				this.settings.exportScale = data.exportScale;
			}
			if (typeof data.exportFolder === 'string') {
				this.settings.exportFolder = data.exportFolder;
			}
		}
	}

	async saveSettings() {
		await this.saveData(this.settings);
		this.refreshAllMermaidDiagrams();
	}

	private processMermaidDiagrams(element: HTMLElement) {
		const mermaidElements = element.querySelectorAll('.mermaid');
		mermaidElements.forEach((mermaidEl) => {
			this.enhanceMermaidDiagram(mermaidEl as HTMLElement);
		});
	}

	private isSvgReady(element: HTMLElement): boolean {
		const svg = element.querySelector('svg');
		return svg !== null && svg.childElementCount > 0;
	}

	private enhanceMermaidDiagram(element: HTMLElement) {
		if (element.hasClass('pretty-mermaid-enhanced')) {
			return;
		}

		if (!this.isSvgReady(element)) {
			this.observeUntilSvgReady(element);
			return;
		}

		this.markUserStyledElements(element);
		element.addClass('pretty-mermaid-enhanced');
		element.addClass(`pretty-mermaid-${this.settings.theme}`);
		this.applyMermaidTheme();
		this.applyMultiColorElements(element);
		this.fixLabelClipping(element);
		// Last, and deliberately so: it grades the finished picture, including
		// every repaint the two passes above just made.
		enforceLabelContrast(element, THEME_INKS[this.settings.theme], (el) => this.isUserStyled(el));
		this.zoomModal.addExpandButton(element);
		this.zoomModal.addExportButton(element, () => this.buildExportContext());
	}

	/**
	 * Mermaid sizes each label's <foreignObject> to fit its text measured in
	 * Mermaid's own font at normal weight. The plugin then restyles that text with a
	 * wider font (and bold titles), so it renders past the fixed foreignObject width
	 * and gets clipped — a foreignObject clips its content regardless of CSS
	 * `overflow`, so the container itself must grow. Widen each foreignObject to fit
	 * its rendered content and shift it left by half the delta to keep it centered.
	 * Only ever grows, so re-running on refresh is idempotent.
	 */
	private fixLabelClipping(element: HTMLElement) {
		const svg = element.querySelector('svg');
		if (!svg) return;

		svg.querySelectorAll('foreignObject').forEach((fo) => {
			const inner = fo.firstElementChild as HTMLElement | null;
			if (!inner) return;

			const foreignObject = fo as SVGForeignObjectElement;
			const current = foreignObject.width.baseVal.value;
			const content = inner.scrollWidth;
			if (current <= 0 || content <= current) return;

			// Grow the foreignObject only, not the enclosing node rect. Mermaid's rect
			// padding absorbs the small font-substitution overflow in practice; in the
			// rare case the overflow exceeds that padding the text overhangs the fill by
			// a few px — still far better than mid-word clipping, and resizing the rect
			// risks colliding with neighbours in the already-fixed layout.
			const newWidth = content + 4;
			const delta = newWidth - current;
			const x = foreignObject.x.baseVal.value;
			foreignObject.setAttribute('width', String(newWidth));
			foreignObject.setAttribute('x', String(x - delta / 2));
		});
	}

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

	/**
	 * Tag elements whose colors come from a diagram-author `style` / `classDef`
	 * directive, so the palette pass leaves them alone.
	 *
	 * An author directive lands inline as `fill`/`stroke` on the shape and `color`
	 * on the label. The plugin can repaint the shape but not the label — Mermaid
	 * scopes the label color behind an id selector — so recoloring half the pair
	 * leaves white label text on a pastel fill. A node counts as user-styled if
	 * either half of the pair is.
	 *
	 * Presence of an inline value is NOT enough to identify one: Mermaid writes
	 * plain inline defaults of its own (`stroke` on `g.actor-man`, `fill: none`
	 * on `.messageLine0`). It marks author directives `!important` so they beat
	 * its own theme stylesheet, and that priority is the discriminator. Reading
	 * mere presence is what made an earlier attempt at this tag every diagram.
	 */
	private markUserStyledElements(element: HTMLElement) {
		const svg = element.querySelector('svg');
		if (!svg) return;

		// Scan once per rendered SVG. After the palette pass has run, the plugin's
		// own inline fills look exactly like author ones, so re-scanning on a
		// refresh (theme switch, dark-mode toggle) would freeze every node at its
		// current color. Marks therefore survive removePrettyMermaidStyles(); a
		// genuine Mermaid re-render replaces the SVG and gets a fresh scan.
		if (svg.hasAttribute(USER_SCAN_ATTR)) return;
		svg.setAttribute(USER_SCAN_ATTR, '');

		svg.querySelectorAll('[style]').forEach((el) => {
			const style = (el as HTMLElement).style;
			const authored = (prop: string) => style.getPropertyPriority(prop) === 'important';
			if (authored('fill') || authored('stroke') || authored('color')) {
				el.setAttribute(USER_STYLED_ATTR, '');
			}
		});

		// Promote each mark to its NEAREST enclosing group only. Asking a group
		// whether it *contains* a mark would let one styled node inside a subgraph
		// mark the whole cluster and strip its palette background.
		svg.querySelectorAll(`[${USER_STYLED_ATTR}]`).forEach((el) => {
			const group = el.closest('.node, .cluster, .classGroup, .statediagram-state');
			if (group) group.setAttribute(USER_STYLED_ATTR, '');
		});
	}

	/** True when the element, or the node/cluster containing it, is author-styled. */
	private isUserStyled(el: Element): boolean {
		return el.closest(`[${USER_STYLED_ATTR}]`) !== null;
	}

	private observeUntilSvgReady(element: HTMLElement) {
		if (element.hasAttribute('data-pm-observing')) return;
		element.setAttribute('data-pm-observing', '');

		const observer = new MutationObserver(() => {
			if (this.isSvgReady(element)) {
				observer.disconnect();
				element.removeAttribute('data-pm-observing');
				this.enhanceMermaidDiagram(element);
			}
		});
		observer.observe(element, { childList: true, subtree: true });
		this.svgWaitObservers.push(observer);
	}

	private applyMermaidTheme() {
		const styleId = `pretty-mermaid-theme-${this.settings.theme}`;
		let styleElement = document.getElementById(styleId);

		if (!styleElement) {
			styleElement = document.createElement('style');
			styleElement.id = styleId;
			document.head.appendChild(styleElement);
		}

		styleElement.textContent = generateThemeCss(this.settings.theme);
	}

	private applyMultiColorElements(element: HTMLElement) {
		const svg = element.querySelector('svg');
		if (!svg) return;

		const palette = getActivePalette(this.settings.theme);

		this.colorElements(svg, 'rect.actor', palette, true);

		const actorLines = svg.querySelectorAll('line.actor-line');
		actorLines.forEach((line, index) => {
			if (this.isUserStyled(line)) return;
			const colorIndex = index % palette.length;
			const [, stroke] = palette[colorIndex];
			(line as SVGLineElement).style.setProperty('stroke', stroke, 'important');
			(line as SVGLineElement).style.setProperty('stroke-width', '1.5px', 'important');
			(line as SVGLineElement).style.setProperty('stroke-dasharray', '4,4', 'important');
		});

		this.colorFlowchartNodes(svg, palette);
		this.colorElements(svg, '.classGroup rect', palette, false);
		this.colorElements(svg, '.statediagram-state rect', palette, false);
		this.colorGanttTasks(svg, palette);
		this.colorElements(svg, '.cluster rect', palette, false);
	}

	private colorElements(
		svg: SVGElement | Element,
		selector: string,
		palette: ColorPalette,
		hasTopBottom: boolean
	) {
		const elements = svg.querySelectorAll(selector);
		if (elements.length === 0) return;

		const count = hasTopBottom ? Math.ceil(elements.length / 2) : elements.length;

		elements.forEach((el, index) => {
			if (this.isUserStyled(el)) return;
			const itemIndex = hasTopBottom ? (index % count) : index;
			const colorIndex = itemIndex % palette.length;
			const [fill, stroke] = palette[colorIndex];
			const svgEl = el as SVGElement;
			svgEl.style.setProperty('fill', fill, 'important');
			svgEl.style.setProperty('stroke', stroke, 'important');
		});
	}

	private colorFlowchartNodes(svg: SVGElement | Element, palette: ColorPalette) {
		const nodes = svg.querySelectorAll('.node');
		nodes.forEach((node, index) => {
			if (this.isUserStyled(node)) return;
			const colorIndex = index % palette.length;
			const [fill, stroke] = palette[colorIndex];
			const shapes = node.querySelectorAll('rect, circle, ellipse, polygon');
			shapes.forEach((shape) => {
				(shape as SVGElement).style.setProperty('fill', fill, 'important');
				(shape as SVGElement).style.setProperty('stroke', stroke, 'important');
			});
		});
	}

	private colorGanttTasks(svg: SVGElement | Element, palette: ColorPalette) {
		for (let i = 0; i <= 11; i++) {
			const tasks = svg.querySelectorAll(`.task${i}`);
			tasks.forEach((task) => {
				if (this.isUserStyled(task)) return;
				const colorIndex = i % palette.length;
				const [fill, stroke] = palette[colorIndex];
				(task as SVGElement).style.setProperty('fill', fill, 'important');
				(task as SVGElement).style.setProperty('stroke', stroke, 'important');
			});
		}
	}

	private removePrettyMermaidStyles() {
		const enhancedElements = document.querySelectorAll('.pretty-mermaid-enhanced');
		enhancedElements.forEach((el) => {
			el.removeClass('pretty-mermaid-enhanced');
			el.removeClass('pretty-mermaid-classic');
			el.removeClass('pretty-mermaid-monochrome');
		});

		const styleElements = document.querySelectorAll('style[id^="pretty-mermaid-theme-"]');
		styleElements.forEach((el) => el.remove());
	}

	private refreshAllMermaidDiagrams() {
		this.removePrettyMermaidStyles();

		const allMermaidElements = document.querySelectorAll('.mermaid');
		allMermaidElements.forEach((mermaidEl) => {
			if (this.settings.enabled) {
				this.enhanceMermaidDiagram(mermaidEl as HTMLElement);
			}
		});
	}

	private setupMutationObserver() {
		this.mutationObserver = new MutationObserver((mutations) => {
			if (!this.settings.enabled) return;

			let shouldProcess = false;

			mutations.forEach((mutation) => {
				if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
					mutation.addedNodes.forEach((node) => {
						if (node.nodeType === Node.ELEMENT_NODE) {
							const element = node as HTMLElement;

							if (element.classList.contains('mermaid')) {
								shouldProcess = true;
							}

							if (element.querySelectorAll && element.querySelectorAll('.mermaid').length > 0) {
								shouldProcess = true;
							}

							// Detect SVG being injected into an already-existing .mermaid container
							if (element.tagName === 'svg' || element.tagName === 'SVG') {
								const parent = element.closest('.mermaid');
								if (parent && !parent.classList.contains('pretty-mermaid-enhanced')) {
									shouldProcess = true;
								}
							}
						}
					});
				}
			});

			if (shouldProcess) {
				if (this.mutationDebounceTimer) {
					clearTimeout(this.mutationDebounceTimer);
				}
				this.mutationDebounceTimer = setTimeout(() => {
					this.mutationDebounceTimer = null;
					this.processMermaidDiagrams(document.body);
				}, 100);
			}
		});

		this.mutationObserver.observe(document.body, {
			childList: true,
			subtree: true
		});
	}

	private setupThemeObserver() {
		this.themeObserver = new MutationObserver((mutations) => {
			for (const mutation of mutations) {
				if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
					if (this.settings.enabled) {
						setTimeout(() => {
							this.refreshAllMermaidDiagrams();
						}, 100);
					}
					break;
				}
			}
		});

		this.themeObserver.observe(document.body, {
			attributes: true,
			attributeFilter: ['class'],
		});
	}
}
