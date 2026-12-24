import { Plugin } from 'obsidian';
import {
	PrettyMermaidSettings,
	DEFAULT_SETTINGS,
	VALID_THEMES,
} from './types';
import { generateThemeCss, THEME_INKS } from './themes';
import { clearContrastRepairs, enforceLabelContrast, hasAuthorColor } from './contrast';
import { DiagramButtons } from './zoom';
import { PrettyMermaidSettingTab } from './settings';

export { serializeStyledSvg, inlineSelfContainedStyles, svgToPngBlob, saveDiagram, exportDiagram, showExportMenu, resolveSaveStrategy, saveToOsFolder, resolveCssVars } from './export';

export default class PrettyMermaidPlugin extends Plugin {
	settings: PrettyMermaidSettings = { ...DEFAULT_SETTINGS };
	private mutationObserver: MutationObserver | null = null;
	private themeObserver: MutationObserver | null = null;
	private mutationDebounceTimer: ReturnType<typeof setTimeout> | null = null;
	private svgWaitObservers: MutationObserver[] = [];
	private diagramButtons = new DiagramButtons();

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

		element.addClass('pretty-mermaid-enhanced');
		element.addClass(`pretty-mermaid-${this.settings.theme}`);
		this.applyMermaidTheme();
		// After the theme rule, so it grades the colors actually on screen.
		enforceLabelContrast(element, THEME_INKS[this.settings.theme], hasAuthorColor);
		this.diagramButtons.addExportButton(element, () => this.buildExportContext());
	}

	private buildExportContext(): import('./export').ExportContext {
		const active = this.app.workspace.getActiveFile();
		const base = active ? active.basename : 'diagram';
		return {
			app: this.app,
			defaultScale: this.settings.exportScale,
			folder: this.settings.exportFolder,
			baseName: `${base}-mermaid`,
		};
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

	private removePrettyMermaidStyles() {
		const enhancedElements = document.querySelectorAll('.pretty-mermaid-enhanced');
		enhancedElements.forEach((el) => {
			clearContrastRepairs(el as HTMLElement);
			el.querySelectorAll('.pretty-mermaid-download-btn').forEach((btn) => btn.remove());
			el.removeClass('pretty-mermaid-zoomable');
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
