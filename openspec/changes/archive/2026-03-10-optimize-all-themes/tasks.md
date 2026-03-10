## 1. Complete Theme Variables

- [x] 1.1 Add missing variables to `getMermaidThemeVariables()` for all 3 themes: `noteBkgColor`, `noteBorderColor`, `noteTextColor`, `activationBkgColor`, `activationBorderColor`, `labelBoxBkgColor`, `labelBoxBorderColor`, `labelTextColor`, `loopTextColor`, `sequenceNumberColor`, `altBackground`, `nodeTextColor`
- [x] 1.2 Add `pie1`–`pie12` color definitions for Classic theme (warm purple/yellow/green progression)
- [x] 1.3 Add `pie1`–`pie12` color definitions for Monochrome theme (grayscale progression)
- [x] 1.4 Add `pie1`–`pie12` color definitions for Redux theme (vibrant purple-accented multi-color)
- [x] 1.5 Update `generateThemeCss()` to inject CSS custom properties for all new variables
- [x] 1.6 Add CSS rules in `styles.css` for pie chart slices, note boxes, activation boxes, and label boxes referencing new variables

## 2. Multi-Color Element System

- [x] 2.1 Define 8-color `[fill, stroke]` palettes for Classic theme (light + dark variants)
- [x] 2.2 Define 8-color `[fill, stroke]` palettes for Monochrome theme (light + dark variants)
- [x] 2.3 Refactor `applyMultiColorActors()` into a generalized `applyMultiColorElements()` method that works for all diagram types
- [x] 2.4 Add multi-color cycling for flowchart nodes (`.node rect/circle/ellipse/polygon`)
- [x] 2.5 Add multi-color cycling for class diagram boxes (`.classGroup rect`)
- [x] 2.6 Add multi-color cycling for state diagram states (`.statediagram-state rect`)
- [x] 2.7 Add multi-color cycling for gantt chart tasks (`.task0`–`.task3`)
- [x] 2.8 Add multi-color cycling for subgraph clusters (`.cluster rect`)
- [x] 2.9 Call `applyMultiColorElements()` for all themes in `enhanceMermaidDiagram()`, not just Redux

## 3. Reactive Dark Mode

- [x] 3.1 Add a MutationObserver on `document.body` watching `class` attribute changes for `theme-dark`
- [x] 3.2 On dark mode toggle, trigger `refreshAllMermaidDiagrams()` to reapply styling with correct palette
- [x] 3.3 Clean up the theme observer in `onunload()`
- [x] 3.4 Add dark mode CSS rules for Classic theme (currently missing — Monochrome and Redux already have them)

## 4. Build & Verify

- [x] 4.1 Run TypeScript type check (`tsc --noEmit`)
- [x] 4.2 Build production bundle and verify `dist/` output
- [x] 4.3 Verify no regressions in existing theme behavior
