## ADDED Requirements

### Requirement: Detect user-styled SVG elements before theme application
The plugin SHALL scan all SVG elements within a Mermaid diagram for pre-existing inline `fill` or `stroke` CSS properties before adding any theme classes or applying multi-color styles. Each element with pre-existing inline `fill` or `stroke` SHALL be marked with a `data-pm-user-styled` attribute.

#### Scenario: Subgraph with user style directive
- **WHEN** a Mermaid diagram contains `style BA_Phase fill:#f5f5f5,stroke:#333,stroke-width:2px`
- **THEN** the `.cluster rect` element corresponding to BA_Phase SHALL have `data-pm-user-styled` attribute set before theme classes are applied

#### Scenario: Node with user style directive
- **WHEN** a Mermaid diagram contains `style ASIS fill:#fff,stroke:#333`
- **THEN** the `.node rect` element corresponding to ASIS SHALL have `data-pm-user-styled` attribute set

#### Scenario: Element without user style directive
- **WHEN** a Mermaid diagram element has no user `style` directive (its colors come from Mermaid's default CSS)
- **THEN** that element SHALL NOT have the `data-pm-user-styled` attribute

### Requirement: CSS fill/stroke rules exclude user-styled elements
All CSS rules in `styles.css` and `generateThemeCss()` that set `fill` or `stroke` properties SHALL use `:not([data-pm-user-styled])` on the target element selector so they do not apply to user-styled elements.

#### Scenario: CSS rule for cluster rect
- **WHEN** the CSS rule `.pretty-mermaid-classic .cluster rect` sets fill/stroke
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
