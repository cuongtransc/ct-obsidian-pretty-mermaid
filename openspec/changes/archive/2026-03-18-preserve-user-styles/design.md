## Context

The plugin applies colors through three overlapping layers:
1. **Static CSS** (`styles.css`): ~266 `!important` declarations for fill, stroke, and other properties
2. **Dynamic CSS** (`generateThemeCss()` in `main.ts`): Injects a `<style>` element with `!important` fill/stroke rules using CSS variables
3. **JS inline styles** (`applyMultiColorElements()` in `main.ts`): Directly sets `element.style.fill` and `element.style.stroke` on SVG elements

The `!important` in CSS is structurally necessary because Mermaid generates ID-based selectors inside SVG `<style>` blocks (specificity `1,0,0`), which outrank the plugin's class-based selectors (`0,2,1`).

When a user writes `style BA_Phase fill:#f5f5f5,stroke:#333` in Mermaid source, Mermaid applies those as inline `style` attributes on the SVG element. The plugin's `!important` CSS overrides these inline styles, and the JS layer then overwrites them again.

## Goals / Non-Goals

**Goals:**
- Preserve user-specified `style` directive colors by detecting and skipping user-styled elements
- Maintain the plugin's ability to theme all non-user-styled elements (keep `!important` where needed)

**Non-Goals:**
- Handling `classDef`/`class` directive preservation (future work — these produce CSS classes, not inline styles, and require source parsing)
- Refactoring the three-layer color architecture into a single source of truth (separate cleanup)
- Adding a UI toggle for this behavior (it should always be on)

## Decisions

### Detection via inline style attribute before theme application

Before adding any theme classes or running `applyMultiColorElements()`, scan all SVG elements for pre-existing inline `fill` or `stroke` styles. Mark them with `data-pm-user-styled` attribute.

This works because Mermaid applies user `style` directives as inline `style` attributes, while default element colors come from CSS classes in the SVG's internal `<style>` block. The detection runs in `enhanceMermaidDiagram()` before any theme classes are added, so the only inline styles present are from Mermaid's rendering.

*Alternative considered*: Parsing Mermaid source for `style` directives. More robust but requires finding the source text (which may not be in the DOM after Mermaid renders) and adds parsing complexity.

*Alternative considered*: Removing `!important` and using high-specificity selectors. Rejected because Mermaid's ID-based selectors in SVG `<style>` blocks outrank any class-based selector.

### CSS exemption via `:not([data-pm-user-styled])`

All CSS rules in both `styles.css` and `generateThemeCss()` that set `fill` or `stroke` properties get `:not([data-pm-user-styled])` appended to their innermost selector. Rules for non-color properties (font-family, font-weight, border-radius, etc.) remain unchanged.

Example: `.pretty-mermaid-classic .cluster rect` becomes `.pretty-mermaid-classic .cluster rect:not([data-pm-user-styled])`

### JS exemption via attribute check

All color-applying functions (`colorElements`, `colorFlowchartNodes`, `colorGanttTasks`, and the actor-line loop) check `el.hasAttribute('data-pm-user-styled')` before setting fill/stroke. If present, skip that element.

## Risks / Trade-offs

- **[False positives on some diagram types]** → Some Mermaid diagram types may set default inline styles (not from user `style` directives). These elements would be incorrectly preserved. Mitigation: flowcharts are the primary use case for `style` directives, and Mermaid uses CSS classes for flowchart defaults.
- **[CSS selector verbosity]** → Adding `:not(...)` to ~100 selectors increases `styles.css` size. Mitigation: the selectors are still simple and performant; `:not()` with attribute selectors has negligible performance impact.
- **[classDef not handled]** → Users who use `classDef`/`class` directives won't benefit from this change. Mitigation: document this limitation; `style` directives are far more common for inline color customization.
