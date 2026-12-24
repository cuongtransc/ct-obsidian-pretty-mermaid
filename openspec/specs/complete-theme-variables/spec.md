## ADDED Requirements
> Superseded in 2.0.0 by docs/superpowers/specs/2026-12-25-pele-theme-design.md: the Mermaid.js theme variables, the Redux theme and the `data-pm-user-styled` selectors are gone; themes set only `--mermaid-*` variables and `--font-mermaid`.

### Requirement: All themes define pie chart colors
Each theme (Classic, Monochrome, Redux) SHALL define 12 pie chart color variables (`pie1`–`pie12`) that are visually harmonious with the theme's palette.

#### Scenario: Pie chart renders with theme colors
- **WHEN** a pie chart diagram is rendered with any theme active
- **THEN** each slice SHALL use the corresponding `pie1`–`pie12` color from the active theme instead of Mermaid defaults

#### Scenario: Pie chart colors are distinct
- **WHEN** a pie chart has up to 12 slices
- **THEN** each slice SHALL have a visually distinct color that is distinguishable from adjacent slices

### Requirement: All themes define note styling variables
Each theme SHALL define `noteBkgColor`, `noteBorderColor`, and `noteTextColor` variables that match the theme's visual identity.

#### Scenario: Sequence diagram notes use theme colors
- **WHEN** a sequence diagram with notes is rendered
- **THEN** note boxes SHALL use the theme's `noteBkgColor` for background, `noteBorderColor` for border, and `noteTextColor` for text

### Requirement: All themes define activation styling variables
Each theme SHALL define `activationBkgColor` and `activationBorderColor` for sequence diagram activation boxes.

#### Scenario: Activation boxes use theme colors
- **WHEN** a sequence diagram with activation boxes is rendered
- **THEN** activation boxes SHALL use the theme's `activationBkgColor` and `activationBorderColor`

### Requirement: All themes define label box variables
Each theme SHALL define `labelBoxBkgColor`, `labelBoxBorderColor`, and `labelTextColor` for sequence diagram label boxes.

#### Scenario: Label boxes use theme colors
- **WHEN** a sequence diagram with loop/alt/opt labels is rendered
- **THEN** label boxes SHALL use the theme's label box variables

### Requirement: All themes define loop and sequence number colors
Each theme SHALL define `loopTextColor` and `sequenceNumberColor`.

#### Scenario: Loop text uses theme color
- **WHEN** a sequence diagram with loop blocks is rendered
- **THEN** loop text SHALL use the theme's `loopTextColor`

### Requirement: All themes define state diagram alt background
Each theme SHALL define `altBackground` for deep composite state backgrounds.

#### Scenario: Nested state diagram uses alt background
- **WHEN** a state diagram with nested composite states is rendered
- **THEN** deep composite states SHALL use the theme's `altBackground` color

### Requirement: CSS and JS injection include all new variables
The `generateThemeCss()` method SHALL inject CSS custom properties for all theme variables, and `styles.css` SHALL reference them for element styling. All fill and stroke CSS rules in both `generateThemeCss()` output and `styles.css` SHALL use `:not([data-pm-user-styled])` on the target element selector to avoid overriding user-specified colors.

#### Scenario: New variables appear in injected CSS
- **WHEN** a diagram is enhanced
- **THEN** the injected `<style>` element SHALL contain CSS custom properties for all theme variables including pie colors, note colors, activation colors, label box colors, loop text color, sequence number color, and alt background

#### Scenario: Generated CSS rules exclude user-styled elements
- **WHEN** `generateThemeCss()` produces CSS rules that set fill or stroke
- **THEN** each such rule's selector SHALL include `:not([data-pm-user-styled])` on the target SVG element
