## Why

The plugin's `!important` CSS rules and JS inline style application override user-specified Mermaid `style` directives (e.g., `style BA_Phase fill:#f5f5f5,stroke:#333`). Users who customize diagram colors in their Mermaid source code see those customizations crushed by the plugin's theming. The plugin should enhance diagrams that have no custom styling while respecting diagrams where the user has explicitly chosen colors.

## What Changes

- Add a detection step (`markUserStyledElements`) that runs before any theme application, scanning SVG elements for pre-existing inline `fill`/`stroke` styles and marking them with a `data-pm-user-styled` attribute
- Update all fill/stroke CSS rules in `styles.css` to use `:not([data-pm-user-styled])` selectors so they skip user-styled elements
- Update `generateThemeCss()` in `main.ts` to include the same `:not([data-pm-user-styled])` guard on fill/stroke rules
- Update `applyMultiColorElements()` and its helper functions to skip elements marked with `data-pm-user-styled`

## Capabilities

### New Capabilities
- `user-style-preservation`: Detect and preserve user-specified Mermaid `style` directive colors, preventing the plugin from overriding them

### Modified Capabilities
- `multi-color-elements`: Multi-color element application must skip user-styled elements
- `complete-theme-variables`: Theme CSS rules for fill/stroke must exclude user-styled elements

## Impact

- `styles.css`: ~100 CSS selectors with fill/stroke get `:not([data-pm-user-styled])` added
- `main.ts`: New `markUserStyledElements()` function; updates to `generateThemeCss()`, `colorElements()`, `colorFlowchartNodes()`, `colorGanttTasks()`
- `dist/styles.css` and `dist/main.js`: Rebuilt outputs
