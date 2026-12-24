# Pretty Mermaid Plugin Development Plan

> This is the plan the plugin was built from. The cycles below are kept as a record; the commands, test layout and CI sections describe the repository as it is now. For how the plugin works, see `docs/01-architecture.md`.

## Project Overview
Pretty Mermaid is an Obsidian plugin that enhances Mermaid diagram rendering with better styling, colors, and smooth appearance. This document outlines our development approach using automated testing with Playwright.

## Development Philosophy
**Cycle-based Development**: Develop → Auto-Verify → Manual Review (if needed) → Fix

Each cycle focuses on a specific feature set with automated verification to ensure quality and prevent regressions.

---

## Development Cycles

### **Cycle 1: Foundation & Setup**
**Goal**: Get basic plugin structure working in Obsidian with testing framework

**Develop**:
- Set up Obsidian plugin project structure using official template
- Create basic plugin scaffold with TypeScript
- Set up Playwright testing framework
- Configure development environment with hot reload
- Create test vault with sample Mermaid diagrams

**Auto-Verify**:
- Plugin loads in Obsidian without errors
- Basic plugin appears in settings
- Development workflow (npm run dev) works
- Playwright can launch Obsidian and take screenshots

**Manual Review**: Verify plugin shows up in Obsidian settings

**Fix**: Address any TypeScript compilation, loading, or test setup issues

---

### **Cycle 2: Mermaid Detection & Injection**
**Goal**: Identify and target Mermaid diagrams in Obsidian

**Develop**:
- Hook into Obsidian's markdown post-processor
- Detect Mermaid code blocks and rendered diagrams
- Create basic CSS injection system
- Add visual regression tests for diagram detection

**Auto-Verify**:
- Plugin successfully detects Mermaid diagrams
- Can inject custom CSS without breaking existing functionality
- No performance impact on non-Mermaid content
- Screenshots show proper diagram rendering

**Manual Review**: Verify detection works across different diagram types

**Fix**: Refine detection logic and CSS injection timing

---

### **Cycle 3: Basic Styling Improvements**
**Goal**: Implement core visual enhancements

**Develop**:
- Create improved color schemes (better than default)
- Fix common sizing/cropping issues
- Add smooth transitions and better typography
- Expand test coverage for visual changes

**Auto-Verify**:
- Visual regression tests pass for improved styling
- No layout breaking or text readability issues
- Works across different Obsidian themes (light/dark)
- Performance tests show no significant slowdown

**Manual Review**: Compare before/after screenshots for visual quality

**Fix**: Adjust colors and sizing for edge cases

---

### **Cycle 4: Advanced Styling Features**
**Goal**: Add sophisticated styling options

**Develop**:
- Multiple preset themes (professional, colorful, minimal)
- Dynamic sizing controls
- Better alignment options
- Theme-specific visual regression tests

**Auto-Verify**:
- Theme switching works seamlessly
- Diagrams scale properly in different contexts
- Maintains compatibility with Obsidian's responsive design
- All theme presets pass visual tests

**Manual Review**: Test theme switching user experience

**Fix**: Refine theme consistency and responsive behavior

---

### **Cycle 5: User Configuration**
**Goal**: Make it customizable for users

**Develop**:
- Settings panel for theme selection
- Toggle for enabling/disabling features
- Custom CSS override options
- Tests for settings persistence and UI

**Auto-Verify**:
- Settings persist across Obsidian restarts
- Changes apply immediately without reload
- Settings UI renders correctly
- All configuration options work as expected

**Manual Review**: Test settings panel usability

**Fix**: Improve settings UX and add validation

---

### **Cycle 6: Polish & Distribution**
**Goal**: Prepare for public release

**Develop**:
- Performance optimization
- Error handling and edge cases
- Documentation and README
- Comprehensive test suite

**Auto-Verify**:
- Works across different Obsidian versions
- No memory leaks or performance issues
- All edge cases handled gracefully
- Full test coverage passes

**Manual Review**: Final user experience testing

**Fix**: Final bug fixes and optimization

---

## Playwright Testing Framework

### **Test Structure**
```
tests/
├── fixtures/                       # Sample Mermaid markdown for visual tests
├── manual/                         # Manual reproduction scenarios
├── e2e/                            # E2E harness (build + Obsidian mock)
│   ├── build-test-bundle.mjs       # esbuild: bundles src/main.ts with shim
│   ├── obsidian-shim.js            # Compile-time `require('obsidian')` mock
│   ├── obsidian-mock.js            # Runtime DOM helpers (addClass, etc.)
│   ├── test-page.html              # Obsidian render-lifecycle simulator
│   └── test-server.js              # Static server (port via PORT env var)
├── specs/
│   ├── basic.spec.ts               # Visual regression baseline
│   ├── subgraph-styling.spec.js    # Subgraph palette assertions
│   ├── color-override.spec.js      # Inline style override semantics
│   ├── e2e-plugin.spec.js          # Full plugin lifecycle in a browser
│   ├── e2e-css-override.spec.js    # CSS specificity regression (computed styles)
│   ├── user-style-detection.spec.js       # Author style/classDef colors are kept
│   ├── mermaid-directive-contract.spec.js # Canary: Mermaid marks author styles !important
│   ├── classdef-contrast.spec.js   # classDef nodes keep readable text
│   ├── label-contrast-matrix.spec.js      # Label contrast across themes and modes
│   ├── label-tspan-contrast.spec.js       # Sequence note text contrast
│   ├── label-clipping.spec.js      # Labels are not truncated
│   ├── export.spec.js              # SVG/PNG export and save strategies
│   └── pdf-export.spec.js          # Print layout (one diagram per page)
├── playwright.config.ts
├── test-server.js                  # Visual fixture server
└── test-server-color.js            # Color-override fixture server
```

### **Test Types**

**Visual Regression Testing**:
- Screenshot comparison of Mermaid diagrams
- Before/after styling changes
- Cross-theme compatibility
- Different diagram types and sizes

**Functional Testing**:
- Plugin loading and initialization
- Settings changes and persistence
- CSS injection and removal
- Performance impact measurement

**Test Scenarios**:
- Flowchart diagrams
- Sequence diagrams
- Gantt charts
- Class diagrams
- Light/dark theme compatibility
- Various diagram complexities

### **Automation Commands**

The project uses [mise](https://mise.jdx.dev/) for task orchestration. See
`mise.toml` for the full task definitions.

```bash
# Setup
mise deps                     # Install dependencies (also automatic before mise run)
mise run clean                # Remove dist/ and node_modules/

# Development
mise run dev                  # Watch-mode esbuild
mise run build                # Production build — depends on typecheck
mise run ext:install          # Install dist/ into Obsidian vaults (needs obsidian-plugin-install on PATH)

# Quality
mise run typecheck            # tsc -noEmit static analysis
mise run test                 # Full Playwright suite
mise run ci:fast              # Fast check while working: typecheck only

# CI
mise run ci                   # typecheck + build + test
```

Direct Playwright invocations remain available for targeted spec filters:

```bash
npx playwright test                                      # all specs
npx playwright test --grep visual                        # visual regression
npx playwright test tests/specs/e2e-css-override         # CSS regression
npx playwright test --update-snapshots                   # refresh baselines
```

### **Development Workflow**

1. **Make Changes**: Edit plugin code under `src/`
2. **Auto-Verify**: `mise run typecheck && mise run test`
3. **Review Results**:
   - Tests pass → continue
   - Tests fail → inspect `playwright-report/` and diff images under `test-results/`
4. **Update Baselines**: `npx playwright test --update-snapshots` if changes are intentional
5. **Manual Check**: Only when tests fail or for final review
6. **Pre-commit**: `mise run ci` runs the full typecheck + build + test pipeline

### **CI/CD Integration**
- `.github/workflows/ci.yml`: typecheck, build and the Playwright suite on every pull request and on `main`
- `.github/workflows/release.yml`: a tag equal to the version in `manifest.json` builds the plugin and publishes `main.js`, `manifest.json` and `styles.css` as a GitHub release (what BRAT installs)
- `.github/dependabot.yml`: weekly update pull requests for npm packages and GitHub Actions

---

## Technical Architecture

### **Plugin Structure**

```
src/
├── main.ts        Plugin lifecycle, post-processor, MutationObservers, palette application
├── themes.ts      Color palettes (light/dark), CSS variable + theme CSS generation
├── styles.css     Static CSS: layout, base theme rules, dark-mode filter reset, zoom UI
├── zoom.ts        Hover expand/export buttons + fullscreen pan/zoom modal
├── export.ts      SVG/PNG export: serialize, rasterize, save, export menu
├── contrast.ts    Label contrast measurement and repair
├── settings.ts    Settings tab UI (enable/disable, theme picker, export options)
└── types.ts       PrettyMermaidSettings, ColorPalette, DOM marker names
```

See `docs/01-architecture.md` for the full render-flow and observer architecture.

### **Key Technologies**
- **TypeScript**: Type-safe plugin development
- **Obsidian API**: Plugin integration and hooks
- **Playwright**: Automated testing and visual regression
- **CSS**: Styling enhancements and themes

### **Common Issues Addressed**
- Diagram cropping and sizing problems
- Poor default color schemes
- Lack of alignment options
- Inconsistent styling across themes
- Performance impact on large documents

---

## Success Metrics

### **Quality Metrics**
- All visual regression tests pass
- No performance degradation > 5%
- Zero crashes or errors in normal usage
- Cross-theme compatibility maintained

### **User Experience Metrics**
- Improved diagram readability
- Consistent styling across themes
- Intuitive settings interface
- Smooth transitions and animations

### **Development Metrics**
- Automated test coverage > 90%
- Build time < 10 seconds
- Test execution time < 2 minutes
- Zero manual verification needed for routine changes

---

## Maintenance Plan

### **Regular Updates**
- Test new Obsidian versions for compatibility
- Update Playwright and dependencies
- Add new Mermaid diagram types as they're released
- Refresh visual baselines for Obsidian theme updates

### **Monitoring**
- Performance regression detection
- Error reporting and analytics
- User feedback integration
- Automated dependency updates (Dependabot)

---

## Notes and Decisions

### **Technology Choices**
- **Playwright over Spectron**: Spectron is deprecated, Playwright is actively maintained
- **TypeScript**: Better development experience and type safety
- **Visual Regression**: Automated verification reduces manual testing burden

### **Development Approach**
- **Cycle-based**: Manageable increments with clear verification
- **Test-first**: Automated testing prevents regressions
- **Performance-conscious**: Monitor impact on Obsidian performance

---

*This plan will be updated as we progress through development cycles and learn more about the technical requirements.*