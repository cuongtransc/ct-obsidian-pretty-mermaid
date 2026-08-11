import { App, PluginSettingTab, Setting } from 'obsidian';
import type PrettyMermaidPlugin from './main';

export class PrettyMermaidSettingTab extends PluginSettingTab {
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
					this.plugin.settings.theme = value as 'classic' | 'monochrome';
					await this.plugin.saveSettings();
				}));

		containerEl.createEl('h3', { text: 'Export' });

		new Setting(containerEl)
			.setName('Default PNG scale')
			.setDesc('Pixel-density multiplier for PNG export. Higher = sharper and larger.')
			.addDropdown(dropdown => dropdown
				.addOption('1', '1× (screen)')
				.addOption('2', '2× (default)')
				.addOption('3', '3× (print)')
				.addOption('4', '4× (max)')
				.setValue(String(this.plugin.settings.exportScale))
				.onChange(async (value) => {
					this.plugin.settings.exportScale = Number(value);
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Default export folder')
			.setDesc('Desktop: absolute folder path for exported images (~ allowed); leave blank to use your Downloads folder. On mobile, exports save to the vault attachment folder.')
			.addText(text => text
				.setPlaceholder('~/Downloads')
				.setValue(this.plugin.settings.exportFolder)
				.onChange(async (value) => {
					this.plugin.settings.exportFolder = value.trim();
					await this.plugin.saveSettings();
				}));
	}
}
