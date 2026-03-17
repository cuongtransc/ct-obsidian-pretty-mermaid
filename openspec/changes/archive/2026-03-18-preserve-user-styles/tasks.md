## 1. Detection Function in main.ts

- [x] 1.1 Add `markUserStyledElements(element: HTMLElement)` method that scans SVG elements for pre-existing inline `fill` or `stroke` styles and adds `data-pm-user-styled` attribute to each matching element
- [x] 1.2 Call `markUserStyledElements()` in `enhanceMermaidDiagram()` BEFORE adding theme classes and BEFORE `applyMermaidTheme()`/`applyMultiColorElements()`

## 2. JS Color Application Guards

- [x] 2.1 Update `colorElements()` to skip elements with `data-pm-user-styled` attribute
- [x] 2.2 Update `colorFlowchartNodes()` to skip elements with `data-pm-user-styled` attribute
- [x] 2.3 Update `colorGanttTasks()` to skip elements with `data-pm-user-styled` attribute
- [x] 2.4 Update the actor-line loop in `applyMultiColorElements()` to skip elements with `data-pm-user-styled` attribute

## 3. Dynamic CSS Guards (generateThemeCss)

- [x] 3.1 Update all fill/stroke CSS rules in `generateThemeCss()` to use `:not([data-pm-user-styled])` on the target element selector

## 4. Static CSS Guards (styles.css)

- [x] 4.1 Update all fill/stroke `!important` rules in the Classic theme light mode section to add `:not([data-pm-user-styled])` to the target element selector
- [x] 4.2 Update all fill/stroke `!important` rules in the Classic theme dark mode section
- [x] 4.3 Update all fill/stroke `!important` rules in the Monochrome theme light mode section
- [x] 4.4 Update all fill/stroke `!important` rules in the Monochrome theme dark mode section

## 5. Build and Verify

- [x] 5.1 Rebuild dist (run `npm run build`)
- [x] 5.2 Verify no fill/stroke `!important` rules remain without `:not([data-pm-user-styled])` guard (excluding non-SVG-element rules like container background)
