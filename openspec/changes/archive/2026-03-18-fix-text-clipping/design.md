## Context

The plugin overrides Mermaid's default font (Trebuchet MS) with Helvetica Neue/Helvetica via the `--pm-font-family` CSS variable. Mermaid calculates node rectangle sizes based on text measurements using the original font. When the CSS font override renders text wider than expected, the last characters of labels overflow their containers.

Current CSS on the SVG:
```css
.pretty-mermaid-enhanced svg {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 0 auto;
}
```

There is no `overflow: visible` on the SVG or its parent, so any text that extends beyond the SVG's computed `viewBox` gets clipped by the browser's default SVG overflow behavior.

## Goals / Non-Goals

**Goals:**
- Ensure all text in Mermaid diagram nodes is fully visible regardless of font substitution
- Prevent SVG-level clipping of content near diagram edges

**Non-Goals:**
- Recalculating node sizes in JavaScript to match the new font (too invasive, would fight Mermaid internals)
- Changing the font back to Trebuchet MS

## Decisions

### Use `overflow: visible` on SVG element

Set `overflow: visible` on the `.pretty-mermaid-enhanced svg` rule. By default, SVGs clip content at their viewport boundary. Making overflow visible allows text that extends slightly beyond the computed viewBox to remain visible.

*Alternative considered*: Adding horizontal padding to the SVG container. This doesn't help because the clipping happens at the SVG viewport level, not the CSS container level.

### Add SVG-level padding via viewBox manipulation in JS

After Mermaid renders, read the SVG's `viewBox`, expand it by a small margin (e.g., 10px on each side), and update it. This gives the diagram breathing room without changing the visual layout. Combined with `overflow: visible`, this handles both edge clipping and tight node boundaries.

*Alternative considered*: CSS-only padding on node shapes. SVG `rect` elements don't have CSS padding — the text position is absolute within the SVG coordinate system, so CSS padding on the rect wouldn't move the text.

## Risks / Trade-offs

- **[Slight extra whitespace around diagrams]** → The viewBox expansion adds ~10px margin. This is barely noticeable and preferable to clipped text.
- **[overflow: visible may show artifacts]** → If Mermaid generates content outside the intended viewport (rare), it would now be visible. Mitigation: the viewBox expansion is small and controlled.
