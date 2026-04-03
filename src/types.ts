export interface PrettyMermaidSettings {
	enabled: boolean;
	theme: 'classic' | 'monochrome';
}

export type ColorPalette = Array<[string, string]>;

export interface ThemePalettes {
	light: ColorPalette;
	dark: ColorPalette;
}

export const VALID_THEMES: ReadonlyArray<PrettyMermaidSettings['theme']> = ['classic', 'monochrome'];

export const DEFAULT_SETTINGS: PrettyMermaidSettings = {
	enabled: true,
	theme: 'classic',
};
