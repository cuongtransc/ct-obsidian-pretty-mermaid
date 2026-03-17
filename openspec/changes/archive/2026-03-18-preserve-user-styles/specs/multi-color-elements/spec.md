## MODIFIED Requirements

### Requirement: Multi-color applies to flowchart nodes
The plugin SHALL color flowchart nodes (`node rect`, `node circle`, `node ellipse`, `node polygon`) using the theme's color palette, cycling through colors by node index. Elements with the `data-pm-user-styled` attribute SHALL be skipped.

#### Scenario: Flowchart with 4 nodes
- **WHEN** a flowchart with 4 nodes is rendered and none have user style directives
- **THEN** each node SHALL have a different fill and stroke color from the palette

#### Scenario: Flowchart with mix of styled and unstyled nodes
- **WHEN** a flowchart has 4 nodes and 2 have user `style` directives
- **THEN** the 2 user-styled nodes SHALL retain their user-specified colors and the other 2 SHALL receive palette colors

### Requirement: Multi-color applies to sequence diagram actors
The plugin SHALL color sequence diagram actors (`rect.actor`) and lifelines (`line.actor-line`) using the theme's palette. Each participant SHALL have a consistent color for both top and bottom actor boxes. Elements with `data-pm-user-styled` SHALL be skipped.

#### Scenario: Sequence with 3 participants
- **WHEN** a sequence diagram with 3 participants is rendered and none have user styles
- **THEN** each participant's actor boxes (top and bottom) and lifeline SHALL use the same palette color, different from other participants

### Requirement: Multi-color applies to class diagram boxes
The plugin SHALL color class diagram groups (`.classGroup rect`) using the theme's palette. Elements with `data-pm-user-styled` SHALL be skipped.

#### Scenario: Class diagram with 5 classes
- **WHEN** a class diagram with 5 classes is rendered
- **THEN** each class box without user styles SHALL have a different color from the palette

### Requirement: Multi-color applies to state diagram states
The plugin SHALL color state diagram state boxes (`.statediagram-state rect`) using the theme's palette. Elements with `data-pm-user-styled` SHALL be skipped.

#### Scenario: State diagram with multiple states
- **WHEN** a state diagram is rendered
- **THEN** each state without user styles SHALL have a different color from the palette, cycling if more states than palette colors

### Requirement: Multi-color applies to gantt chart tasks
The plugin SHALL color gantt chart tasks using the theme's palette instead of a single task color. Elements with `data-pm-user-styled` SHALL be skipped.

#### Scenario: Gantt chart with tasks across sections
- **WHEN** a gantt chart is rendered
- **THEN** tasks without user styles SHALL cycle through palette colors

### Requirement: Multi-color applies to subgraph clusters
The plugin SHALL color subgraph cluster backgrounds (`.cluster rect`) using the theme's palette. Elements with `data-pm-user-styled` SHALL be skipped.

#### Scenario: Flowchart with 3 subgraphs
- **WHEN** a flowchart with 3 subgraphs is rendered and none have user styles
- **THEN** each subgraph SHALL have a different background color from the palette

#### Scenario: Flowchart with mix of styled and unstyled subgraphs
- **WHEN** a flowchart has 3 subgraphs and 1 has a user `style` directive
- **THEN** the user-styled subgraph SHALL retain its color and the other 2 SHALL receive palette colors
