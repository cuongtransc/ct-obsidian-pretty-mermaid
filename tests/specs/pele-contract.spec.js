const { test, expect } = require('@playwright/test');
const { PELE_URL, rgb } = require('./pele-helpers');

const CODE = 'flowchart TB\n A[Plain] --> B[Authored]\n style B fill:#0f766e,stroke:#134e4a,color:#fff';

async function render(page, containerStyle) {
  return page.evaluate(({ code, containerStyle }) => {
    const host = document.createElement('div');
    host.className = 'mermaid';
    if (containerStyle) host.setAttribute('style', containerStyle);
    document.getElementById('reading-view').appendChild(host);
    host.innerHTML = window.pele.render(code).svg;
    const fill = (id) => getComputedStyle(host.querySelector(`.pele-node[data-id="${id}"] rect`)).fill;
    return { cls: host.querySelector('svg').getAttribute('class'), plain: fill('A'), authored: fill('B') };
  }, { code: CODE, containerStyle });
}

test.describe('Obsidian contract: --mermaid-* variables reach Pele', () => {
  test.beforeEach(async ({ page }) => { await page.goto(PELE_URL); });

  test('Pele draws the diagram', async ({ page }) => {
    const out = await render(page, '');
    expect(out.cls).toContain('pele');
    expect(out.plain).toBe(rgb('#f6f6f6'));
  });

  test('a variable set on the container changes a default node and not an authored one', async ({ page }) => {
    const out = await render(page, '--mermaid-surface: #ECECFF');
    expect(out.plain).toBe(rgb('#ECECFF'));
    expect(out.authored).toBe(rgb('#0f766e'));
  });
});
