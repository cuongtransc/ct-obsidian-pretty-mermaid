// This shim is used at build-time by esbuild to replace `require('obsidian')`.
// It delegates to the mock objects set up by obsidian-mock.js at runtime.

export class Plugin {
  constructor() {
    // Will be overridden by the test harness
    this.app = window.__obsidianApp;
    this._postProcessors = [];
    this._eventHandlers = [];
    this._settingTabs = [];
    this._data = window.__obsidianPluginData || null;
  }

  registerMarkdownPostProcessor(processor) {
    this._postProcessors.push(processor);
    // Expose for test harness
    window.__pluginPostProcessors = this._postProcessors;
  }

  registerEvent(handler) {
    this._eventHandlers.push(handler);
  }

  addSettingTab(tab) {
    this._settingTabs.push(tab);
  }

  async loadData() {
    return this._data;
  }

  async saveData(data) {
    this._data = data;
  }
}

export class PluginSettingTab {
  constructor(app, plugin) {
    this.app = app;
    this.plugin = plugin;
    this.containerEl = document.createElement('div');
  }
}

export class Setting {
  constructor() {}
  setName() { return this; }
  setDesc() { return this; }
  addToggle(cb) { cb({ setValue: () => ({ onChange: () => {} }) }); return this; }
  addDropdown(cb) {
    cb({
      addOption: function() { return this; },
      setValue: function() { return this; },
      onChange: function() { return this; },
    });
    return this;
  }
}
