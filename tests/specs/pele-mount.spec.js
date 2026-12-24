const { test, expect } = require('@playwright/test');
const { rgb, open, mount, paint } = require('./pele-helpers');

// Obsidian draws a block with pele.mount(): it re-renders into the same container and
// owns zooming. Wide enough to be laid out again in a narrow pane; A needs a repair.
const WIDE = 'flowchart LR\n A[Collect requirements] --> B[Design the model] --> C[Build the service] --> D[Review the change] --> E[Run the tests] --> F[Package release] --> G[Deploy to staging] --> H[Deploy to production]\n style A fill:#808080';

const button = (page) => page.locator('.pretty-mermaid-download-btn');
const width = (page, px) => page.evaluate((w) => { document.getElementById('reading-view').style.width = `${w}px`; }, px);

async function expectEnhanced(page) {
  await expect(button(page)).toHaveCount(1);
  await expect(page.locator('.mermaid > svg [data-pm-contrast-fixed]')).toHaveText('Collect requirements');
  expect((await paint(page, 'A')).text).toBe(rgb('#000000'));
  expect((await paint(page, 'B')).fill).toBe(rgb('#ECECFF'));
}

test('a mounted diagram is enhanced', async ({ page }) => {
  await open(page);
  await mount(page, WIDE);
  await expectEnhanced(page);
});

test('a re-render into the same container is enhanced again', async ({ page }) => {
  await open(page);
  await mount(page, WIDE);
  for (const px of [420, 700]) {
    const renders = await page.evaluate(() => {
      window.__oldSvg = document.querySelector('.mermaid > svg');
      return window.__renders;
    });
    await width(page, px);
    await expect.poll(() => page.evaluate(() => window.__renders)).toBeGreaterThan(renders);
    expect(await page.evaluate(() => window.__oldSvg.isConnected)).toBe(false);
    await expectEnhanced(page);
  }
});

test('enhancing a mounted diagram does not make it render forever', async ({ page }) => {
  await open(page);
  await mount(page, WIDE);
  const renders = await page.evaluate(() => window.__renders);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__renders)).toBe(renders);
});
