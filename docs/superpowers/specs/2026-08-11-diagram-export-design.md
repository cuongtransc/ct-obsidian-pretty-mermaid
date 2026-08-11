# Diagram Export (SVG + PNG) — Design

**Date:** 2026-08-11
**Status:** Approved, pending implementation plan

## Problem

Pretty Mermaid styles the live Mermaid SVG in Obsidian's DOM, but users have no
way to get that styled diagram out as an image file. Exporting the raw `.mmd`
source through external tools (e.g. `mmdc`) produces **default Mermaid colors,
not the plugin's palette**, because the palette lives only on the rendered DOM.
The only faithful source of a styled diagram is the rendered SVG itself.

## Goals

- Export the **rendered, styled** diagram (plugin palette intact) to a file.
- Support **SVG** (lossless vector) and **PNG** (raster with a quality/scale dial).
- Let quality default from a setting and be overridden per export.
- Save into the vault so it works on desktop and mobile (`isDesktopOnly: false`).

## Non-Goals (YAGNI)

- Clipboard copy, JPG/PDF output, batch/all-diagram export. Deferred; each can be
  added later without reworking this design.

## Key Technical Fact

The plugin applies its palette as **inline `!important` styles** directly on SVG
elements (`main.ts`: `style.setProperty('fill', …, 'important')` etc.). Therefore
a plain `svg.cloneNode(true)` already carries the palette colors — the same
technique `zoom.ts` uses. Fonts, background, and edge-label styling come from an
**injected `<style>`** (`generateThemeCss()`), so the export must embed that CSS
into the SVG to be fully self-contained.

## Architecture

One new module, `src/export.ts`, exposing a small, independently testable surface,
wired into existing UI (`main.ts` hover button, `zoom.ts` modal) and two new
settings.

### `src/export.ts`

```
serializeStyledSvg(svg: SVGElement, themeCss: string): string
```
- Clone the SVG (`cloneNode(true)`) — inline palette comes for free.
- Ensure `xmlns="http://www.w3.org/2000/svg"`, a `viewBox`, and explicit
  numeric `width`/`height` (derive from `getBBox()`/bounding rect if absent).
- Inject a `<defs><style>…</style></defs>` containing `themeCss` plus a full-size
  background `<rect>` so the exported file matches the in-app appearance and is
  not transparent where the app painted a background.
- Serialize with `XMLSerializer`. Return the string.
- **Depends on:** the DOM SVG node and `generateThemeCss(theme)` output.
- **Pure** aside from reading the passed node — no plugin/app coupling. Testable
  by asserting the returned string.

```
svgToPngBlob(svgString: string, scale: number): Promise<Blob>
```
- Load `svgString` into an `Image` (blob/data URL).
- Draw to a `<canvas>` sized `intrinsicWidth * scale` × `intrinsicHeight * scale`.
- `canvas.toBlob(…, 'image/png')`; reject if it yields `null`.
- `scale` is the **quality dial** (2 ⇒ 2× pixel density). No JPEG-style 0–100.
- **Depends on:** browser `Image`/`canvas`. Async.

### Save helper (in `export.ts`, thin `App` coupling)

```
saveDiagram(app, data: string | Blob, ext: 'svg' | 'png', baseName: string): Promise<string>
```
- Resolve target path via `app.fileManager.getAvailablePathForAttachment(name)`
  (honors the user's attachment-folder config), or `exportFolder` setting when set.
- Write with `app.vault.createBinary(path, arrayBuffer)`.
- Return the saved vault path (caller shows a `Notice`).
- Filename scheme: `<activeNoteBasename>-mermaid-<n>.<ext>`, where `<n>` is the
  diagram's index within the note; falls back to `diagram` when no active file.

## Data Flow

1. User clicks the hover download button (or a modal button).
2. UI opens an Obsidian `Menu`: **Export SVG**, **Export PNG 1× / 2× / 3× / 4×**
   (the `exportScale` default is marked).
3. On selection:
   - SVG: `serializeStyledSvg` → `saveDiagram(svgString, 'svg')`.
   - PNG: `serializeStyledSvg` → `svgToPngBlob(str, scale)` → `saveDiagram(blob, 'png')`.
4. Success → `Notice('Saved to <path>')`. Any failure → `Notice` with the reason.

## UI Wiring

- **`zoom.ts`** already adds the hover expand button (`addExpandButton`). Add a
  sibling download button the same way, and export buttons inside the zoom overlay.
  Both call into a small handler that builds the `Menu` and invokes `export.ts`.
- The handler needs `app`, `settings`, and `generateThemeCss(settings.theme)`; pass
  these in from `main.ts` when constructing/using the zoom modal so `export.ts`
  stays decoupled from plugin internals.

## Settings (add to `types.ts` + `settings.ts`)

- `exportScale: number` — default PNG scale. Default `2`. Dropdown 1×/2×/3×/4×.
- `exportFolder: string` — target folder; default `''` = Obsidian attachment folder.

Both added to `DEFAULT_SETTINGS`; settings tab gets a "Export" section.

## Error Handling

| Failure | Handling |
|---|---|
| No `<svg>` in the element | `Notice('No diagram found to export')`, abort |
| `canvas.toBlob` returns null | reject → `Notice('PNG export failed')` |
| Vault write throws | catch → `Notice('Export failed: <message>')` |
| `getBBox` unavailable / zero size | fall back to bounding-rect dimensions |

No silent failures; every path ends in a user-visible `Notice`.

## Testing

Repo is **Playwright-only** (real browser DOM + canvas via `tests/test-server.js`),
which is the correct environment for this feature. Add a `functional` E2E:

1. Render a styled diagram in the test page.
2. Assert `serializeStyledSvg` output **contains the inline palette fills** and the
   **embedded `<style>`** block (fidelity).
3. Assert `svgToPngBlob(str, scale)` produces a PNG whose decoded pixel dimensions
   equal `intrinsic × scale` for scale ∈ {1, 2, 3} (the quality dial works).
4. Assert the export menu is reachable from the hover button (wiring smoke test).

## Decisions Made

- **Save into the vault**, not a browser download — native Obsidian behavior,
  mobile-compatible.
- **Scale, not a quality percentage**, is the PNG knob — vector source has no
  lossy-compression quality; density is what matters.
```
