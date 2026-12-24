const PELE_URL = 'http://localhost:3002/pele';

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

async function open(page, { settings = null, dark = false } = {}) {
  await page.goto(PELE_URL);
  await page.waitForLoadState('load');
  if (dark) await page.evaluate(() => document.body.classList.add('theme-dark'));
  await page.evaluate((s) => window.__initPlugin(s), settings);
}

async function inject(page, code) {
  const before = await page.locator('.mermaid svg').count();
  await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), code);
  await page.waitForFunction((n) => document.querySelectorAll('.mermaid svg').length > n, before);
  await page.waitForTimeout(250);
}

/** Mount a diagram as Obsidian does and wait until the plugin's own layout changes settle. */
async function mount(page, code, opts = {}) {
  await page.evaluate(([c, o]) => window.__mountDiagram(c, o), [code, opts]);
  await page.waitForTimeout(500);
}

/** Computed paint of the flowchart node whose id is `dataId`. */
async function paint(page, dataId) {
  return page.evaluate((id) => {
    const node = document.querySelector(`.pele-node[data-id="${id}"]`);
    const shape = node.querySelector('rect, polygon, circle, path');
    const textEl = node.querySelector('text');
    const label = textEl.querySelector('tspan') || textEl;
    return {
      fill: getComputedStyle(shape).fill,
      stroke: getComputedStyle(shape).stroke,
      text: getComputedStyle(label).fill,
      font: getComputedStyle(label).fontFamily,
    };
  }, dataId);
}

module.exports = { PELE_URL, rgb, open, inject, mount, paint };
