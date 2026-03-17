## Context

`styles.css` contains 16 hardcoded `font-family: "trebuchet ms", verdana, arial, sans-serif` declarations spread across Classic theme base, node labels, edge labels, subgraphs, sequence/class/state/git diagram selectors. One instance omits `!important`; the other 15 use it.

## Goals / Non-Goals

**Goals:**
- Centralize all font declarations behind a single CSS custom property
- Switch the default font from Trebuchet MS to Helvetica Neue/Helvetica

**Non-Goals:**
- Adding a settings UI for font selection (future work)
- Changing font-size or font-weight values
- Touching any TypeScript/plugin code

## Decisions

**CSS custom property on `.pretty-mermaid-enhanced`**
Define `--pm-font-family: "Helvetica Neue", Helvetica, Arial, sans-serif` on the base `.pretty-mermaid-enhanced` selector. All 16 `font-family` declarations become `var(--pm-font-family)`. The `!important` flags remain as-is since they're needed to override Mermaid's inline styles.

*Alternative considered*: Using `:root`-level variable. Rejected because the variable is scoped to this plugin's enhanced containers, not the whole document.

## Risks / Trade-offs

- **[Helvetica availability]** → Helvetica/Helvetica Neue are not installed on most Windows/Linux systems. The fallback to Arial is metric-compatible, so layout won't shift—only the typeface differs slightly.
- **[No visual change on non-macOS]** → Acceptable; Arial is close enough and already in the current stack as a fallback.
