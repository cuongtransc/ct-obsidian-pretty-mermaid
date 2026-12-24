# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Pretty Mermaid is a project focused on enhancing Mermaid diagram styling for Obsidian. The project aims to make Mermaid diagrams more visually appealing with better colors, styling, and smooth appearance.

## Current State

An Obsidian plugin (id `ct-pretty-mermaid`), a fork of Calvin Ku's Pretty Mermaid:
- Diagrams are drawn by Obsidian's own renderer, Pele (Obsidian 1.15+), and themed through `--mermaid-*` CSS variables
- `src/`: plugin source (TypeScript); `scripts/esbuild.config.mjs` bundles it into `dist/`
- `tests/`: Playwright suite; tasks are in `mise.toml` (`mise run ci:fast`, `mise run ci`)
- `manifest.json`, `versions.json`: Obsidian plugin metadata; a tag equal to the manifest version triggers `.github/workflows/release.yml`, which publishes the files BRAT installs

## Development Plan

See `docs/02-development-plan.md` for the complete development roadmap with automated testing cycles.

## License

The project uses MIT License, so all contributions must be compatible with this license.