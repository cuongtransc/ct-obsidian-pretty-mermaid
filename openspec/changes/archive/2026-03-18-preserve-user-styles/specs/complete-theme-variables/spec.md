## MODIFIED Requirements

### Requirement: CSS and JS injection include all new variables
The `generateThemeCss()` method SHALL inject CSS custom properties for all theme variables, and `styles.css` SHALL reference them for element styling. All fill and stroke CSS rules in both `generateThemeCss()` output and `styles.css` SHALL use `:not([data-pm-user-styled])` on the target element selector to avoid overriding user-specified colors.

#### Scenario: New variables appear in injected CSS
- **WHEN** a diagram is enhanced
- **THEN** the injected `<style>` element SHALL contain CSS custom properties for all theme variables including pie colors, note colors, activation colors, label box colors, loop text color, sequence number color, and alt background

#### Scenario: Generated CSS rules exclude user-styled elements
- **WHEN** `generateThemeCss()` produces CSS rules that set fill or stroke
- **THEN** each such rule's selector SHALL include `:not([data-pm-user-styled])` on the target SVG element
