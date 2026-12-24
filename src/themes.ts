import { PrettyMermaidSettings } from './types';

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';

function variables(
	background: string,
	surface: string,
	border: string,
	surfaceAlt: string,
	text: string,
	series: string[]
): Record<string, string> {
	const out: Record<string, string> = {
		'--mermaid-background': background,
		'--mermaid-surface': surface,
		'--mermaid-border-color': border,
		'--mermaid-surface-alt': surfaceAlt,
		'--mermaid-text-color': text,
		'--mermaid-line-color': text,
		'--font-mermaid': FONT,
	};
	series.forEach((color, i) => {
		out[`--mermaid-color-${i + 1}`] = color;
	});
	return out;
}

/**
 * Each theme as the CSS variables Obsidian's diagram renderer paints from.
 * `--mermaid-background` equals the container frame's background in styles.css.
 */
export const THEME_VARIABLES: Record<PrettyMermaidSettings['theme'], { light: Record<string, string>; dark: Record<string, string> }> = {
	classic: {
		light: variables('#ffffff', '#ECECFF', '#9370DB', '#ffffde', '#333333',
			['#9370DB', '#aaaa33', '#4CAF50', '#FF9800', '#E91E63', '#2196F3', '#FFC107', '#9C27B0']),
		dark: variables('#1e1e2e', '#2A2A4A', '#B39DDB', '#3A3A20', '#e0e0e0',
			['#B39DDB', '#D4D466', '#66BB6A', '#FFB74D', '#F06292', '#64B5F6', '#FFD54F', '#CE93D8']),
	},
	monochrome: {
		light: variables('#f9fafb', '#ffffff', '#6b7280', '#f3f4f6', '#374151',
			['#6b7280', '#4b5563', '#374151', '#6b7280', '#9ca3af', '#4b5563', '#374151', '#9ca3af']),
		dark: variables('#1f2937', '#374151', '#9ca3af', '#3f4756', '#f3f4f6',
			['#9ca3af', '#d1d5db', '#e5e7eb', '#6b7280', '#9ca3af', '#d1d5db', '#e5e7eb', '#6b7280']),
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

export function getThemeVariables(
	theme: PrettyMermaidSettings['theme'],
	isDark: boolean = isDarkMode()
): Record<string, string> {
	return THEME_VARIABLES[theme][isDark ? 'dark' : 'light'];
}

export function generateThemeCss(theme: PrettyMermaidSettings['theme'], isDark: boolean = isDarkMode()): string {
	const vars = getThemeVariables(theme, isDark);
	const declarations = Object.keys(vars)
		.map((name) => `${name}: ${vars[name]};`)
		.join(' ');
	return `.mermaid.pretty-mermaid-${theme} { ${declarations} }`;
}
