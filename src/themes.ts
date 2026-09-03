import { ColorPalette, PrettyMermaidSettings, ThemePalettes, USER_STYLED_ATTR } from './types';

export const THEME_PALETTES: Record<PrettyMermaidSettings['theme'], ThemePalettes> = {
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

/**
 * The two label colors each theme owns: one meant to sit on a light backdrop,
 * one on a dark. enforceLabelContrast() picks whichever reads better against
 * the backdrop it actually measured, so a repaired label still looks like the
 * theme instead of dropping to raw black or white.
 */
export const THEME_INKS: Record<PrettyMermaidSettings['theme'], { onLight: string; onDark: string }> = {
	classic: { onLight: '#333333', onDark: '#e0e0e0' },
	monochrome: { onLight: '#374151', onDark: '#f3f4f6' },
};

export function isDarkMode(): boolean {
	return document.body.classList.contains('theme-dark');
}

export function getActivePalette(theme: PrettyMermaidSettings['theme']): ColorPalette {
	const palettes = THEME_PALETTES[theme];
	return isDarkMode() ? palettes.dark : palettes.light;
}

/**
 * What changes when Obsidian is in dark mode.
 *
 * The light table below is the plugin's palette written as Mermaid theme
 * variables; these are the entries that cannot survive a dark background. They
 * are not new colors — each one already appears in the `.theme-dark` blocks of
 * styles.css, restated here because the stylesheet generated from this table is
 * injected into <head> and therefore wins the cascade over those blocks:
 * `.pretty-mermaid-x .messageText:not([data-pm-user-styled])` and
 * `.theme-dark .pretty-mermaid-x .messageText` tie at the same specificity, so
 * document order decides. Leaving this table light-only is what painted every
 * label in a light ink on a dark box.
 *
 * Box fills are absent on purpose: the palette pass writes those inline from
 * getActivePalette(), which is already dark-aware.
 */
const DARK_OVERRIDES: Record<PrettyMermaidSettings['theme'], Record<string, string>> = {
	classic: {
		primaryColor: '#2A2A4A',
		primaryTextColor: '#e0e0e0',
		primaryBorderColor: '#B39DDB',
		lineColor: '#B39DDB',
		sectionBkgColor: '#2A2A4A',
		altSectionBkgColor: '#2A2A4A',
		gridColor: '#4A4A5A',
		secondaryColor: '#3A3A20',
		tertiaryColor: '#1e1e2e',
		background: '#1e1e2e',
		mainBkg: '#2A2A4A',
		secondBkg: '#3A3A20',
		tertiaryBkg: '#1e1e2e',
		clusterBkg: '#3A3A20',
		clusterBorder: '#D4D466',
		defaultLinkColor: '#B39DDB',
		titleColor: '#e0e0e0',
		edgeLabelBackground: '#2A2A4A',
		actorBorder: '#B39DDB',
		actorBkg: '#2A2A4A',
		actorTextColor: '#e0e0e0',
		actorLineColor: '#B39DDB',
		signalColor: '#B39DDB',
		signalTextColor: '#e0e0e0',
		noteBkgColor: '#3A3A20',
		noteBorderColor: '#D4D466',
		noteTextColor: '#e0e0e0',
		activationBkgColor: '#2A2A4A',
		activationBorderColor: '#B39DDB',
		labelBoxBkgColor: '#2A2A4A',
		labelBoxBorderColor: '#B39DDB',
		labelTextColor: '#e0e0e0',
		loopTextColor: '#e0e0e0',
		altBackground: '#1e1e2e',
		nodeTextColor: '#e0e0e0',
	},
	monochrome: {
		primaryColor: '#374151',
		primaryTextColor: '#f3f4f6',
		primaryBorderColor: '#6b7280',
		lineColor: '#9ca3af',
		sectionBkgColor: '#374151',
		altSectionBkgColor: '#374151',
		gridColor: '#4b5563',
		secondaryColor: '#4b5563',
		tertiaryColor: '#1f2937',
		background: '#1f2937',
		mainBkg: '#374151',
		secondBkg: '#4b5563',
		tertiaryBkg: '#1f2937',
		clusterBkg: '#374151',
		clusterBorder: '#6b7280',
		defaultLinkColor: '#9ca3af',
		titleColor: '#f3f4f6',
		edgeLabelBackground: '#374151',
		actorBorder: '#6b7280',
		actorBkg: '#374151',
		actorTextColor: '#f3f4f6',
		actorLineColor: '#9ca3af',
		signalColor: '#9ca3af',
		signalTextColor: '#f3f4f6',
		noteBkgColor: '#4b5563',
		noteBorderColor: '#6b7280',
		noteTextColor: '#f3f4f6',
		activationBkgColor: '#374151',
		activationBorderColor: '#6b7280',
		labelBoxBkgColor: '#374151',
		labelBoxBorderColor: '#6b7280',
		labelTextColor: '#f3f4f6',
		loopTextColor: '#f3f4f6',
		altBackground: '#1f2937',
		nodeTextColor: '#f3f4f6',
	},
};

export function getMermaidThemeVariables(
	theme: PrettyMermaidSettings['theme'],
	isDark: boolean = isDarkMode()
): Record<string, string> {
	return { ...lightThemeVariables(theme), ...(isDark ? DARK_OVERRIDES[theme] : {}) };
}

function lightThemeVariables(theme: PrettyMermaidSettings['theme']): Record<string, string> {
	if (theme === 'classic') {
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
			noteBkgColor: '#ffffde',
			noteBorderColor: '#aaaa33',
			noteTextColor: '#333333',
			activationBkgColor: '#f4f4f4',
			activationBorderColor: '#9370DB',
			labelBoxBkgColor: '#ECECFF',
			labelBoxBorderColor: '#9370DB',
			labelTextColor: '#333333',
			loopTextColor: '#333333',
			sequenceNumberColor: '#ffffff',
			altBackground: '#f9f9f9',
			nodeTextColor: '#333333',
			pie1: '#9370DB', pie2: '#aaaa33', pie3: '#4CAF50', pie4: '#FF9800',
			pie5: '#E91E63', pie6: '#2196F3', pie7: '#FFC107', pie8: '#9C27B0',
			pie9: '#00BCD4', pie10: '#795548', pie11: '#607D8B', pie12: '#FF5722',
			c0: '#ECECFF', c1: '#ffffde', c2: '#f9f9f9', c3: '#e0e0e0',
			c4: '#cccccc', c5: '#b0b0b0', c6: '#999999', c7: '#808080',
		};
	} else {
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
			noteBkgColor: '#f3f4f6',
			noteBorderColor: '#6b7280',
			noteTextColor: '#374151',
			activationBkgColor: '#f9fafb',
			activationBorderColor: '#6b7280',
			labelBoxBkgColor: '#ffffff',
			labelBoxBorderColor: '#6b7280',
			labelTextColor: '#374151',
			loopTextColor: '#374151',
			sequenceNumberColor: '#f9fafb',
			altBackground: '#f3f4f6',
			nodeTextColor: '#374151',
			pie1: '#6b7280', pie2: '#9ca3af', pie3: '#4b5563', pie4: '#d1d5db',
			pie5: '#374151', pie6: '#e5e7eb', pie7: '#1f2937', pie8: '#f3f4f6',
			pie9: '#111827', pie10: '#6b7280', pie11: '#4b5563', pie12: '#9ca3af',
			c0: '#ffffff', c1: '#f3f4f6', c2: '#f9fafb', c3: '#e5e7eb',
			c4: '#d1d5db', c5: '#9ca3af', c6: '#6b7280', c7: '#374151',
		};
	}
}

export function generateThemeCss(theme: PrettyMermaidSettings['theme'], isDark: boolean = isDarkMode()): string {
	const themeVars = getMermaidThemeVariables(theme, isDark);
	const className = `pretty-mermaid-${theme}`;
	// Never repaint elements the diagram author colored themselves — see
	// markUserStyledElements() in main.ts.
	const ns = `:not([${USER_STYLED_ATTR}])`;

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

		/* Mermaid colors a label twice — on the <text> and on its <tspan>
		   children — and the tspan is what paints. Every rule above sets only
		   the parent, so a Mermaid theme whose halves disagree with ours (e.g.
		   'neutral': dark note box, WHITE note text) left white glyphs on the
		   pale note box this stylesheet had just repainted. '.actor' is
		   deliberately absent: that class selects the actor box and its label
		   alike, so the two are meant to differ. */
		.${className} .messageText${ns} tspan,
		.${className} .loopText${ns} tspan,
		.${className} .labelText${ns} tspan,
		.${className} .noteText${ns} tspan,
		.${className} .sequenceNumber${ns} tspan {
			fill: inherit !important;
		}
	`;
}
