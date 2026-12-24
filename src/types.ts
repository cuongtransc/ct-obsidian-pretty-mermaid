export interface PrettyMermaidSettings {
	enabled: boolean;
	theme: 'classic' | 'monochrome';
	/** Default PNG export scale factor (pixel density multiplier). */
	exportScale: number;
	/** Vault folder for exports; '' uses Obsidian's attachment folder. */
	exportFolder: string;
}

export const VALID_THEMES: ReadonlyArray<PrettyMermaidSettings['theme']> = ['classic', 'monochrome'];

export const DEFAULT_SETTINGS: PrettyMermaidSettings = {
	enabled: true,
	theme: 'classic',
	exportScale: 2,
	exportFolder: '',
};
