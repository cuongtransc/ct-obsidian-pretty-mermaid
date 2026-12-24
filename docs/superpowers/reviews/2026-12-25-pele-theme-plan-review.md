# Plan review: pele-theme (plan at c186382)

Reviewer: one fresh high-tier agent, read-only, with the plan, its spec and the code. Every finding below was checked against the code before the plan was changed; all were confirmed.

## Blocking

| # | Finding | Fix in the plan |
|---|---|---|
| B1 | Task 2 drops the `/` route, but the Playwright server readiness URL is `/`: the suite would time out at start | Readiness URL becomes `/pele` |
| B2 | Task 5 deletes `addExpandButton`, the only code adding `pretty-mermaid-zoomable`; the export button (`opacity: 0` without that class) would never show | `addExportButton` adds the class; the test hovers and asserts opacity 1 |
| B3 | Task 2's stylesheet instruction, read literally, deletes the dark frame backgrounds and the inversion-filter guard and keeps the white one | The rules to keep are listed by selector; frame background asserted per theme × mode; `--mermaid-background` set to the frame background; spec sentence corrected |
| B4 | Tasks 4 and 5 relied on a `beforeEach` that `export.spec.js` does not have | Each new test starts with `open(page)` |
| B5 | The test pinning "no renderer names in `src/`" was never committed and never seen failing | `git add -A src tests`; a red run of that test is added |
| B6 | Task 6's grep could never be empty (it matched strings the plan itself adds) | Split into a prose grep over the documents and a harness grep over `tests` |

## Important

| # | Finding | Fix in the plan |
|---|---|---|
| I1 | Assertions rested on Pele markup nobody had recorded (`<tspan>`, inner `<style>`, slice and edge element types) | Measured with the Pele file Obsidian 1.16.2 ships and recorded in the plan; helpers read the glyph carrier; `hasAuthorColor` ignores `var(` values |
| I2 | The mode-switch contrast test passed vacuously (same ink before and after) | A pale author-filled node is added; fixed/not-fixed is asserted in both directions |
| I3 | Spec test 3 (toggle off, theme change, no re-render) had no test | `window.__setSettings` in the harness; two tests |
| I4 | Turning the plugin off or unloading left repaired labels painted | `clearContrastRepairs`, called from `removePrettyMermaidStyles`; two tests |
| I5 | Two contrast specs were deleted with no equivalent | A matrix of eight diagram types × theme × mode with an independent oracle; spec updated |
| I6 | Font-weight inlining kept but its test deleted | A test is added |

## Minor

M1 and M2 (inexact "Expected: FAIL" reasons), M3 (spec sentence on author-styled labels), M4 (`mise.toml` comments), M5 (unload assertion also passes on a renamed id), M6 (`inlineSelfContainedStyles` and font weight): all applied. M7: Task 4 now states that save paths, name dedupe and the failure notice are unchanged.

## Also changed as a result

Monochrome light's alternate surface is `#f3f4f6` (the old cluster background), not `#f9fafb`: `#f9fafb` is the frame's own background, so clusters would have been invisible.
