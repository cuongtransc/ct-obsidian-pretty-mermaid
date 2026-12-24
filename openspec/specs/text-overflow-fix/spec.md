### Requirement: SVG overflow is visible
> Superseded in 2.0.0 by docs/superpowers/specs/2026-12-25-pele-theme-design.md: the plugin no longer expands the SVG `viewBox`, and it no longer sets `overflow: visible`. The renderer's zoom relies on the SVG clipping its content, so a zoomed diagram would otherwise paint over the note. None of the requirements below apply any more.

The plugin SHALL set `overflow: visible` on Mermaid SVG elements to prevent the browser from clipping content at the SVG viewport boundary.

#### Scenario: Text near SVG edge is not clipped
- **WHEN** a Mermaid diagram has text labels that extend slightly beyond the SVG's computed viewBox
- **THEN** the text SHALL remain fully visible and not be clipped

### Requirement: SVG viewBox is expanded for breathing room
The plugin SHALL expand the SVG `viewBox` by a small margin (approximately 10px on each side) after Mermaid renders, to provide space for text that may render wider under the substituted font.

#### Scenario: Diagram with long node labels
- **WHEN** a Mermaid diagram contains nodes with labels where the last characters would be clipped under font substitution
- **THEN** the expanded viewBox SHALL provide enough space for the full text to be visible

#### Scenario: ViewBox expansion preserves diagram layout
- **WHEN** the plugin expands the SVG viewBox
- **THEN** the visual position and scale of diagram elements SHALL remain essentially unchanged (no noticeable shift or resize)

### Requirement: ViewBox expansion handles missing viewBox
The plugin SHALL handle SVGs that have no `viewBox` attribute by reading the SVG's `width` and `height` attributes to construct one before expanding.

#### Scenario: SVG without viewBox attribute
- **WHEN** a Mermaid SVG has `width` and `height` attributes but no `viewBox`
- **THEN** the plugin SHALL construct a viewBox from the dimensions and then expand it
