## Context

Pretty Mermaid currently defines 25 CSS custom properties per theme via `getMermaidThemeVariables()` in `main.ts`, then applies them via injected `<style>` tags and static CSS in `styles.css`. Multi-color actor support exists only for the Redux theme's sequence diagrams. Dark mode support uses static `.theme-dark` CSS selectors in `styles.css` for Monochrome and Redux themes only.

Mermaid supports 50+ theme variables including `pie1`–`pie12`, `noteBkgColor`, `activationBkgColor`, `labelBoxBkgColor`, and more. The plugin currently handles less than half of these, causing inconsistent styling across diagram types.

## Goals / Non-Goals

**Goals:**
- Complete theme variable coverage for all 3 themes (Classic, Monochrome, Redux)
- Generalize multi-color element styling to work across all themes and diagram types
- Reactive dark mode that responds to Obsidian theme switches without page reload
- Harmonious pie chart color palettes per theme

**Non-Goals:**
- Migrating to Mermaid's `%%{init}%%` directive (future change — requires pipeline hooking)
- Adding new themes (Forest, Corporate, Neo — separate change)
- HandDrawn look support (limited to flowcharts/state diagrams upstream)
- Modifying Mermaid's rendering pipeline or layout engine

## Decisions

### 1. Expand `getMermaidThemeVariables()` return type

**Decision**: Add all missing variables to the theme variable objects rather than creating a separate configuration layer.

**Rationale**: The current architecture already maps theme → variable object → CSS injection. Expanding the object is the smallest change. An abstraction layer adds complexity without benefit since we only have 3 themes.

**Alternative considered**: Theme config files (JSON/YAML) loaded at runtime — rejected as over-engineering for 3 themes.

### 2. Generalize multi-color to all themes via a shared color palette system

**Decision**: Extract `REDUX_ACTOR_COLORS` into a per-theme palette map. Each theme gets an 8-color `[fill, stroke]` palette used for all multi-color elements (actors, nodes, classes, states, tasks, clusters).

**Rationale**: The Redux implementation already works. Making it theme-aware means each theme's multi-color palette matches its visual identity (purple gradients for Redux, warm tones for Classic, grayscale for Monochrome).

**Alternative considered**: CSS-only `nth-child` coloring — rejected because Mermaid's SVG structure varies by diagram type, making CSS selectors fragile. JS-based coloring (current approach) is more reliable.

### 3. Reactive dark mode via MutationObserver on `document.body`

**Decision**: Add a MutationObserver watching `document.body` for `class` attribute changes. When `.theme-dark` is added/removed, trigger `refreshAllMermaidDiagrams()` and select the appropriate color palette.

**Rationale**: Obsidian toggles dark mode by adding/removing `theme-dark` class on `<body>`. A MutationObserver is the standard way to react to this. The plugin already has a MutationObserver pattern for diagram detection.

**Alternative considered**: CSS custom properties with `prefers-color-scheme` media query — rejected because Obsidian's theme system doesn't necessarily follow OS preference.

### 4. Multi-color scope per diagram type

**Decision**: Apply multi-color cycling to these elements:
- Sequence: `rect.actor` + `line.actor-line` (existing)
- Flowchart: `.node rect/circle/ellipse/polygon`
- Class: `.classGroup rect`
- State: `.statediagram-state rect`
- Gantt: `.task0`–`.task3` (use palette instead of single color)
- Subgraph: `.cluster rect`

**Rationale**: These are the primary "container" elements users see. Edges, text, and annotations keep theme-consistent colors for readability.

## Risks / Trade-offs

- **[Performance]** More JS DOM manipulation on each diagram → Mitigated by running only once per `enhanceMermaidDiagram()` call (skip if already enhanced)
- **[Visual consistency]** Multi-color on all themes may look busy for Monochrome → Mitigated by using subtle grayscale gradient for Monochrome palette instead of saturated colors
- **[Mermaid version changes]** SVG class names may change in future Mermaid versions → Mitigated by using broad selectors and graceful fallback (elements without matching classes simply keep default styling)
- **[CSS specificity]** Inline styles from JS override CSS, which overrides Mermaid defaults → This is intentional and the correct specificity order
