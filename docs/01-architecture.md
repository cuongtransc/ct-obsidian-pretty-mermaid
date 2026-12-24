# Architecture: Pretty Mermaid Plugin

Requires Obsidian 1.15 or later, where Mermaid code blocks are drawn by Obsidian's own renderer, Pele. Older versions of Obsidian stay on plugin version 1.1.0.

## Render flow

```
Obsidian renders a note
        |
        v
Obsidian creates <div class="mermaid"> and Pele puts an <svg> in it
        |
        v
The plugin finds the container (post-processor or observer)
        |
        +--> svg has children --> enhanceMermaidDiagram
        |                           1. add .pretty-mermaid-enhanced and .pretty-mermaid-<theme>
        |                           2. write the theme rule into <head>
        |                           3. label contrast pass
        |                           4. add the export button
        |
        +--> not yet          --> observeUntilSvgReady: a MutationObserver on that
                                  container, then enhanceMermaidDiagram again
```

The plugin does not modify the shapes the renderer drew. The one exception is the contrast pass, which recolors unreadable labels.

## Component overview

```
src/
  main.ts      - Plugin lifecycle, post-processor, observers, theme rule injection
  themes.ts    - One table of CSS variable values per theme and mode; theme inks
  styles.css   - Container frame, export button, dark-mode filter reset, print rule
  contrast.ts  - Measures each label against the shape behind it and repairs low contrast
  zoom.ts      - The export button: shown on hover, on keyboard focus, and always on touch screens
  export.ts    - SVG serialization, PNG rasterization, save strategies, export menu
  settings.ts  - Settings tab (enable, theme, PNG scale, export folder)
  types.ts     - Settings type and defaults
```

## Theming

`themes.ts` holds each theme (Classic, Monochrome) in light and dark mode as a table of values for:

| Variable | Used for |
|---|---|
| `--mermaid-background` | equals the container frame's background |
| `--mermaid-surface`, `--mermaid-border-color` | default nodes; all share one surface color |
| `--mermaid-surface-alt` | subgraph clusters, sequence and class diagram notes |
| `--mermaid-text-color`, `--mermaid-line-color` | labels and edges |
| `--mermaid-color-1` … `--mermaid-color-8` | series colors, as in pie charts and mindmaps |
| `--font-mermaid` | diagram font (Helvetica Neue, Helvetica, Arial) |

`generateThemeCss()` turns a table into one rule, `.mermaid.pretty-mermaid-<theme> { ... }`, injected as `<style id="pretty-mermaid-theme-<theme>">`. Obsidian hands the `--mermaid-*` values to the renderer, so a theme, mode or setting change applies without rendering the diagram again. Variables the theme does not set keep Obsidian's values.

Author colors (`style`, `classDef`) are kept by the renderer: it writes them on the shapes themselves, while the variables only feed its defaults.

`styles.css` gives the container its frame (a border and background per theme and mode) and resets the `filter` of the diagram `<svg>` in dark mode, so an inversion filter from a theme cannot flip the palette.

The source names no renderer markup: no Pele class names and no Mermaid.js selectors. A test enforces this.

## Observers

| Trigger | Action |
|---|---|
| Markdown post-processor | enhance the `.mermaid` containers in the rendered element |
| Per-container `MutationObserver` | wait for the `<svg>` of a container that is not ready, then disconnect |
| `MutationObserver` on `document.body` (child list) | catch containers and svgs added later, re-renders included; debounced 100 ms |
| `MutationObserver` on `document.body` (`class`) | light/dark switch: remove and re-apply after 100 ms |
| `active-leaf-change` | remove and re-apply after 200 ms |

A change in the settings tab also removes and re-applies. Each `<svg>` is enhanced once. The plugin remembers the svg, not the container, because the renderer replaces the svg in the same container when its width or font changes; the new svg is then enhanced again. Turning the plugin off or unloading it removes the classes, the theme rule, the export button and the contrast repairs. Unloading also disconnects the observers and cancels every pending refresh, and nothing is enhanced while the plugin is off.

## Label contrast pass

The renderer picks a readable label color on nodes the author filled. `enforceLabelContrast()` (`contrast.ts`) repairs the labels that are still unreadable, such as gantt task labels and pie percentages. It names no selectors: for each label it composites the filled shapes behind it, translucent ones included, over the frame's background, computes the WCAG contrast ratio and, below 4.5:1, repaints the label with the theme's light or dark ink, or black or white when neither ink reaches 4.5:1. A text color the author set is never repainted. Repaired labels are marked `data-pm-contrast-fixed`, so the next run measures from the original colors and the repairs can be removed.

## Export

```
Export button (top-left of the diagram; the renderer's zoom controls are top-right)
  --> showExportMenu(): Export SVG, Export PNG 1x-4x, Save SVG as..., Save PNG as...
  --> serializeStyledSvg(): clone the SVG at its natural size (the zoom is ignored), replace every var(...) with its computed value,
                            write the diagram font and per-label fonts
  --> svgToPngBlob(): for PNG, draw the SVG on a canvas at the chosen scale
  --> resolveSaveStrategy():
        mobile                      -> vault attachment folder (app.vault.createBinary)
        desktop, "Save ... as"      -> native save dialog (showSaveFilePicker), when available
        desktop, default            -> configured OS folder, or ~/Downloads (Node fs)
```

File names are `<note name>-mermaid.<ext>`; saving to a folder adds a numeric suffix when the file exists. The plugin stays `isDesktopOnly: false`: Node modules are reached through `window.require` only on desktop.

Zooming and panning are done by Obsidian; the plugin has no zoom view.

## PDF export

A `@media print` rule in `styles.css` caps a diagram's height to one page. Without it, a tall diagram is stretched to page width, no longer fits, and is pushed to the next page, leaving a blank bordered page before it.

## Tests

```
tests/e2e/
  build-test-bundle.mjs     - bundles src/main.ts (with obsidian-shim.js) and pele
  obsidian-shim.js          - build-time replacement for require('obsidian')
  obsidian-mock.js          - adds addClass/hasClass/removeClass to HTMLElement
  obsidian-mermaid-vars.css - Obsidian 1.16.2's mapping from --mermaid-* to --pele-*,
                              with stand-in values for Obsidian's theme
  pele-page.html            - Obsidian lifecycle simulator (needs <meta charset="utf-8">)
  test-server.js            - serves the page at /pele on port 3002
  plugin-bundle.js, pele-bundle.js - generated
tests/specs/
  pele-helpers.js           - page URL and shared helpers
  pele-contract.spec.js     - canary: --mermaid-* variables still reach Pele
  pele-theme.spec.js        - theme values, author colors, on/off and mode switches, src markup ban
  pele-contrast.spec.js     - label repairs and a readability matrix over diagram types
  e2e-plugin.spec.js        - lifecycle and render timing
  pele-mount.spec.js        - diagrams mounted as Obsidian does: re-renders and zoom
  export.spec.js            - export, save strategies, export button
  pdf-export.spec.js        - print height cap
```

The tests render with the npm package `pele` 1.13.0, a dev dependency used only by tests. The harness is not Obsidian itself, so a change in Obsidian's variable mapping does not show up in it until the copied rule is updated.

### Running tests

```bash
mise run test          # all Playwright tests
mise run typecheck     # tsc -noEmit
mise run ci            # typecheck + build + tests
npx playwright test --config tests/playwright.config.ts tests/specs/pele-theme.spec.js
```
