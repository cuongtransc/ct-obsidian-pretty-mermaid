export interface PrettyMermaidSettings {
	enabled: boolean;
	theme: 'classic' | 'monochrome';
	/** Default PNG export scale factor (pixel density multiplier). */
	exportScale: number;
	/** Vault folder for exports; '' uses Obsidian's attachment folder. */
	exportFolder: string;
}

export type ColorPalette = Array<[string, string]>;

export interface ThemePalettes {
	light: ColorPalette;
	dark: ColorPalette;
}

export const VALID_THEMES: ReadonlyArray<PrettyMermaidSettings['theme']> = ['classic', 'monochrome'];

/** Marks SVG elements whose colors come from a diagram-author style/classDef directive. */
export const USER_STYLED_ATTR = 'data-pm-user-styled';

/** Marks an SVG whose author-styled elements have already been detected. */
export const USER_SCAN_ATTR = 'data-pm-user-scanned';

export const DEFAULT_SETTINGS: PrettyMermaidSettings = {
	enabled: true,
	theme: 'classic',
	exportScale: 2,
	exportFolder: '',
};
