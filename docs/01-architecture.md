# Architecture: Pretty Mermaid Plugin

## Engine Render Flow

```
Obsidian opens note
        |
        v
Markdown post-processors fire (in registration order)
        |
        v
Obsidian's built-in Mermaid post-processor:
  1. Creates <div class="mermaid">
  2. Calls Mermaid.js to render SVG (async)
  3. Mermaid.js injects <svg> with inline fill/stroke styles
        |
        v
Our registerMarkdownPostProcessor fires:
  1. processMermaidDiagrams(element)
  2. Each `.mermaid` container --> enhanceMermaidDiagram(element)
        |
        +--> isSvgReady === true  --> apply theme + palette colors --> done
        |
        +--> isSvgReady === false --> observeUntilSvgReady(element)
                                        attaches per-element MutationObserver
                                        (childList, subtree)
                                        fires instantly when SVG appears
                                        disconnects, re-enters enhanceMermaidDiagram
```

## Component Overview

```
src/
  main.ts      - Plugin lifecycle, post-processor, MutationObservers, color application
  themes.ts    - Color palettes (light/dark), CSS variable generation, theme CSS injection
  styles.css   - Static CSS: layout, theme selectors with !important, zoom modal UI
  zoom.ts      - Expand button, fullscreen overlay with pan/zoom
  settings.ts  - Settings tab UI (enable/disable, theme picker)
  types.ts     - TypeScript interfaces (PrettyMermaidSettings, ColorPalette)
```

## Styling Architecture: Two Layers

### Layer 1: CSS Stylesheet (`styles.css` + `generateThemeCss`)

- `styles.css` is loaded by Obsidian as the plugin's stylesheet (always active)
- `generateThemeCss()` injects a dynamic `<style>` tag into `<head>` with CSS custom properties
- Both use `!important` to override Mermaid.js default SVG attributes
- Scoped to `.pretty-mermaid-classic` / `.pretty-mermaid-monochrome` classes on the `.mermaid` container
- Handles: base colors, edge styles, labels, notes, activations, dark theme variants

### Layer 2: Inline Styles (`applyMultiColorElements`)

- Sets fill/stroke via `element.style.setProperty(prop, value, 'important')` on SVG elements
- Applies a rotating color palette (8 colors) for visual variety across nodes
- Inline `!important` is the **only** declaration that beats both Mermaid defaults
  AND the plugin's own stylesheet `!important` rules — see Key Design Decision #4
- Handles: flowchart nodes, sequence actors, class/state diagram elements, gantt tasks, clusters

### Why Both Layers?

- CSS layer provides base theming and handles elements the JS doesn't target (edge labels, text, etc.)
- Inline layer provides multi-color palette rotation that can't be done in pure CSS (color depends on element index)

## Observer Architecture

The plugin uses a unified observation strategy to handle Obsidian's async rendering:

### 1. Per-Element SVG Observer (built into `enhanceMermaidDiagram`)

```
enhanceMermaidDiagram(element)
  --> if SVG not ready: observeUntilSvgReady(element)
      --> attaches MutationObserver(childList, subtree) to the .mermaid container
      --> uses data-pm-observing attribute to prevent duplicate observers
      --> fires the instant SVG children appear
      --> disconnects and calls enhanceMermaidDiagram again
```

**Why:** Any code path (post-processor, MutationObserver, active-leaf-change) that encounters
an unready `.mermaid` container automatically sets up a per-element observer. This eliminates
the gap where the global observer detects `.mermaid` but SVG isn't ready yet — instead of
silently bailing, it watches that specific element until SVG appears.

### 2. Global Body Observer (fallback)

```
MutationObserver on document.body (childList, subtree)
  --> detects new .mermaid containers being added (dynamic content, live preview)
  --> detects SVG injected into unenhanced .mermaid containers
  --> debounced 100ms --> processMermaidDiagrams(document.body)
```

**Why:** Catches `.mermaid` elements created outside the post-processor path (e.g., Obsidian's live preview mode, dynamic content insertion).

### 3. Theme Observer

```
MutationObserver on document.body (attributes: class)
  --> detects Obsidian light/dark theme toggle
  --> refreshAllMermaidDiagrams() re-applies with correct palette
```

### 4. Active Leaf Change

```
workspace.on('active-leaf-change')
  --> 200ms delay --> refreshAllMermaidDiagrams()
```

**Why:** When switching between notes, previously rendered diagrams may need re-enhancement.

## Enhancement Guard

`element.hasClass('pretty-mermaid-enhanced')` prevents double-processing:

- Set when `enhanceMermaidDiagram` completes successfully
- Cleared by `refreshAllMermaidDiagrams` (theme change, leaf change, settings change)
- `isSvgReady()` check ensures the guard is only set after SVG has rendered children

## Zoom System

```
.mermaid container
  |-- <svg> (Mermaid diagram)
  |-- <button class="pretty-mermaid-expand-btn"> (added by plugin, visible on hover)

Click expand button:
  --> ZoomModal.open(element)
  --> Clones current SVG (preserves all inline styles)
  --> Creates fullscreen overlay appended to document.body
  --> Overlay is OUTSIDE Obsidian's reading view (no Obsidian CSS interference)
  --> Pan (mousedown+drag) and Zoom (scroll wheel, +/- buttons)
  --> Close: click backdrop, Escape key, or X button
```

## Key Design Decisions

1. **No `data-pm-user-styled` system** — Mermaid.js sets inline styles on ALL elements by default. There's no way to distinguish "user explicitly set this color" from "Mermaid default". The plugin always overrides.

2. **No viewBox manipulation** — Previously `expandSvgViewBox` added margin to the SVG viewBox, but this shrinks the diagram (larger viewBox in same pixel space = smaller content). The CSS `overflow: visible` handles clipping instead.

3. **MutationObserver over polling** — Per-element observers fire the instant the SVG appears, eliminating the delay of setTimeout-based polling.

4. **Inline `!important` for palette colors** — The plugin's own `styles.css` and
   `generateThemeCss()` emit base-color rules with `!important` (e.g.
   `.pretty-mermaid-classic .node rect { fill: #ECECFF !important; }`). A
   stylesheet `!important` declaration beats a *plain* inline style, so the JS
   palette has to use `style.setProperty(prop, value, 'important')` to win.
   Without this, all nodes render with the uniform CSS color in-note and the
   palette is only visible in the cloned-SVG zoom modal (which escapes
   `.pretty-mermaid-*` scope).

5. **Observer built into `enhanceMermaidDiagram`** — Previously, per-element observers were only set up from the post-processor path. The global MutationObserver would detect `.mermaid` containers but silently bail if SVG wasn't ready, with no retry. Now `enhanceMermaidDiagram` itself calls `observeUntilSvgReady` when SVG isn't ready, so every code path gets automatic retry.

6. **Neutralize Obsidian's dark-mode SVG filter** — Obsidian applies
   `filter: invert(100%) hue-rotate(180deg) saturate(1.25)` to `.mermaid > svg`
   in dark themes. Since the plugin manages its own dark palette via
   `themes.ts`, the inversion would render colors wrong. `styles.css` resets
   `filter: none !important` on `.theme-dark .pretty-mermaid-enhanced > svg`.

## E2E Testing Architecture

```
tests/e2e/
  build-test-bundle.mjs  — esbuild script: bundles src/main.ts with obsidian-shim.js
  obsidian-shim.js       — compile-time replacement for `require('obsidian')`
  obsidian-mock.js       — runtime mock: adds addClass/hasClass/removeClass to HTMLElement
  test-page.html         — Obsidian lifecycle simulator with controllable timing
  test-server.js         — serves test-page.html + plugin-bundle.js + styles.css
  plugin-bundle.js       — (generated) actual plugin code with Obsidian mock
```

### How it works

1. `build-test-bundle.mjs` uses esbuild to bundle `src/main.ts` as an IIFE, replacing `require('obsidian')` with `obsidian-shim.js` (exports mock Plugin, PluginSettingTab, Setting classes)
2. `test-page.html` loads the bundle and provides test harness functions:
   - `__initPlugin()` — instantiates the actual plugin class, calls `onload()`
   - `__injectDiagram(code, {mermaidDivDelay, svgRenderDelay})` — simulates Obsidian's 3-phase render:
     - Phase 1: create code block container, fire post-processors (no `.mermaid` yet)
     - Phase 2: after delay, create `.mermaid` div, fire post-processors again
     - Phase 3: after delay, Mermaid.js renders SVG into the container
   - `__injectPreExistingDiagram(code, svgDelay)` — `.mermaid` exists, SVG renders later
   - `__triggerLeafChange()` — fires `active-leaf-change` workspace event
   - `__unloadPlugin()` — calls `onunload()` for cleanup testing
3. Playwright tests control timing via delay parameters, then assert:
   - `.pretty-mermaid-enhanced` class appears (plugin detected and styled)
   - Inline `style.fill`/`style.stroke` are set on SVG elements
   - No `data-pm-user-styled` attributes leak into DOM
   - ViewBox is not modified
   - Expand button is present
   - Multiple diagrams and slow renders are handled

### Running tests

```bash
mise run test                                  # all Playwright tests
mise run typecheck                             # tsc -noEmit static analysis
mise run ci                                    # typecheck + build + test pipeline
mise run test:server                           # start E2E dev server (port 3000)
npx playwright test tests/specs/e2e-plugin     # E2E spec only
npx playwright test tests/specs/e2e-css-override  # CSS-specificity regression
```
