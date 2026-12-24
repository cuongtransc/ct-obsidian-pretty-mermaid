# Theme Obsidian's Pele diagrams through `--mermaid-*` variables (v2.0.0)

Date: 2026-12-25. Status: awaiting review.

## Why

Obsidian 1.15 (2026-11-02) stopped shipping Mermaid.js. Mermaid code blocks are drawn by Obsidian's own library, Pele ([changelog](https://obsidian.md/changelog/2026-11-02-desktop-v1.15.0/)). The plugin colors diagrams by matching Mermaid.js markup (`.node rect`, `.cluster`, `.nodeLabel`, …) and painting inline styles. Pele's markup has none of those names.

Measured on 2026-12-25 with `lib/pele.min.js` (Pele 1.13.0) taken from the installed Obsidian 1.16.2, run in this repo's e2e harness with plugin `main` at `4eb2a3e`:

| Plugin part | On Pele |
|---|---|
| Theme palette (Classic / Monochrome) | No effect: every shape's computed fill is identical with and without the plugin |
| Font | No effect |
| Mermaid selectors (`.node`, `.cluster`, `.nodeLabel`, `.actor`, `.note`) | 0 matches |
| Container frame, expand and export buttons | Work |
| Label contrast pass | Runs (repaired 1 cluster title) |

The 98 green Playwright tests render with Mermaid.js 12.4.1 from a CDN, a renderer Obsidian no longer uses.

## Goal

The plugin themes diagrams in Obsidian 1.15 and later again, using only the surface Obsidian published for that purpose, and the test suite renders with the same library Obsidian ships.

## What Obsidian publishes

The 1.15 changelog's developer section: "Added `--mermaid-*` CSS variables for colors, corner radius, and font weights." In Obsidian 1.16.2's `app.css` (read from the app archive):

- 22 variables are defined: `--mermaid-background`, `--mermaid-text-color`, `--mermaid-muted-color`, `--mermaid-line-color`, `--mermaid-surface`, `--mermaid-surface-alt`, `--mermaid-border-color`, `--mermaid-accent`, `--mermaid-critical`, `--mermaid-error`, `--mermaid-radius`, `--mermaid-title-weight`, `--mermaid-heading-weight`, `--mermaid-bold-weight`, `--mermaid-color-1` … `--mermaid-color-8`. The font comes from `--font-mermaid`.
- One rule on `body, .mermaid` maps them to Pele's inputs (`--pele-surface: var(--mermaid-surface)`, …). Because that rule also matches `.mermaid`, a `--mermaid-*` value set on the diagram container is picked up by that diagram.

Probe (same Pele file, a page with that mapping rule, a container class setting five variables and `--font-mermaid`):

```
plain   Plain: fill rgb(243, 243, 243) stroke rgb(138, 138, 138) text rgb(31, 31, 31)
        Authored: fill rgb(15, 118, 110) stroke rgb(19, 78, 74) text rgb(255, 255, 255)
        cluster rgb(230, 230, 230)  font sans-serif
themed  Plain: fill rgb(236, 236, 255) stroke rgb(147, 112, 219) text rgb(51, 51, 51)
        Authored: fill rgb(15, 118, 110) stroke rgb(19, 78, 74) text rgb(255, 255, 255)
        cluster rgb(255, 255, 222)  font "Helvetica Neue", Helvetica, Arial, sans-serif
```

A node the author colored with `style` keeps its color in both rows: Pele writes author colors as inline styles, and the theme arrives through variables that only feed the defaults.

## Design

### 1. A theme is a table of variable values

`src/themes.ts` holds, for each theme (`classic`, `monochrome`) and each mode (light, dark), one value for each `--mermaid-*` variable the theme sets, plus `--font-mermaid`. The values come from the existing palettes:

| Variable | Classic light | Source today |
|---|---|---|
| `--mermaid-surface` / `--mermaid-border-color` | `#ECECFF` / `#9370DB` | palette entry 1 |
| `--mermaid-surface-alt` | `#ffffde` | the old cluster background (`clusterBkg`) |
| `--mermaid-background` | `#ffffff` | the container frame's background |
| `--mermaid-text-color`, `--mermaid-line-color` | `#333333` | `THEME_INKS.classic.onLight` |
| `--mermaid-color-1` … `-8` | the 8 palette border colors | `THEME_PALETTES` |
| `--font-mermaid` | `"Helvetica Neue", Helvetica, Arial, sans-serif` | `--pm-font-family` |

Dark mode and Monochrome follow the same mapping from their existing rows (Monochrome light's alternate surface is `#f3f4f6`). The container frame keeps the border and background `src/styles.css` gives it per theme and mode today, and `--mermaid-background` is set to that same background, so label backdrops match the frame. Variables the theme does not set keep Obsidian's values.

`generateThemeCss(theme, isDark)` returns one rule, `.mermaid.pretty-mermaid-<theme> { … }`, and the plugin injects it in a `<style>` element as today. Mode is chosen as today (`body.theme-dark`), and the theme observer regenerates the rule on a mode switch.

### 2. The plugin stops painting elements

Removed from `src/main.ts`: `applyMultiColorElements`, `colorElements`, `colorFlowchartNodes`, `colorGanttTasks`, `markUserStyledElements`, `isUserStyled`, `fixLabelClipping`, and the `data-pm-user-styled` / `data-pm-user-scanned` markers in `src/types.ts`. Removed from `src/styles.css`: every rule that targets Mermaid.js markup. What remains in `enhanceMermaidDiagram`: add the container classes, add the buttons, run the contrast pass.

Consequence, accepted: nodes no longer alternate through eight colors. All default nodes share the surface color; clusters and notes use the alternate surface; pie, mindmap and other series diagrams use `--mermaid-color-1` … `-8`. Alternating node colors would need Pele's internal class names (`pele-node`), which Obsidian has not published.

### 3. Kept, and re-proved on Pele

- **Label contrast pass** (`src/contrast.ts`): it names no selectors, so it runs unchanged. Its `isUserStyled` argument is replaced: a label is author-styled when it, or its `<text>`, has an inline `fill` or `color` that is not a `var(...)` (Pele writes none of its own on labels). Repairs are removed when the plugin is turned off or unloaded.
- **Export** (`src/export.ts`): an exported file must not depend on Obsidian's variables. `serializeStyledSvg` resolves every `var(...)` to its computed value on the clone (fills, strokes, font) before serializing. PNG export goes through the same string.
- **Export button** on hover and its menu.
- **PDF height cap** (`@media print` rule).
- **Settings**: enable, theme, PNG scale, export folder. Unchanged.

### 4. Removed: the zoom modal

Obsidian 1.15 makes diagrams responsive and adds zoom and pan. `src/zoom.ts` keeps only the hover export button; the expand button, the modal and their CSS are removed.

### 5. Versioning

- `manifest.json`: `version` 2.0.0, `minAppVersion` 1.15.0. `versions.json` gains `"2.0.0": "1.15.0"` and keeps `"1.1.0": "0.15.0"`, so Obsidian older than 1.15 stays on 1.1.0.
- README, `docs/01-architecture.md` and `docs/03-showcase.md` describe the plugin as built: no multi-color nodes, no zoom modal, Obsidian 1.15+.

### 6. Tests render with Pele

- `pele` (npm, repository `github.com/obsidianmd/pele`) becomes a dev dependency pinned to exactly 1.13.0, added with `ct deps add npm pele@1.13.0 --dev`. The e2e test server serves it from `node_modules`; the CDN `<script>` for Mermaid.js is removed from the test pages, so the suite no longer needs the network.
- The test page includes the mapping rule Obsidian's `app.css` has on `body, .mermaid`, copied into a fixture with the Obsidian version it came from.
- Specs deleted with the code they test: `mermaid-directive-contract`, `user-style-detection`, `classdef-contrast`, `color-override`, `e2e-css-override`, `subgraph-styling`, `label-clipping`, `basic`, `label-contrast-matrix` and `label-tspan-contrast` (both rewritten on Pele as test 4), and the Mermaid.js fixture servers on ports 3000 and 3001.
- New or rewritten specs, each asserting computed styles on Pele output:
  1. Each theme × mode: a default node's fill, stroke and label color, a cluster's fill, an edge's stroke and the font equal the theme table.
  2. Author colors: a node colored by `style` and one by `classDef` keep their fill, stroke and label color in every theme × mode.
  3. Toggling the plugin off restores Obsidian's values; switching theme or mode changes them without a re-render.
  4. Contrast: a label on an author-colored dark fill with no author text color is repaired to at least 4.5:1; a readable label is not touched. A matrix of eight diagram types × theme × mode has no label under 4.5:1, graded by an oracle independent of the plugin's code.
  5. Export: the serialized SVG contains no `var(`, and its node fill equals the themed fill; PNG export still produces a blob.
  6. Print: the height cap still applies.
  7. A canary that fails when Obsidian's contract changes: with only the mapping rule, setting `--mermaid-surface` on the container changes a default node's fill.

### Error handling

No new failure paths. A diagram Pele cannot parse shows Obsidian's error; the plugin adds its classes and buttons only when the container holds an `svg`.

## Facts from the old output and where they go

| Fact the plugin showed before | In 2.0.0 |
|---|---|
| Theme colors on nodes, clusters, notes, actors | Kept, through variables |
| Eight alternating node colors | Dropped (section 2) |
| Light and dark palettes, live switch | Kept |
| Helvetica font | Kept, through `--font-mermaid` |
| Author `style` / `classDef` colors kept | Kept, by the renderer; test 2 |
| Readable labels | Kept; test 4 |
| Labels widened against clipping | Dropped: Pele measures its own text and uses no foreignObject |
| Zoom modal | Dropped (section 4) |
| SVG / PNG export, PDF cap, settings | Kept; tests 5 and 6 |

## Out of scope

Alternating node colors; supporting Obsidian older than 1.15 in 2.0.0; new themes; Pele-specific selectors of any kind.

## Not verified

- Obsidian for iOS and Android switched to Pele in the same release: the changelog read is the desktop one. The user checks one diagram on the phone after 2.0.0 is installed.
- The real app: the harness has Pele and the mapping rule, not Obsidian itself. After the release the user confirms one flowchart in a real note changes color with the theme setting.

## Checks that will judge this

- `.github/workflows/ci.yml`: typecheck, build, Playwright on the pull request.
- `mise.toml`: `ci:fast` (typecheck) while working; `ci` once at the end.
- `tsconfig.json`: TypeScript 7 defaults (strict).
- `ct deps add`: package age and `osv-scanner` on the lockfile change.
- Pre-push `ct-leak-guard`: committer identity.
- `.github/workflows/release.yml`: the tag must equal `manifest.json`'s version.
