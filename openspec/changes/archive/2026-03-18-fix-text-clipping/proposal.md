## Why

The plugin overrides Mermaid's font from Trebuchet MS to Helvetica Neue/Helvetica via CSS, but Mermaid calculates node dimensions (rect width/height) based on the original font's character metrics. Since Helvetica has different character widths than Trebuchet MS, some labels overflow their node boundaries, causing the last few characters to be cut off.

## What Changes

- Add `overflow: visible` to the SVG container to prevent clipping at the SVG boundary
- Add padding to SVG node shapes to give text breathing room when the substituted font renders wider than expected

## Capabilities

### New Capabilities
- `text-overflow-fix`: Prevent text clipping in Mermaid diagram nodes when plugin font overrides change character widths

### Modified Capabilities

## Impact

- `styles.css`: New CSS rules for SVG overflow and node text padding
- Visual: Labels that were previously cut off will be fully visible
