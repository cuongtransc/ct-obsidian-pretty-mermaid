## ADDED Requirements
> Superseded in 2.0.0 by docs/superpowers/specs/2026-12-25-pele-theme-design.md: the multi-color palette selection requirement (`applyMultiColorActors`) no longer applies; the theme observer and dark palettes remain.

### Requirement: Plugin observes Obsidian theme changes
The plugin SHALL set up a MutationObserver on `document.body` watching for `class` attribute changes to detect when Obsidian switches between light and dark mode.

#### Scenario: User switches from light to dark mode
- **WHEN** Obsidian adds the `theme-dark` class to `document.body`
- **THEN** the plugin SHALL refresh all diagram styling within 200ms using dark mode palettes

#### Scenario: User switches from dark to light mode
- **WHEN** Obsidian removes the `theme-dark` class from `document.body`
- **THEN** the plugin SHALL refresh all diagram styling within 200ms using light mode palettes

### Requirement: Theme observer is cleaned up on unload
The plugin SHALL disconnect the theme MutationObserver when the plugin is unloaded.

#### Scenario: Plugin unloads
- **WHEN** the plugin's `onunload()` method is called
- **THEN** the theme observer SHALL be disconnected and set to null

### Requirement: Dark mode detection is used for multi-color palette selection
The `applyMultiColorActors` method (and its generalized equivalent) SHALL check `document.body.classList.contains('theme-dark')` to select the appropriate palette variant.

#### Scenario: Multi-color in dark mode
- **WHEN** a diagram is enhanced while `theme-dark` is present on body
- **THEN** the dark mode color palette SHALL be used for all multi-color elements

### Requirement: Classic theme has dark mode support
The Classic theme SHALL have dark mode CSS rules matching the pattern established by Monochrome and Redux themes.

#### Scenario: Classic theme in dark mode
- **WHEN** the Classic theme is active and Obsidian is in dark mode
- **THEN** diagram backgrounds, node fills, text colors, and borders SHALL use dark-appropriate variants of the Classic palette
