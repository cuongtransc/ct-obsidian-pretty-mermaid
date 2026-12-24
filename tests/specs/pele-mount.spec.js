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

test('a zoomed diagram stays inside its frame', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { document.getElementById('reading-view').style.cssText = 'width: 500px; margin: 150px 0 0 300px'; });
  await mount(page, WIDE);
  await page.evaluate(() => window.__mounted.zoom.zoomTo(3));
  await page.waitForTimeout(100);

  const out = await page.evaluate(() => {
    const frame = document.querySelector('.mermaid');
    const svg = frame.querySelector(':scope > svg');
    const f = frame.getBoundingClientRect();
    const s = svg.getBoundingClientRect();
    const shapes = [...svg.querySelectorAll('rect, text')].map((el) => el.getBoundingClientRect());
    let outside = 0;
    for (let x = 0; x < window.innerWidth; x += 5) {
      for (let y = 0; y < window.innerHeight; y += 5) {
        if (x >= f.left && x <= f.right && y >= f.top && y <= f.bottom) continue;
        const hit = document.elementFromPoint(x, y);
        if (hit && svg.contains(hit)) outside++;
      }
    }
    return {
      // The zoom is real: parts of the diagram lie beyond the frame and must be clipped.
      reachesOut: shapes.some((r) => r.left < f.left || r.right > f.right || r.top < f.top || r.bottom > f.bottom),
      outside,
      svgInFrame: s.left >= f.left && s.right <= f.right && s.top >= f.top && s.bottom <= f.bottom,
    };
  });
  expect(out).toEqual({ reachesOut: true, outside: 0, svgInFrame: true });
});

test('exporting a zoomed diagram saves the whole diagram at its natural size', async ({ page }) => {
  await open(page);
  await width(page, 420);
  await mount(page, WIDE);
  const read = () => page.evaluate(() => {
    const svg = document.querySelector('.mermaid > svg');
    const text = window.PluginModule.serializeStyledSvg(svg);
    const out = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    const { width, height } = window.__mounted.result;
    // The size an <img> gives the file, which is what the PNG export draws.
    const img = new Image();
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;
    return img.decode().then(() => ({
      text,
      natural: [width, height],
      attrs: [Number(out.getAttribute('width')), Number(out.getAttribute('height'))],
      image: [img.naturalWidth, img.naturalHeight],
      viewBox: out.getAttribute('viewBox'),
      liveViewBox: svg.getAttribute('viewBox'),
    }));
  });

  const before = await read();
  expect(before.attrs).toEqual(before.natural);
  expect(before.image).toEqual(before.natural);
  expect(before.viewBox).toBe(`0 0 ${before.natural.join(' ')}`);

  await page.evaluate(() => window.__mounted.zoom.zoomTo(2.5));
  const zoomed = await read();
  expect(zoomed.liveViewBox).not.toBe(before.liveViewBox);
  expect(zoomed).toEqual({ ...before, liveViewBox: zoomed.liveViewBox });
});
