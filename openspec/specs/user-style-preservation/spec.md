### Requirement: Detect user-styled SVG elements before theme application
> Superseded in 2.0.0 by docs/superpowers/specs/2026-12-25-pele-theme-design.md: the plugin no longer marks author-styled elements to protect their fill and stroke, which the renderer keeps; it only checks for author label colors in the contrast pass.

The plugin SHALL scan all SVG elements within a Mermaid diagram for inline `fill`, `stroke`, or `color` declarations **whose priority is `!important`**, before adding any theme classes or applying multi-color styles. Each such element SHALL be marked with a `data-pm-user-styled` attribute.

An author directive lands as inline `fill`/`stroke` on the shape **and** inline `color` on the label; `color` is therefore part of detection, because repainting a shape whose label the plugin cannot recolor is what produces unreadable white-on-pastel text.

The `!important` priority is the discriminator and SHALL NOT be reduced to a presence check. Mermaid writes plain inline declarations of its own as defaults — `stroke` on `g.actor-man`, `fill: none` on `.messageLine0`/`.messageLine1` — and marks author directives `!important` so they beat its own theme stylesheet. A presence check tags those defaults, disabling the palette for entire diagram types; that is why an earlier implementation of this capability was deleted rather than corrected.

#### Scenario: Subgraph with user style directive
- **WHEN** a Mermaid diagram contains `style BA_Phase fill:#f5f5f5,stroke:#333,stroke-width:2px`
- **THEN** the `.cluster rect` element corresponding to BA_Phase SHALL have `data-pm-user-styled` attribute set before theme classes are applied

#### Scenario: Node with user style directive
- **WHEN** a Mermaid diagram contains `style ASIS fill:#fff,stroke:#333`
- **THEN** the `.node rect` element corresponding to ASIS SHALL have `data-pm-user-styled` attribute set

#### Scenario: Node with classDef directive
- **WHEN** a Mermaid diagram contains `classDef plat fill:#1f7a3a,stroke:#0d4d22,color:#fff` and `class WALLET plat`
- **THEN** the WALLET shape and its label SHALL both have `data-pm-user-styled` set, and the node SHALL keep the author's dark fill so the author's white label text stays readable

#### Scenario: Element without user style directive
- **WHEN** a Mermaid diagram element has no user `style` directive (its colors come from Mermaid's default CSS)
- **THEN** that element SHALL NOT have the `data-pm-user-styled` attribute

### Requirement: A node is user-styled as a whole
Each marked element SHALL promote the mark to its **nearest enclosing** `.node`, `.cluster`, `.classGroup`, or `.statediagram-state` group, and the multi-color pass SHALL skip the whole group. Fill and label color are a pair; recoloring one half breaks the contrast the author chose.

Promotion SHALL be nearest-ancestor, not containment: asking whether a group *contains* a mark would let one styled node inside a subgraph mark the entire cluster and strip its palette background.

#### Scenario: Author sets only a label color
- **WHEN** a diagram contains `style X color:#ffffff` with no fill
- **THEN** node X SHALL be skipped by the palette pass, rendering exactly as vanilla Mermaid would

#### Scenario: Styled node inside an unstyled subgraph
- **WHEN** a subgraph with no style directive contains a node carrying `classDef` colors
- **THEN** the node SHALL keep its author colors and the cluster SHALL still receive a palette background

### Requirement: Detection runs once per rendered SVG
The plugin SHALL mark an SVG at most once, recording that it has been scanned. Once the palette pass has run, the plugin's own inline `!important` fills are indistinguishable from author ones, so a second scan on refresh (theme switch, dark-mode toggle, leaf change) would tag every element and freeze the diagram at its current colors. Marks SHALL survive `removePrettyMermaidStyles()`; a genuine Mermaid re-render replaces the SVG element and receives a fresh scan.

#### Scenario: Dark-mode toggle after first paint
- **WHEN** a diagram with no author style directives has been enhanced and Obsidian then switches to dark mode
- **THEN** its nodes SHALL be repainted with the dark palette rather than retaining the light palette

### Requirement: CSS fill/stroke rules exclude user-styled elements
All CSS rules in `generateThemeCss()` that set `fill` or `stroke` properties SHALL use `:not([data-pm-user-styled])` on the target element selector so they do not apply to user-styled elements.

The static rules in `styles.css` do not carry the guard, and do not need it: Mermaid writes author `style`/`classDef` colors as inline `!important` declarations, which outrank an `!important` declaration from any stylesheet. Only the plugin's JS pass, which mutates the same inline declaration, can override an author color — so that is where preservation is enforced.

#### Scenario: CSS rule for cluster rect
- **WHEN** the generated rule `.pretty-mermaid-classic .cluster rect` sets fill/stroke
- **THEN** the selector SHALL be `.pretty-mermaid-classic .cluster rect:not([data-pm-user-styled])`

#### Scenario: User-styled element is not overridden by CSS
- **WHEN** an element has `data-pm-user-styled` and inline `style="fill:#f5f5f5"`
- **THEN** no plugin CSS rule SHALL override its fill or stroke values

### Requirement: JS color application skips user-styled elements
The `applyMultiColorElements()` function and its helpers (`colorElements`, `colorFlowchartNodes`, `colorGanttTasks`, and the actor-line loop) SHALL skip setting `fill` or `stroke` on any element that has the `data-pm-user-styled` attribute.

#### Scenario: Multi-color skips user-styled node
- **WHEN** `colorFlowchartNodes()` iterates over nodes and encounters one with `data-pm-user-styled`
- **THEN** it SHALL not modify that node's fill or stroke inline styles

#### Scenario: Multi-color applies to non-user-styled nodes
- **WHEN** `colorFlowchartNodes()` iterates over nodes and encounters one without `data-pm-user-styled`
- **THEN** it SHALL apply the palette fill and stroke as normal

### Requirement: Detection runs before theme class addition
The `markUserStyledElements()` function SHALL execute before `element.addClass('pretty-mermaid-enhanced')` and before `element.addClass('pretty-mermaid-<theme>')` in `enhanceMermaidDiagram()`.

#### Scenario: Execution order in enhanceMermaidDiagram
- **WHEN** `enhanceMermaidDiagram()` processes a new Mermaid element
- **THEN** the sequence SHALL be: (1) mark user-styled elements, (2) add theme classes, (3) apply Mermaid theme CSS, (4) apply multi-color elements

### Requirement: Non-color CSS properties are unaffected
CSS rules that set non-color properties (font-family, font-weight, font-size, border-radius, rx, stroke-width, stroke-dasharray, background, color) SHALL NOT include the `:not([data-pm-user-styled])` guard. Only `fill` and `stroke` value rules need the guard.

#### Scenario: Font styling still applies to user-styled elements
- **WHEN** an element has `data-pm-user-styled` (user specified fill/stroke)
- **THEN** the plugin's font-family, font-size, and font-weight rules SHALL still apply to that element
