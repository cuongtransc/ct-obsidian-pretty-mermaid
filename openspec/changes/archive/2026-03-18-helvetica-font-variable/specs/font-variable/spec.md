## ADDED Requirements

### Requirement: CSS custom property for font family
The `.pretty-mermaid-enhanced` selector SHALL define a `--pm-font-family` CSS custom property with the value `"Helvetica Neue", Helvetica, Arial, sans-serif`.

#### Scenario: Variable is defined on enhanced container
- **WHEN** a Mermaid diagram has the `.pretty-mermaid-enhanced` class
- **THEN** the computed value of `--pm-font-family` on that element SHALL be `"Helvetica Neue", Helvetica, Arial, sans-serif`

### Requirement: All font-family declarations use the variable
Every `font-family` declaration in `styles.css` that previously specified `"trebuchet ms", verdana, arial, sans-serif` SHALL be replaced with `var(--pm-font-family)`.

#### Scenario: Node labels use the font variable
- **WHEN** a Classic theme node label is rendered
- **THEN** its `font-family` SHALL resolve to `var(--pm-font-family)`

#### Scenario: Edge labels use the font variable
- **WHEN** an edge label is rendered in any diagram type
- **THEN** its `font-family` SHALL resolve to `var(--pm-font-family)`

#### Scenario: No hardcoded trebuchet font-family remains
- **WHEN** `styles.css` is inspected
- **THEN** there SHALL be zero occurrences of `"trebuchet ms"` in `font-family` declarations
