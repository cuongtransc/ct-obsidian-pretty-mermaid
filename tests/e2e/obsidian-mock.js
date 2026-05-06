/**
 * Minimal Obsidian API mock for E2E testing.
 * Simulates the real Obsidian Plugin lifecycle: onload, post-processors,
 * workspace events, settings persistence, and MutationObserver integration.
 */

class MockPlugin {
  constructor(app, manifest) {
    this.app = app;
    this.manifest = manifest;
    this._postProcessors = [];
    this._eventHandlers = [];
    this._settingTabs = [];
    this._data = null;
  }

  registerMarkdownPostProcessor(processor) {
    this._postProcessors.push(processor);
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

class MockApp {
  constructor() {
    this.workspace = new MockWorkspace();
  }
}

class MockWorkspace {
  constructor() {
    this._handlers = {};
  }

  on(event, callback) {
    if (!this._handlers[event]) this._handlers[event] = [];
    this._handlers[event].push(callback);
    return { event, callback };
  }

  trigger(event) {
    const handlers = this._handlers[event] || [];
    handlers.forEach(fn => fn());
  }
}

class MockPluginSettingTab {
  constructor(app, plugin) {
    this.app = app;
    this.plugin = plugin;
    this.containerEl = document.createElement('div');
  }
}

class MockSetting {
  constructor(containerEl) {
    this.containerEl = containerEl;
  }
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

// Obsidian adds addClass/hasClass/removeClass to HTMLElement prototype
if (!HTMLElement.prototype.addClass) {
  HTMLElement.prototype.addClass = function(cls) {
    this.classList.add(cls);
  };
}
if (!HTMLElement.prototype.hasClass) {
  HTMLElement.prototype.hasClass = function(cls) {
    return this.classList.contains(cls);
  };
}
if (!HTMLElement.prototype.removeClass) {
  HTMLElement.prototype.removeClass = function(cls) {
    this.classList.remove(cls);
  };
}
// SVGElement also needs these in Obsidian
if (!SVGElement.prototype.addClass) {
  SVGElement.prototype.addClass = function(cls) {
    this.classList.add(cls);
  };
}

window.ObsidianMock = {
  Plugin: MockPlugin,
  App: MockApp,
  Workspace: MockWorkspace,
  PluginSettingTab: MockPluginSettingTab,
  Setting: MockSetting,
};
