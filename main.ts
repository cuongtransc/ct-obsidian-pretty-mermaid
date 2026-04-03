import { App, Plugin, PluginSettingTab, Setting } from 'obsidian';

interface PrettyMermaidSettings {
	enabled: boolean;
	theme: 'classic' | 'monochrome';
}

const VALID_THEMES: ReadonlyArray<PrettyMermaidSettings['theme']> = ['classic', 'monochrome'];

const DEFAULT_SETTINGS: PrettyMermaidSettings = {
	enabled: true,
	theme: 'classic',
}

// Multi-color palettes: [fill, stroke] pairs per theme
type ColorPalette = Array<[string, string]>;

interface ThemePalettes {
	light: ColorPalette;
	dark: ColorPalette;
}

const THEME_PALETTES: Record<PrettyMermaidSettings['theme'], ThemePalettes> = {
	classic: {
		light: [
			['#ECECFF', '#9370DB'],  // purple
			['#ffffde', '#aaaa33'],  // yellow-green
			['#E8F5E9', '#4CAF50'],  // green
			['#FFF3E0', '#FF9800'],  // orange
			['#FCE4EC', '#E91E63'],  // pink
			['#E3F2FD', '#2196F3'],  // blue
			['#FFF8E1', '#FFC107'],  // amber
			['#F3E5F5', '#9C27B0'],  // deep purple
		],
		dark: [
			['#2A2A4A', '#B39DDB'],  // purple
			['#3A3A20', '#D4D466'],  // yellow-green
			['#1B3A1B', '#66BB6A'],  // green
			['#3E2800', '#FFB74D'],  // orange
			['#3E1525', '#F06292'],  // pink
			['#0D2744', '#64B5F6'],  // blue
			['#3E3200', '#FFD54F'],  // amber
			['#2A0845', '#CE93D8'],  // deep purple
		],
	},
	monochrome: {
		light: [
			['#ffffff', '#6b7280'],  // white
			['#f9fafb', '#4b5563'],  // near-white
			['#f3f4f6', '#374151'],  // light gray
			['#e5e7eb', '#6b7280'],  // gray
			['#f9fafb', '#9ca3af'],  // soft gray
			['#f3f4f6', '#4b5563'],  // medium gray
			['#e5e7eb', '#374151'],  // darker gray
			['#ffffff', '#9ca3af'],  // white alt
		],
		dark: [
			['#374151', '#9ca3af'],  // dark gray
			['#3f4756', '#d1d5db'],  // medium dark
			['#4b5563', '#e5e7eb'],  // lighter dark
			['#374151', '#6b7280'],  // dark alt
			['#3f4756', '#9ca3af'],  // medium alt
			['#4b5563', '#d1d5db'],  // light alt
			['#374151', '#e5e7eb'],  // dark contrast
			['#3f4756', '#6b7280'],  // medium contrast
		],
	},
};

export default class PrettyMermaidPlugin extends Plugin {
	settings: PrettyMermaidSettings;
	private mutationObserver: MutationObserver | null = null;
	private themeObserver: MutationObserver | null = null;
	private mutationDebounceTimer: ReturnType<typeof setTimeout> | null = null;
	private zoomOverlay: HTMLElement | null = null;
	private zoomScale: number = 1;
	private panX: number = 0;
	private panY: number = 0;
	private isPanning: boolean = false;
	private panStartX: number = 0;
	private panStartY: number = 0;
	private boundCloseOnEscape: ((e: KeyboardEvent) => void) | null = null;

	async onload() {
		await this.loadSettings();

		// Add settings tab
		this.addSettingTab(new PrettyMermaidSettingTab(this.app, this));

		// Register markdown post processor to enhance Mermaid diagrams
		this.registerMarkdownPostProcessor((element, context) => {
			if (this.settings.enabled) {
				this.processMermaidDiagrams(element);
				// Also retry after a delay to catch async-rendered diagrams
				setTimeout(() => {
					this.processMermaidDiagrams(element);
				}, 100);
			}
		});

		// Listen for active leaf changes (when switching files)
		this.registerEvent(
			this.app.workspace.on('active-leaf-change', () => {
				if (this.settings.enabled) {
					// Give Mermaid time to render then apply styling
					setTimeout(() => {
						this.refreshAllMermaidDiagrams();
					}, 200);
				}
			})
		);

		// Set up DOM mutation observer to catch re-rendered diagrams
		this.setupMutationObserver();

		// Set up theme observer for reactive dark mode
		this.setupThemeObserver();

		console.log('Pretty Mermaid plugin loaded');
	}

	onunload() {
		// Clean up any styles we've added
		this.removePrettyMermaidStyles();

		// Clear pending debounce timer
		if (this.mutationDebounceTimer) {
			clearTimeout(this.mutationDebounceTimer);
			this.mutationDebounceTimer = null;
		}

		// Disconnect mutation observer
		if (this.mutationObserver) {
			this.mutationObserver.disconnect();
			this.mutationObserver = null;
		}

		// Disconnect theme observer
		if (this.themeObserver) {
			this.themeObserver.disconnect();
			this.themeObserver = null;
		}

		// Close zoom modal if open
		this.closeZoomModal();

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
		// Refresh all Mermaid diagrams when settings change
		this.refreshAllMermaidDiagrams();
	}

	private processMermaidDiagrams(element: HTMLElement) {
		// Find all Mermaid diagrams in the element
		const mermaidElements = element.querySelectorAll('.mermaid');

		mermaidElements.forEach((mermaidEl) => {
			this.enhanceMermaidDiagram(mermaidEl as HTMLElement);
		});
	}

	private enhanceMermaidDiagram(element: HTMLElement) {
		// Skip if already enhanced to avoid duplicate styling
		if (element.hasClass('pretty-mermaid-enhanced')) {
			return;
		}

		// Detect and mark user-styled elements BEFORE applying any theme
		this.markUserStyledElements(element);

		// Add our custom class for styling
		element.addClass('pretty-mermaid-enhanced');

		// Apply theme-specific styling
		element.addClass(`pretty-mermaid-${this.settings.theme}`);

		// Apply Mermaid theme variables by injecting CSS
		this.applyMermaidTheme(element);

		// Apply multi-color elements for all themes
		this.applyMultiColorElements(element);

		// Expand SVG viewBox to prevent text clipping from font substitution
		this.expandSvgViewBox(element);

		// Add click-to-zoom handler
		this.addZoomClickHandler(element);
	}

	private expandSvgViewBox(element: HTMLElement) {
		const svg = element.querySelector('svg');
		if (!svg) return;

		const margin = 10;
		let viewBox = svg.getAttribute('viewBox');

		if (!viewBox) {
			// Construct viewBox from width/height attributes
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

		// Scan all SVG elements for pre-existing inline fill or stroke styles.
		// Mermaid applies user `style` directives as inline style attributes,
		// while default colors come from CSS classes in the SVG's internal <style> block.
		svg.querySelectorAll('[style]').forEach((el) => {
			const style = (el as HTMLElement).style;
			if (style.fill || style.stroke) {
				el.setAttribute('data-pm-user-styled', '');
			}
		});
	}

	private applyMermaidTheme(element: HTMLElement) {
		// Get the theme variables based on current theme
		const themeVars = this.getMermaidThemeVariables();

		// Create or update a style element for this diagram
		const styleId = `pretty-mermaid-theme-${this.settings.theme}`;
		let styleElement = document.getElementById(styleId);

		if (!styleElement) {
			styleElement = document.createElement('style');
			styleElement.id = styleId;
			document.head.appendChild(styleElement);
		}

		// Generate CSS with theme variables
		const css = this.generateThemeCss(themeVars);
		styleElement.textContent = css;
	}

	private getMermaidThemeVariables() {
		if (this.settings.theme === 'classic') {
			return {
				primaryColor: '#ECECFF',
				primaryTextColor: '#333333',
				primaryBorderColor: '#9370DB',
				lineColor: '#333333',
				sectionBkgColor: '#ffffde',
				altSectionBkgColor: '#ffffde',
				gridColor: '#e0e0e0',
				secondaryColor: '#ffffde',
				tertiaryColor: '#f9f9f9',
				background: '#ffffff',
				mainBkg: '#ECECFF',
				secondBkg: '#ffffde',
				tertiaryBkg: '#f9f9f9',
				clusterBkg: '#ffffde',
				clusterBorder: '#aaaa33',
				defaultLinkColor: '#333333',
				titleColor: '#333333',
				edgeLabelBackground: '#e8e8e8',
				actorBorder: '#9370DB',
				actorBkg: '#ECECFF',
				actorTextColor: '#333333',
				actorLineColor: '#333333',
				signalColor: '#333333',
				signalTextColor: '#333333',
				// Note styling
				noteBkgColor: '#ffffde',
				noteBorderColor: '#aaaa33',
				noteTextColor: '#333333',
				// Activation styling
				activationBkgColor: '#f4f4f4',
				activationBorderColor: '#9370DB',
				// Label box styling
				labelBoxBkgColor: '#ECECFF',
				labelBoxBorderColor: '#9370DB',
				labelTextColor: '#333333',
				// Loop and sequence
				loopTextColor: '#333333',
				sequenceNumberColor: '#ffffff',
				// State
				altBackground: '#f9f9f9',
				// Node text
				nodeTextColor: '#333333',
				// Pie chart colors (12)
				pie1: '#9370DB', pie2: '#aaaa33', pie3: '#4CAF50', pie4: '#FF9800',
				pie5: '#E91E63', pie6: '#2196F3', pie7: '#FFC107', pie8: '#9C27B0',
				pie9: '#00BCD4', pie10: '#795548', pie11: '#607D8B', pie12: '#FF5722',
				// Color stops
				c0: '#ECECFF', c1: '#ffffde', c2: '#f9f9f9', c3: '#e0e0e0',
				c4: '#cccccc', c5: '#b0b0b0', c6: '#999999', c7: '#808080',
			};
		} else {
			// Monochrome theme
			return {
				primaryColor: '#ffffff',
				primaryTextColor: '#374151',
				primaryBorderColor: '#6b7280',
				lineColor: '#9ca3af',
				sectionBkgColor: '#f3f4f6',
				altSectionBkgColor: '#f3f4f6',
				gridColor: '#e5e7eb',
				secondaryColor: '#f3f4f6',
				tertiaryColor: '#f9fafb',
				background: '#f9fafb',
				mainBkg: '#ffffff',
				secondBkg: '#f3f4f6',
				tertiaryBkg: '#f9fafb',
				clusterBkg: '#f3f4f6',
				clusterBorder: '#6b7280',
				defaultLinkColor: '#9ca3af',
				titleColor: '#374151',
				edgeLabelBackground: '#ffffff',
				actorBorder: '#6b7280',
				actorBkg: '#ffffff',
				actorTextColor: '#374151',
				actorLineColor: '#9ca3af',
				signalColor: '#9ca3af',
				signalTextColor: '#374151',
				// Note styling
				noteBkgColor: '#f3f4f6',
				noteBorderColor: '#6b7280',
				noteTextColor: '#374151',
				// Activation styling
				activationBkgColor: '#f9fafb',
				activationBorderColor: '#6b7280',
				// Label box styling
				labelBoxBkgColor: '#ffffff',
				labelBoxBorderColor: '#6b7280',
				labelTextColor: '#374151',
				// Loop and sequence
				loopTextColor: '#374151',
				sequenceNumberColor: '#f9fafb',
				// State
				altBackground: '#f3f4f6',
				// Node text
				nodeTextColor: '#374151',
				// Pie chart colors (12)
				pie1: '#6b7280', pie2: '#9ca3af', pie3: '#4b5563', pie4: '#d1d5db',
				pie5: '#374151', pie6: '#e5e7eb', pie7: '#1f2937', pie8: '#f3f4f6',
				pie9: '#111827', pie10: '#6b7280', pie11: '#4b5563', pie12: '#9ca3af',
				// Color stops
				c0: '#ffffff', c1: '#f3f4f6', c2: '#f9fafb', c3: '#e5e7eb',
				c4: '#d1d5db', c5: '#9ca3af', c6: '#6b7280', c7: '#374151',
			};
		}
	}

	private generateThemeCss(themeVars: Record<string, string>): string {
		const className = `pretty-mermaid-${this.settings.theme}`;
		const ns = ':not([data-pm-user-styled])'; // user-style guard

		return `
			.${className} {
				--mermaid-primary-color: ${themeVars.primaryColor};
				--mermaid-primary-text-color: ${themeVars.primaryTextColor};
				--mermaid-primary-border-color: ${themeVars.primaryBorderColor};
				--mermaid-line-color: ${themeVars.lineColor};
				--mermaid-section-bkg-color: ${themeVars.sectionBkgColor};
				--mermaid-alt-section-bkg-color: ${themeVars.altSectionBkgColor};
				--mermaid-grid-color: ${themeVars.gridColor};
				--mermaid-secondary-color: ${themeVars.secondaryColor};
				--mermaid-tertiary-color: ${themeVars.tertiaryColor};
				--mermaid-background: ${themeVars.background};
				--mermaid-main-bkg: ${themeVars.mainBkg};
				--mermaid-second-bkg: ${themeVars.secondBkg};
				--mermaid-tertiary-bkg: ${themeVars.tertiaryBkg};
				--mermaid-cluster-bkg: ${themeVars.clusterBkg};
				--mermaid-cluster-border: ${themeVars.clusterBorder};
				--mermaid-default-link-color: ${themeVars.defaultLinkColor};
				--mermaid-title-color: ${themeVars.titleColor};
				--mermaid-edge-label-background: ${themeVars.edgeLabelBackground};
				--mermaid-actor-border: ${themeVars.actorBorder};
				--mermaid-actor-bkg: ${themeVars.actorBkg};
				--mermaid-actor-text-color: ${themeVars.actorTextColor};
				--mermaid-actor-line-color: ${themeVars.actorLineColor};
				--mermaid-signal-color: ${themeVars.signalColor};
				--mermaid-signal-text-color: ${themeVars.signalTextColor};
				--mermaid-note-bkg-color: ${themeVars.noteBkgColor};
				--mermaid-note-border-color: ${themeVars.noteBorderColor};
				--mermaid-note-text-color: ${themeVars.noteTextColor};
				--mermaid-activation-bkg-color: ${themeVars.activationBkgColor};
				--mermaid-activation-border-color: ${themeVars.activationBorderColor};
				--mermaid-label-box-bkg-color: ${themeVars.labelBoxBkgColor};
				--mermaid-label-box-border-color: ${themeVars.labelBoxBorderColor};
				--mermaid-label-text-color: ${themeVars.labelTextColor};
				--mermaid-loop-text-color: ${themeVars.loopTextColor};
				--mermaid-sequence-number-color: ${themeVars.sequenceNumberColor};
				--mermaid-alt-background: ${themeVars.altBackground};
				--mermaid-node-text-color: ${themeVars.nodeTextColor};
				--mermaid-pie1: ${themeVars.pie1};
				--mermaid-pie2: ${themeVars.pie2};
				--mermaid-pie3: ${themeVars.pie3};
				--mermaid-pie4: ${themeVars.pie4};
				--mermaid-pie5: ${themeVars.pie5};
				--mermaid-pie6: ${themeVars.pie6};
				--mermaid-pie7: ${themeVars.pie7};
				--mermaid-pie8: ${themeVars.pie8};
				--mermaid-pie9: ${themeVars.pie9};
				--mermaid-pie10: ${themeVars.pie10};
				--mermaid-pie11: ${themeVars.pie11};
				--mermaid-pie12: ${themeVars.pie12};
				--mermaid-c0: ${themeVars.c0};
				--mermaid-c1: ${themeVars.c1};
				--mermaid-c2: ${themeVars.c2};
				--mermaid-c3: ${themeVars.c3};
				--mermaid-c4: ${themeVars.c4};
				--mermaid-c5: ${themeVars.c5};
				--mermaid-c6: ${themeVars.c6};
				--mermaid-c7: ${themeVars.c7};
			}

			/* Apply theme variables to SVG elements */
			.${className} .cluster rect${ns} {
				fill: var(--mermaid-cluster-bkg) !important;
				stroke: var(--mermaid-cluster-border) !important;
				stroke-width: 2px !important;
			}

			.${className} .node rect${ns},
			.${className} .node circle${ns},
			.${className} .node ellipse${ns},
			.${className} .node polygon${ns} {
				fill: var(--mermaid-primary-color) !important;
				stroke: var(--mermaid-primary-border-color) !important;
				stroke-width: 2px !important;
			}

			.${className} .edgePath .path${ns} {
				stroke: var(--mermaid-line-color) !important;
				stroke-width: 2px !important;
			}

			.${className} .edgeLabel${ns} {
				background-color: var(--mermaid-edge-label-background) !important;
				color: var(--mermaid-primary-text-color) !important;
			}

			.${className} .actor${ns} {
				fill: var(--mermaid-actor-bkg) !important;
				stroke: var(--mermaid-actor-border) !important;
				stroke-width: 2px !important;
			}

			.${className} .actor-line${ns} {
				stroke: var(--mermaid-actor-line-color) !important;
			}

			.${className} .messageLine0${ns},
			.${className} .messageLine1${ns} {
				stroke: var(--mermaid-signal-color) !important;
				stroke-width: 2px !important;
			}

			.${className} .messageText${ns} {
				fill: var(--mermaid-signal-text-color) !important;
			}

			.${className} .note${ns} {
				fill: var(--mermaid-note-bkg-color) !important;
				stroke: var(--mermaid-note-border-color) !important;
				stroke-width: 2px !important;
			}

			.${className} .noteText${ns} {
				fill: var(--mermaid-note-text-color) !important;
			}

			.${className} .activation0${ns},
			.${className} .activation1${ns},
			.${className} .activation2${ns} {
				fill: var(--mermaid-activation-bkg-color) !important;
				stroke: var(--mermaid-activation-border-color) !important;
				stroke-width: 1px !important;
			}

			.${className} .labelBox${ns} {
				fill: var(--mermaid-label-box-bkg-color) !important;
				stroke: var(--mermaid-label-box-border-color) !important;
			}

			.${className} .labelText${ns} {
				fill: var(--mermaid-label-text-color) !important;
			}

			.${className} .loopText${ns} {
				fill: var(--mermaid-loop-text-color) !important;
			}

			.${className} .loopLine${ns} {
				stroke: var(--mermaid-primary-border-color) !important;
				stroke-width: 2px !important;
			}

			.${className} .sequenceNumber${ns} {
				fill: var(--mermaid-sequence-number-color) !important;
			}
		`;
	}

	private getActivePalette(): ColorPalette {
		const isDark = document.body.classList.contains('theme-dark');
		const palettes = THEME_PALETTES[this.settings.theme];
		return isDark ? palettes.dark : palettes.light;
	}

	private applyMultiColorElements(element: HTMLElement) {
		const svg = element.querySelector('svg');
		if (!svg) return;

		const palette = this.getActivePalette();

		// Sequence diagram actors
		this.colorElements(svg, 'rect.actor', palette, true);

		// Sequence diagram lifelines
		const actorLines = svg.querySelectorAll('line.actor-line');
		actorLines.forEach((line, index) => {
			if (line.hasAttribute('data-pm-user-styled')) return;
			const colorIndex = index % palette.length;
			const [, stroke] = palette[colorIndex];
			(line as SVGLineElement).style.stroke = stroke;
			(line as SVGLineElement).style.strokeWidth = '1.5px';
			(line as SVGLineElement).style.strokeDasharray = '4,4';
		});

		// Flowchart nodes
		this.colorFlowchartNodes(svg, palette);

		// Class diagram boxes
		this.colorElements(svg, '.classGroup rect', palette, false);

		// State diagram states
		this.colorElements(svg, '.statediagram-state rect', palette, false);

		// Gantt tasks
		this.colorGanttTasks(svg, palette);

		// Subgraph clusters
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

	private addZoomClickHandler(element: HTMLElement) {
		element.addClass('pretty-mermaid-zoomable');

		// Add an expand button that appears on hover
		const expandBtn = document.createElement('button');
		expandBtn.addClass('pretty-mermaid-expand-btn');
		expandBtn.setAttribute('aria-label', 'Expand diagram');
		// SVG icon: expand/fullscreen arrows
		expandBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 1 1 1 1 6"/><polyline points="10 15 15 15 15 10"/><line x1="1" y1="1" x2="6.5" y2="6.5"/><line x1="15" y1="15" x2="9.5" y2="9.5"/></svg>`;
		expandBtn.addEventListener('click', (e: MouseEvent) => {
			e.stopPropagation();
			e.preventDefault();
			this.openZoomModal(element);
		});

		// Position the button relative to the diagram
		element.style.position = 'relative';
		element.appendChild(expandBtn);
	}

	private openZoomModal(element: HTMLElement) {
		// Don't open if already open
		if (this.zoomOverlay) return;

		const svg = element.querySelector('svg');
		if (!svg) return;

		// Reset zoom/pan state
		this.zoomScale = 1;
		this.panX = 0;
		this.panY = 0;

		// Create overlay
		const overlay = document.createElement('div');
		overlay.addClass('pretty-mermaid-zoom-overlay');
		this.zoomOverlay = overlay;

		// Create container for the SVG
		const container = document.createElement('div');
		container.addClass('pretty-mermaid-zoom-container');

		// Clone the SVG into the container
		const svgClone = svg.cloneNode(true) as SVGElement;
		svgClone.removeAttribute('width');
		svgClone.removeAttribute('height');
		svgClone.style.width = '';
		svgClone.style.height = '';
		svgClone.addClass('pretty-mermaid-zoom-svg');
		container.appendChild(svgClone);

		// Create close button
		const closeBtn = document.createElement('button');
		closeBtn.addClass('pretty-mermaid-zoom-close');
		closeBtn.setAttribute('aria-label', 'Close zoom view');
		closeBtn.innerHTML = '&times;';
		closeBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.closeZoomModal();
		});

		// Create zoom controls
		const controls = document.createElement('div');
		controls.addClass('pretty-mermaid-zoom-controls');

		const zoomInBtn = document.createElement('button');
		zoomInBtn.textContent = '+';
		zoomInBtn.setAttribute('aria-label', 'Zoom in');
		zoomInBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.zoomBy(0.25, container);
		});

		const zoomResetBtn = document.createElement('button');
		zoomResetBtn.textContent = 'Reset';
		zoomResetBtn.setAttribute('aria-label', 'Reset zoom');
		zoomResetBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.zoomScale = 1;
			this.panX = 0;
			this.panY = 0;
			this.applyZoomTransform(container);
		});

		const zoomOutBtn = document.createElement('button');
		zoomOutBtn.textContent = '-';
		zoomOutBtn.setAttribute('aria-label', 'Zoom out');
		zoomOutBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.zoomBy(-0.25, container);
		});

		controls.appendChild(zoomInBtn);
		controls.appendChild(zoomResetBtn);
		controls.appendChild(zoomOutBtn);

		overlay.appendChild(container);
		overlay.appendChild(closeBtn);
		overlay.appendChild(controls);

		// Close on backdrop click
		overlay.addEventListener('click', (e) => {
			if (e.target === overlay) {
				this.closeZoomModal();
			}
		});

		// Mouse wheel zoom
		container.addEventListener('wheel', (e) => {
			e.preventDefault();
			const delta = e.deltaY > 0 ? -0.1 : 0.1;
			this.zoomBy(delta, container);
		}, { passive: false });

		// Pan with mouse drag
		container.addEventListener('mousedown', (e) => {
			if (e.button !== 0) return; // left click only
			this.isPanning = true;
			this.panStartX = e.clientX - this.panX;
			this.panStartY = e.clientY - this.panY;
			container.style.cursor = 'grabbing';
			e.preventDefault();
		});

		container.addEventListener('mousemove', (e) => {
			if (!this.isPanning) return;
			this.panX = e.clientX - this.panStartX;
			this.panY = e.clientY - this.panStartY;
			this.applyZoomTransform(container);
		});

		const stopPan = () => {
			this.isPanning = false;
			container.style.cursor = 'grab';
		};
		container.addEventListener('mouseup', stopPan);
		container.addEventListener('mouseleave', stopPan);

		// Escape to close
		this.boundCloseOnEscape = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				this.closeZoomModal();
			}
		};
		document.addEventListener('keydown', this.boundCloseOnEscape);

		// Add to DOM
		document.body.appendChild(overlay);

		// Trigger entrance animation
		requestAnimationFrame(() => {
			overlay.addClass('pretty-mermaid-zoom-active');
		});
	}

	private zoomBy(delta: number, container: HTMLElement) {
		const newScale = Math.max(0.1, Math.min(10, this.zoomScale + delta));
		this.zoomScale = newScale;
		this.applyZoomTransform(container);
	}

	private applyZoomTransform(container: HTMLElement) {
		const svg = container.querySelector('svg');
		if (!svg) return;
		svg.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoomScale})`;
	}

	private closeZoomModal() {
		if (!this.zoomOverlay) return;

		// Remove escape listener
		if (this.boundCloseOnEscape) {
			document.removeEventListener('keydown', this.boundCloseOnEscape);
			this.boundCloseOnEscape = null;
		}

		// Animate out
		this.zoomOverlay.removeClass('pretty-mermaid-zoom-active');
		const overlay = this.zoomOverlay;
		setTimeout(() => {
			overlay.remove();
		}, 200);
		this.zoomOverlay = null;
	}

	private removePrettyMermaidStyles() {
		// Remove all pretty-mermaid classes from existing diagrams
		const enhancedElements = document.querySelectorAll('.pretty-mermaid-enhanced');
		enhancedElements.forEach((el) => {
			el.removeClass('pretty-mermaid-enhanced');
			el.removeClass('pretty-mermaid-classic');
			el.removeClass('pretty-mermaid-monochrome');
		});

		// Remove dynamically created style elements
		const styleElements = document.querySelectorAll('style[id^="pretty-mermaid-theme-"]');
		styleElements.forEach((el) => el.remove());
	}

	private refreshAllMermaidDiagrams() {
		// Remove old styling
		this.removePrettyMermaidStyles();

		// Re-apply styling to all current Mermaid diagrams
		const allMermaidElements = document.querySelectorAll('.mermaid');
		allMermaidElements.forEach((mermaidEl) => {
			if (this.settings.enabled) {
				this.enhanceMermaidDiagram(mermaidEl as HTMLElement);
			}
		});
	}

	private setupMutationObserver() {
		// Create mutation observer to watch for newly added Mermaid diagrams
		this.mutationObserver = new MutationObserver((mutations) => {
			if (!this.settings.enabled) return;

			let shouldProcess = false;

			mutations.forEach((mutation) => {
				// Check if new nodes were added
				if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
					mutation.addedNodes.forEach((node) => {
						if (node.nodeType === Node.ELEMENT_NODE) {
							const element = node as HTMLElement;

							// Check if the added element is a mermaid diagram
							if (element.classList.contains('mermaid')) {
								shouldProcess = true;
							}

							// Check if the added element contains mermaid diagrams
							if (element.querySelectorAll && element.querySelectorAll('.mermaid').length > 0) {
								shouldProcess = true;
							}
						}
					});
				}
			});

			if (shouldProcess) {
				// Debounce: cancel any pending processing and schedule a new one
				if (this.mutationDebounceTimer) {
					clearTimeout(this.mutationDebounceTimer);
				}
				this.mutationDebounceTimer = setTimeout(() => {
					this.mutationDebounceTimer = null;
					this.processMermaidDiagrams(document.body);
				}, 100);
			}
		});

		// Start observing the document body for changes
		this.mutationObserver.observe(document.body, {
			childList: true,
			subtree: true
		});
	}

	private setupThemeObserver() {
		// Watch for dark mode toggle by observing class changes on body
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

class PrettyMermaidSettingTab extends PluginSettingTab {
	plugin: PrettyMermaidPlugin;

	constructor(app: App, plugin: PrettyMermaidPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		containerEl.createEl('h2', { text: 'Pretty Mermaid Settings' });

		new Setting(containerEl)
			.setName('Enable Pretty Mermaid')
			.setDesc('Enable or disable Pretty Mermaid enhancements')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.enabled)
				.onChange(async (value) => {
					this.plugin.settings.enabled = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Theme')
			.setDesc('Select the styling theme for your Mermaid diagrams')
			.addDropdown(dropdown => dropdown
				.addOption('classic', 'Classic')
				.addOption('monochrome', 'Monochrome')
				.setValue(this.plugin.settings.theme)
				.onChange(async (value) => {
					this.plugin.settings.theme = value as PrettyMermaidSettings['theme'];
					await this.plugin.saveSettings();
				}));

	}
}
