# CT Pretty Mermaid

Gives the Mermaid diagrams in Obsidian a consistent color theme in light and dark mode, repairs labels that are hard to read, and exports diagrams as SVG or PNG.

**Requires Obsidian 1.15 or later.** Older versions of Obsidian stay on plugin version 1.1.0.

![version](https://img.shields.io/badge/version-2.0.0-blue.svg) ![Obsidian Plugin](https://img.shields.io/badge/Obsidian-Plugin-purple.svg) ![MIT License](https://img.shields.io/badge/license-MIT-green.svg)

This is a fork of [Pretty Mermaid](https://github.com/savourylie/obsidian-pretty-mermaid) by Calvin Ku, published under the plugin id `ct-pretty-mermaid`.

## Features

- **Two themes**: *Classic* (lavender nodes, purple borders, pale yellow groups and sequence/class notes) and *Monochrome* (white and gray, for documents and presentations).
- **Set through Obsidian's variables**: Obsidian 1.15 draws diagrams with its own renderer, [Pele](https://github.com/obsidianmd/pele). A theme sets Obsidian's `--mermaid-*` variables and the diagram font on each diagram. All default nodes share one surface color, subgraph clusters and sequence/class diagram notes use the alternate surface color, and pie charts and mindmaps use the theme's eight series colors.
- **Light and dark mode**: each theme has its own dark palette and follows Obsidian's mode when you switch.
- **Your colors are kept**: the renderer keeps the colors you set with `style` or `classDef`.
- **Readable labels**: each label is checked against the shape behind it and recolored when the contrast is below 4.5:1. A text color you set yourself is never repainted.
- **Export**: save a diagram as SVG or PNG at 1× to 4× from the button in its top-left corner. The exported file holds concrete colors, so it does not depend on Obsidian's variables.
- **PDF export**: a tall diagram is scaled to fit one page instead of leaving a blank page before it.

Zooming and panning are built into Obsidian 1.15, so the plugin's own zoom view is gone.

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

There is nothing to add to your notes: the plugin styles Mermaid diagrams as Obsidian renders them. Diagrams already on screen when you enable the plugin are styled at the next change it watches for, such as switching to another note or tab, another diagram appearing, or switching light/dark mode.

### Settings

| Setting | What it does | Default |
|---|---|---|
| Enable Pretty Mermaid | Turns the styling on or off | On |
| Theme | Classic or Monochrome | Classic |
| Default PNG scale | Pixel density for PNG export, 1× to 4× | 2× |
| Default export folder | Desktop only: folder for exported images, `~` allowed | Downloads |

### Exporting a diagram

Hover a diagram and press the export button in its top-left corner, then choose:

- **Export SVG (lossless)** or **Export PNG 1× to 4×**: on desktop, saves straight to the export folder
- **Save SVG as…** or **Save PNG as…**: opens a save dialog (desktop)

On mobile, exports are saved to the vault's attachment folder. The exported file has the theme's colors written into it and names the diagram's fonts; the font files themselves are not embedded.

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

The tests render diagrams with the npm package `pele` 1.13.0, a dev dependency used only by the tests, so running them needs no network access. Every pull request runs the same steps in GitHub Actions.

### Releasing

1. On a branch, bump the version and commit:

   ```bash
   npm version 2.1.0 --no-git-tag-version   # bumps package.json, package-lock.json, manifest.json, versions.json
   git commit -am "chore: release 2.1.0"
   ```

2. Push the branch, open a pull request and merge it once CI passes.
3. Tag the merge commit on `main` with the manifest version and push only the tag:

   ```bash
   git switch main && git pull --ff-only
   git tag 2.1.0 && git push origin 2.1.0
   ```

The `Release` workflow builds the tag and attaches `main.js`, `manifest.json` and `styles.css`, which is what BRAT installs. The tag must equal the version in `manifest.json` (no `v` prefix).

### Documentation

- [`docs/01-architecture.md`](docs/01-architecture.md): render flow, theming, observers, export, tests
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

- Fork of [Pretty Mermaid](https://github.com/savourylie/obsidian-pretty-mermaid), created by Calvin Ku & [Claude](https://claude.ai)
- Built for the [Obsidian](https://obsidian.md) community, for diagrams written in [Mermaid](https://mermaid.js.org) syntax

## Support

[GitHub Issues](https://github.com/cuongtransc/ct-obsidian-pretty-mermaid/issues)
