import { Plugin } from 'obsidian';
import { PrettyMermaidSettings, ColorPalette, DEFAULT_SETTINGS, VALID_THEMES } from './types';
import { getActivePalette, generateThemeCss } from './themes';
import { ZoomModal } from './zoom';
import { PrettyMermaidSettingTab } from './settings';

export default class PrettyMermaidPlugin extends Plugin {
	settings: PrettyMermaidSettings;
	private mutationObserver: MutationObserver | null = null;
	private themeObserver: MutationObserver | null = null;
	private mutationDebounceTimer: ReturnType<typeof setTimeout> | null = null;
	private zoomModal = new ZoomModal();

	async onload() {
		await this.loadSettings();

		this.addSettingTab(new PrettyMermaidSettingTab(this.app, this));

		this.registerMarkdownPostProcessor((element) => {
			if (this.settings.enabled) {
				this.processMermaidDiagrams(element);
				setTimeout(() => {
					this.processMermaidDiagrams(element);
				}, 100);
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

	private enhanceMermaidDiagram(element: HTMLElement) {
		if (element.hasClass('pretty-mermaid-enhanced')) {
			return;
		}

		this.markUserStyledElements(element);
		element.addClass('pretty-mermaid-enhanced');
		element.addClass(`pretty-mermaid-${this.settings.theme}`);
		this.applyMermaidTheme();
		this.applyMultiColorElements(element);
		this.expandSvgViewBox(element);
		this.zoomModal.addExpandButton(element);
	}

	private expandSvgViewBox(element: HTMLElement) {
		const svg = element.querySelector('svg');
		if (!svg) return;

		const margin = 10;
		let viewBox = svg.getAttribute('viewBox');

		if (!viewBox) {
			const w = parseFloat(svg.getAttribute('width') || '0');
			const h = parseFloat(svg.getAttribute('height') || '0');
			if (w === 0 || h === 0) return;
			viewBox = `0 0 ${w} ${h}`;
		}

		const parts = viewBox.split(/[\s,]+/).map(Number);
		if (parts.length !== 4 || parts.some(isNaN)) return;

		const [x, y, w, h] = parts;
		svg.setAttribute('viewBox', `${x - margin} ${y - margin} ${w + margin * 2} ${h + margin * 2}`);
	}

	private markUserStyledElements(element: HTMLElement) {
		const svg = element.querySelector('svg');
		if (!svg) return;

		svg.querySelectorAll('[style]').forEach((el) => {
			const style = (el as HTMLElement).style;
			if (style.fill || style.stroke) {
				el.setAttribute('data-pm-user-styled', '');
			}
		});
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
			if (line.hasAttribute('data-pm-user-styled')) return;
			const colorIndex = index % palette.length;
			const [, stroke] = palette[colorIndex];
			(line as SVGLineElement).style.stroke = stroke;
			(line as SVGLineElement).style.strokeWidth = '1.5px';
			(line as SVGLineElement).style.strokeDasharray = '4,4';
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
			if (el.hasAttribute('data-pm-user-styled')) return;
			const itemIndex = hasTopBottom ? (index % count) : index;
			const colorIndex = itemIndex % palette.length;
			const [fill, stroke] = palette[colorIndex];
			const svgEl = el as SVGElement;
			svgEl.style.fill = fill;
			svgEl.style.stroke = stroke;
		});
	}

	private colorFlowchartNodes(svg: SVGElement | Element, palette: ColorPalette) {
		const nodes = svg.querySelectorAll('.node');
		nodes.forEach((node, index) => {
			const colorIndex = index % palette.length;
			const [fill, stroke] = palette[colorIndex];
			const shapes = node.querySelectorAll('rect, circle, ellipse, polygon');
			shapes.forEach((shape) => {
				if (shape.hasAttribute('data-pm-user-styled')) return;
				(shape as SVGElement).style.fill = fill;
				(shape as SVGElement).style.stroke = stroke;
			});
		});
	}

	private colorGanttTasks(svg: SVGElement | Element, palette: ColorPalette) {
		for (let i = 0; i <= 11; i++) {
			const tasks = svg.querySelectorAll(`.task${i}`);
			tasks.forEach((task) => {
				if (task.hasAttribute('data-pm-user-styled')) return;
				const colorIndex = i % palette.length;
				const [fill, stroke] = palette[colorIndex];
				(task as SVGElement).style.fill = fill;
				(task as SVGElement).style.stroke = stroke;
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
