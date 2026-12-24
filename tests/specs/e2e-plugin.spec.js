const { test, expect } = require('@playwright/test');
const { PELE_URL, rgb, paint } = require('./pele-helpers');

const FLOW = 'flowchart TD\n A[Start] --> B[End]';
const enhanced = (page) => page.locator('.pretty-mermaid-enhanced');

test.describe('Plugin lifecycle on Pele', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(PELE_URL);
    await page.evaluate(() => window.__initPlugin());
  });

  test('diagram whose .mermaid div appears after the post-processor is themed', async ({ page }) => {
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 50, svgRenderDelay: 100 }), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    expect((await paint(page, 'A')).fill).toBe(rgb('#ECECFF'));
  });

  test('diagram whose svg arrives late is themed', async ({ page }) => {
    await page.evaluate((c) => window.__injectPreExistingDiagram(c, 500), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    expect((await paint(page, 'A')).fill).toBe(rgb('#ECECFF'));
  });

  test('several diagrams injected together are all themed', async ({ page }) => {
    await page.evaluate((c) => { for (let i = 0; i < 3; i++) window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 30 }); }, FLOW);
    await expect(enhanced(page)).toHaveCount(3);
  });

  test('the svg viewBox and its shapes are not modified', async ({ page }) => {
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    const out = await page.evaluate((c) => {
      const live = document.querySelector('.mermaid svg');
      const fresh = new DOMParser().parseFromString(window.pele.render(c).svg, 'image/svg+xml').documentElement;
      const rect = live.querySelector('.pele-node rect');
      return { same: live.getAttribute('viewBox') === fresh.getAttribute('viewBox'), fill: rect.style.fill, stroke: rect.style.stroke };
    }, FLOW);
    expect(out).toEqual({ same: true, fill: '', stroke: '' });
  });

  test('active-leaf-change does not enhance a diagram twice', async ({ page }) => {
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    await page.evaluate(() => window.__triggerLeafChange());
    await page.waitForTimeout(300);
    await expect(page.locator('.pretty-mermaid-download-btn')).toHaveCount(1);
  });

  test('unload removes classes and the theme rule', async ({ page }) => {
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), FLOW);
    await expect(enhanced(page)).toHaveCount(1);
    await expect(page.locator('style#pretty-mermaid-theme-classic')).toHaveCount(1);
    await page.evaluate(() => window.__unloadPlugin());
    await expect(enhanced(page)).toHaveCount(0);
    expect(await page.locator('style[id^="pretty-mermaid-theme-"]').count()).toBe(0);
    expect((await paint(page, 'A')).fill).toBe(rgb('#f6f6f6'));
  });

  const buttons = (page) => page.locator('.pretty-mermaid-download-btn');
  const zoomable = (page) => page.locator('.pretty-mermaid-zoomable');
  const themed = async (page) => {
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), FLOW);
    await expect(buttons(page)).toHaveCount(1);
  };

  test('turning the plugin off removes the export button', async ({ page }) => {
    await themed(page);
    await page.evaluate(() => window.__setSettings({ enabled: false }));
    await expect(buttons(page)).toHaveCount(0);
    await expect(zoomable(page)).toHaveCount(0);
  });

  test('unload removes the export button', async ({ page }) => {
    await themed(page);
    await page.evaluate(() => window.__unloadPlugin());
    await expect(buttons(page)).toHaveCount(0);
    await expect(zoomable(page)).toHaveCount(0);
  });

  test('turning the plugin off and on leaves exactly one export button', async ({ page }) => {
    await themed(page);
    await page.evaluate(() => window.__setSettings({ enabled: false }));
    await page.evaluate(() => window.__setSettings({ enabled: true }));
    await expect(enhanced(page)).toHaveCount(1);
    await expect(buttons(page)).toHaveCount(1);
  });

  test('the container gets no inline style that outlives the plugin', async ({ page }) => {
    await themed(page);
    const position = () => page.evaluate(() => {
      const el = document.querySelector('.mermaid');
      return { computed: getComputedStyle(el).position, inline: el.style.position };
    });
    expect(await position()).toEqual({ computed: 'relative', inline: '' });
    await page.evaluate(() => window.__setSettings({ enabled: false }));
    expect(await position()).toEqual({ computed: 'static', inline: '' });
  });

  const nothingLeft = async (page) => {
    await page.waitForTimeout(500);
    await expect(enhanced(page)).toHaveCount(0);
    await expect(buttons(page)).toHaveCount(0);
    await expect(page.locator('[data-pm-contrast-fixed]')).toHaveCount(0);
    await expect(page.locator('style[id^="pretty-mermaid-theme-"]')).toHaveCount(0);
  };

  test('unload right after a note switch leaves nothing behind', async ({ page }) => {
    await themed(page);
    await page.evaluate(() => { window.__triggerLeafChange(); window.__unloadPlugin(); });
    await nothingLeft(page);
  });

  test('unload right after a mode switch leaves nothing behind', async ({ page }) => {
    await themed(page);
    await page.evaluate(() => document.body.classList.add('theme-dark'));
    await page.evaluate(() => window.__unloadPlugin());
    await nothingLeft(page);
  });

  test('unload while a diagram is still being drawn leaves it alone', async ({ page }) => {
    await page.evaluate((c) => window.__injectPreExistingDiagram(c, 200), FLOW);
    await page.evaluate(() => window.__unloadPlugin());
    await expect(page.locator('.mermaid > svg')).toHaveCount(1);
    await nothingLeft(page);
  });

  test('a diagram drawn after the plugin was turned off is not themed', async ({ page }) => {
    await page.evaluate((c) => window.__injectPreExistingDiagram(c, 300), FLOW);
    await page.evaluate(() => window.__setSettings({ enabled: false }));
    await expect(page.locator('.mermaid > svg')).toHaveCount(1);
    await nothingLeft(page);
    await page.evaluate(() => window.__setSettings({ enabled: true }));
    await expect(enhanced(page)).toHaveCount(1);
    await expect(buttons(page)).toHaveCount(1);
  });

  test('a diagram injected while the plugin is off is not themed', async ({ page }) => {
    await page.evaluate(() => window.__setSettings({ enabled: false }));
    await page.evaluate((c) => window.__injectDiagram(c, { mermaidDivDelay: 10, svgRenderDelay: 10 }), FLOW);
    await expect(page.locator('.mermaid > svg')).toHaveCount(1);
    await nothingLeft(page);
  });
});
