# CT Pretty Mermaid

Makes Mermaid diagrams in Obsidian easier to read: a consistent color palette in light and dark mode, labels that are never clipped or unreadable, a zoom view, and SVG/PNG export. Works on desktop and mobile.

![version](https://img.shields.io/badge/version-1.1.0-blue.svg) ![Obsidian Plugin](https://img.shields.io/badge/Obsidian-Plugin-purple.svg) ![MIT License](https://img.shields.io/badge/license-MIT-green.svg)

This is a fork of [Pretty Mermaid](https://github.com/calvinku/pretty-mermaid) by Calvin Ku, published under the plugin id `ct-pretty-mermaid`.

## Features

- **Two themes**: *Classic* (multi-color palette based on Mermaid's lavender and yellow) and *Monochrome* (white and gray, for documents and presentations).
- **Light and dark mode**: each theme has its own dark palette and follows Obsidian's mode when you switch.
- **Your colors are kept**: nodes you color yourself with `style` or `classDef` are left as you wrote them.
- **Readable labels**: every label is checked against the shape behind it and corrected when the contrast is too low, including diagrams that pin a Mermaid theme with `%%{init: ...}%%`. Labels are widened so restyled text is not cut off.
- **Zoom view**: hover a diagram and press the expand button for a full-screen view with pan and zoom.
- **Export**: save a diagram as SVG (lossless) or PNG at 1× to 4×, from the hover button or the zoom view.
- **PDF export**: a tall diagram is scaled to fit one page instead of leaving a blank page before it.
- **Responsive**: diagrams scale to the width of the note.

See [`docs/03-showcase.md`](docs/03-showcase.md) for sample diagrams to try.

## Installation

### With BRAT (recommended, desktop and mobile)

1. Install and enable the [BRAT](https://github.com/TfTHacker/obsidian42-brat) community plugin
2. Open Settings > BRAT > Add beta plugin
3. Paste `https://github.com/cuongtransc/ct-obsidian-pretty-mermaid` and pick the latest version
4. Enable "CT Pretty Mermaid" in Settings > Community plugins

BRAT also keeps the plugin up to date.

### Manual

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/cuongtransc/ct-obsidian-pretty-mermaid/releases/latest)
2. Copy them to your vault's `.obsidian/plugins/ct-pretty-mermaid/` folder
3. Enable the plugin in Settings > Community plugins

### Coming from `pretty-mermaid`

The plugin id changed from `pretty-mermaid` to `ct-pretty-mermaid`. Install it as above and enable it once per vault; the old plugin can then be removed.

## Usage

The plugin styles every Mermaid diagram as soon as it is enabled. There is nothing to add to your notes.

### Settings

| Setting | What it does | Default |
|---|---|---|
| Enable Pretty Mermaid | Turns the styling on or off | On |
| Theme | Classic or Monochrome | Classic |
| Default PNG scale | Pixel density for PNG export, 1× to 4× | 2× |
| Default export folder | Desktop only: folder for exported images, `~` allowed | Downloads |

### Exporting a diagram

Hover a diagram and press the export button (or open the zoom view and use the export button there), then choose:

- **Export SVG (lossless)** or **Export PNG 1× to 4×**: saves straight to the export folder
- **Save SVG as…** or **Save PNG as…**: opens a save dialog (desktop)

On mobile, exports are saved to the vault's attachment folder. The exported file carries the theme's fonts and colors, so it looks the same outside Obsidian.

## Development

Tasks are defined in [`mise.toml`](mise.toml); the same steps work with plain npm.

```bash
git clone https://github.com/cuongtransc/ct-obsidian-pretty-mermaid.git
cd ct-obsidian-pretty-mermaid
npm ci

npm run dev      # rebuild on change
npm run build    # typecheck and bundle into dist/
```

### Tests

The suite is Playwright, run against a small harness that simulates Obsidian's render lifecycle.

```bash
npx playwright install chromium
npm run build
npx playwright test --config tests/playwright.config.ts
```

The test pages load a pinned Mermaid version from a CDN, so the tests need network access. Every pull request runs the same steps in GitHub Actions.

### Releasing

```bash
npm version 1.2.0 --no-git-tag-version   # bumps package.json, manifest.json, versions.json
git commit -am "chore: release 1.2.0" && git tag 1.2.0 && git push origin main 1.2.0
```

The `Release` workflow builds the tag and attaches `main.js`, `manifest.json` and `styles.css`, which is what BRAT installs. The tag must equal the version in `manifest.json` (no `v` prefix).

### Documentation

- [`docs/01-architecture.md`](docs/01-architecture.md): render flow, styling layers, observers, export, tests
- [`docs/02-development-plan.md`](docs/02-development-plan.md): the original development plan and test layout
- [`docs/03-showcase.md`](docs/03-showcase.md): sample diagrams

## Contributing

1. Fork the repository and create a branch
2. Make your change and add a test
3. Open a pull request; CI must pass

## Security

The plugin makes no network requests. To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

MIT, see [LICENSE](LICENSE).

## Acknowledgments

- Fork of [Pretty Mermaid](https://github.com/calvinku/pretty-mermaid), created by [Calvin Ku](https://github.com/calvinku) & [Claude](https://claude.ai)
- Built for the [Obsidian](https://obsidian.md) community, on top of [Mermaid](https://mermaid.js.org)

## Support

[GitHub Issues](https://github.com/cuongtransc/ct-obsidian-pretty-mermaid/issues)
