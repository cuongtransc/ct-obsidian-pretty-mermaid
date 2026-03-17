## Why

The plugin hardcodes `"trebuchet ms", verdana, arial, sans-serif` in 16 separate CSS declarations. Changing the font requires editing every instance. Switching to Helvetica via a single CSS custom property eliminates this duplication and makes the font trivially configurable.

## What Changes

- Introduce a `--pm-font-family` CSS custom property on `.pretty-mermaid-enhanced` set to `"Helvetica Neue", Helvetica, Arial, sans-serif`
- Replace all 16 hardcoded `font-family` declarations in `styles.css` with `var(--pm-font-family)`

## Capabilities

### New Capabilities
- `font-variable`: CSS custom property (`--pm-font-family`) for centralized font control across all diagram types

### Modified Capabilities

## Impact

- `styles.css`: All 16 `font-family` declarations replaced with variable reference
- `dist/styles.css`: Rebuilt output
- Visual: Diagrams render in Helvetica instead of Trebuchet MS
