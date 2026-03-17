## 1. CSS Fix

- [x] 1.1 Add `overflow: visible` to the `.pretty-mermaid-enhanced svg` rule in `styles.css`

## 2. ViewBox Expansion in JS

- [x] 2.1 Add `expandSvgViewBox(element: HTMLElement)` method in `main.ts` that reads the SVG's `viewBox` (or constructs one from `width`/`height`), expands it by ~10px on each side, and updates the attribute
- [x] 2.2 Call `expandSvgViewBox()` in `enhanceMermaidDiagram()` after Mermaid has rendered (after `applyMultiColorElements()`)

## 3. Build and Verify

- [x] 3.1 Rebuild dist (`npm run build`)
