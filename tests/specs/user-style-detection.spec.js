const { test, expect } = require('@playwright/test');
const { spawn, execFileSync } = require('child_process');
const net = require('net');

let server;

/** The e2e harness pins port 3002; reuse a server another spec file already started. */
function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.on('connect', () => { socket.destroy(); resolve(true); });
    socket.on('error', () => resolve(false));
    socket.setTimeout(500, () => { socket.destroy(); resolve(false); });
  });
}

/**
 * Every diagram type the plugin recolors, with NO author style/classDef directives.
 * Mermaid's own defaults must never be mistaken for author styles — mis-tagging one
 * of these would silently disable the palette for that whole diagram type, which is
 * why the detection pass was deleted once before.
 *
 * `coloredBy` is the selector the plugin's palette pass targets for that type.
 * The harness parses SVG with DOMParser (XML-strict), so no <br/> in labels.
 */
const DIAGRAMS = [
  {
    name: 'flowchart',
    coloredBy: '.node rect, .node polygon, .node circle, .node ellipse',
    code: 'flowchart TD\n    A[Start] --> B{Choice}\n    B -->|yes| C[Done]\n    B -->|no| D((Stop))',
  },
  {
    name: 'flowchart with subgraphs',
    coloredBy: '.cluster rect',
    code: 'flowchart TB\n    subgraph One\n      A[A]\n    end\n    subgraph Two\n      B[B]\n    end\n    A --> B',
  },
  {
    name: 'sequence',
    coloredBy: 'rect.actor',
    code: 'sequenceDiagram\n    actor U as User\n    participant S as Server\n    U->>S: request\n    S-->>U: response\n    Note over U,S: a note',
  },
  {
    // coloredBy is null: see the fixme below — this Mermaid version renders no
    // .classGroup and no rect shapes, so the plugin colors class diagrams not at all.
    name: 'class',
    coloredBy: null,
    code: 'classDiagram\n    class Animal {\n      +String name\n      +eat()\n    }\n    class Dog\n    Animal <|-- Dog',
  },
  {
    name: 'state',
    coloredBy: '.statediagram-state rect',
    code: 'stateDiagram-v2\n    [*] --> Idle\n    Idle --> Running\n    Running --> [*]',
  },
  {
    name: 'gantt',
    coloredBy: '.task0, .task1, .task2',
    code: 'gantt\n    title Plan\n    dateFormat YYYY-MM-DD\n    section Work\n    One :a1, 2026-01-01, 30d\n    Two :after a1, 20d',
  },
  { name: 'pie', coloredBy: null, code: 'pie title Share\n    "A" : 40\n    "B" : 60' },
  { name: 'er', coloredBy: null, code: 'erDiagram\n    CUSTOMER ||--o{ ORDER : places' },
  {
    name: 'journey',
    coloredBy: null,
    code: 'journey\n    title Day\n    section Morning\n      Wake: 3: Me\n      Eat: 4: Me',
  },
  { name: 'gitGraph', coloredBy: null, code: 'gitGraph\n    commit\n    branch dev\n    commit\n    checkout main\n    merge dev' },
];

test.describe('user-style detection does not tag Mermaid defaults', () => {
  // One shared server + one shared bundle build on port 3002.
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    if (await isPortOpen(3002)) return;
    execFileSync('node', ['tests/e2e/build-test-bundle.mjs'], { cwd: process.cwd() });
    server = spawn('node', ['tests/e2e/test-server.js'], { cwd: process.cwd() });
    await new Promise((resolve) => setTimeout(resolve, 2000));
  });

  test.afterAll(async () => {
    if (server) server.kill();
  });

  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:3002');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.__initPlugin());
  });

  test.afterEach(async ({ page }) => {
    await page.evaluate(() => {
      window.__unloadPlugin();
      window.__clearDiagrams();
    });
  });

  for (const diagram of DIAGRAMS) {
    test(`${diagram.name}: no element is tagged user-styled`, async ({ page }) => {
      const errors = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

      await page.evaluate((code) => window.__injectDiagram(code), diagram.code);
      await page.waitForSelector('.pretty-mermaid-enhanced svg', { state: 'attached', timeout: 8000 });
      await page.waitForTimeout(400);

      // A diagram that failed to render would pass the tagging assertion vacuously.
      expect(errors.join('\n')).not.toContain('Mermaid render error');
      const rendered = await page.evaluate(
        () => document.querySelector('.pretty-mermaid-enhanced svg').childElementCount
      );
      expect(rendered, 'diagram rendered no content').toBeGreaterThan(0);

      const tagged = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-pm-user-styled]')).map((el) => ({
          tag: el.tagName,
          cls: el.getAttribute('class'),
          style: el.getAttribute('style'),
        }))
      );
      expect(tagged, JSON.stringify(tagged, null, 2)).toEqual([]);
    });
  }

  for (const diagram of DIAGRAMS.filter((d) => d.coloredBy)) {
    test(`${diagram.name}: palette is still applied`, async ({ page }) => {
      await page.evaluate((code) => window.__injectDiagram(code), diagram.code);
      await page.waitForSelector('.pretty-mermaid-enhanced svg', { state: 'attached', timeout: 8000 });
      await page.waitForTimeout(400);

      const painted = await page.evaluate((selector) => {
        const els = Array.from(document.querySelectorAll(`.pretty-mermaid-enhanced :is(${selector})`));
        return { count: els.length, allPainted: els.every((el) => el.style.fill && el.style.stroke) };
      }, diagram.coloredBy);

      expect(painted.count, `no elements matched ${diagram.coloredBy}`).toBeGreaterThan(0);
      expect(painted.allPainted).toBe(true);
    });
  }

  // Pre-existing gap, unrelated to user-style detection: applyMultiColorElements()
  // targets `.classGroup rect`, but this Mermaid version renders class diagrams as
  // `.node` groups drawn with `<path>` — no .classGroup, no rect. colorFlowchartNodes()
  // then finds the nodes but its `rect, circle, ellipse, polygon` query matches nothing,
  // so class diagrams receive no palette color at all. Fixing it means teaching the
  // shape query about `path`, which changes every diagram type and needs its own change.
  test.fixme('class: palette is still applied', async ({ page }) => {
    await page.evaluate(
      (code) => window.__injectDiagram(code),
      'classDiagram\n    class Animal\n    class Dog\n    Animal <|-- Dog'
    );
    await page.waitForSelector('.pretty-mermaid-enhanced svg', { state: 'attached', timeout: 8000 });
    await page.waitForTimeout(400);

    const painted = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('.pretty-mermaid-enhanced .node'));
      return els.length > 0 && els.every((n) => {
        const shape = n.querySelector('rect, circle, ellipse, polygon, path');
        return shape && shape.style.fill && shape.style.stroke;
      });
    });
    expect(painted).toBe(true);
  });
});
