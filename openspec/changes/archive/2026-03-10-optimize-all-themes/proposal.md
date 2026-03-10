## Why

The plugin's themes are incomplete — missing key Mermaid variables (pie chart colors, note backgrounds, activation styles, label boxes) causing diagrams to fall back to Mermaid defaults. Multi-color participant styling only works for Redux sequence diagrams. Dark mode relies on static CSS selectors rather than reactive detection. These gaps make diagrams look inconsistent across types and Obsidian themes.

## What Changes

- Add missing theme variables to all 3 themes: `pie1`–`pie12`, `noteBkgColor`, `noteBorderColor`, `noteTextColor`, `activationBkgColor`, `activationBorderColor`, `labelBoxBkgColor`, `labelBoxBorderColor`, `labelTextColor`, `loopTextColor`, `sequenceNumberColor`, `altBackground`, `nodeTextColor`
- Extend multi-color element styling from Redux-only sequence actors to all themes and diagram types (flowchart nodes, class diagrams, state diagrams, gantt tasks, subgraph clusters)
- Improve dark mode: use Obsidian's CSS variable detection for reactive light/dark switching instead of only `.theme-dark` static selectors
- Add per-theme pie chart color palettes (12 colors each) with distinct, harmonious progressions
- Refine existing theme color palettes based on research of professional Mermaid styling best practices

## Capabilities

### New Capabilities
- `complete-theme-variables`: Full coverage of all Mermaid theme variables across Classic, Monochrome, and Redux themes — pie colors, note styling, activation boxes, label boxes, sequence numbers
- `multi-color-elements`: Multi-color cycling for diagram elements across all themes — flowchart nodes, sequence actors, class boxes, state diagrams, gantt tasks, subgraph clusters
- `reactive-dark-mode`: Reactive dark mode detection using Obsidian CSS variables and MutationObserver on body class changes

### Modified Capabilities

## Impact

- `main.ts`: Theme variable maps expanded, new multi-color methods generalized from Redux-only, dark mode observer added
- `styles.css`: New CSS rules for pie charts, notes, activations, labels; updated dark mode selectors for all themes
- No new dependencies or breaking changes
- All existing theme selections continue to work with enhanced styling
