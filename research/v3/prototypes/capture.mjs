import { chromium, webkit } from 'playwright';
import { expect } from '@playwright/test';
import { mkdir, readdir, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const output = fileURLToPath(new URL('../screenshots/', import.meta.url));
const catalog = 'http://localhost:5173/';
const hole = 'http://localhost:5174/';
await mkdir(output, { recursive: true });
const browser = await webkit.launch();
try {
  for (const width of [390, 1440]) {
    for (const colorScheme of ['light', 'dark']) {
      const viewport = { width, height: width === 390 ? 844 : 940 };
      for (const surface of ['catalog', 'hole', 'print']) {
        const name = `${surface}-webkit-${width}-${colorScheme}`;
        const context = await browser.newContext({ viewport, colorScheme, hasTouch: width === 390,
          recordVideo: { dir: output, size: viewport } });
        const page = await context.newPage();
        const video = page.video();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(surface === 'catalog' ? catalog : surface === 'hole' ? hole : hole + '?hole=7&print=1');
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
        if (surface === 'catalog') {
          await expect(page.getByRole('heading', { name: '35 Courses' })).toBeVisible();
          await expect(page.getByRole('heading', { name: 'Stanford University Golf Course' })).toBeVisible();
        } else {
          await expect(page.getByRole('heading', { name: surface === 'hole' ? 'Hole 1' : 'Hole 7', exact: true })).toBeVisible();
          await expect(page.locator('.surface.green').first()).toBeVisible();
        }
        await page.screenshot({ path: `${output}/${name}.png`, fullPage: true });
        if (surface === 'catalog') {
          const search = page.getByRole('searchbox');
          await search.fill('hardng park');
          await expect(page.getByRole('heading', { name: '1 Course' })).toBeVisible();
          await page.getByRole('button', { name: /TPC Harding Park/ }).click();
          await expect(page.getByRole('heading', { name: 'TPC Harding Park' })).toBeVisible();
          await page.getByRole('link', { name: '© OpenStreetMap contributors' }).scrollIntoViewIfNeeded();
          await page.getByRole('button', { name: 'Save Details' }).click();
          await expect(page.getByRole('status')).toHaveText('Details Saved on This Device.');
          await page.route('**/data/**', route => route.abort());
          await page.reload();
          await search.fill('hardng park');
          await page.getByRole('button', { name: /TPC Harding Park/ }).click();
          await expect(page.getByRole('heading', { name: 'TPC Harding Park' })).toBeVisible();
        } else if (surface === 'hole') {
          if (width === 390) {
            await page.getByRole('button', { name: 'Next hole' }).click();
            await expect(page.getByRole('heading', { name: 'Hole 2', exact: true })).toBeVisible();
          }
          const hole7 = page.getByRole('button', { name: 'Hole 7', exact: true });
          await hole7.click();
          await expect(hole7).toHaveAttribute('aria-current', 'true');
          await expect(page.getByRole('heading', { name: 'Hole 7', exact: true })).toBeVisible();
          await page.getByRole('button', { name: 'Zoom in' }).click();
          await expect(page.locator('.world')).toHaveAttribute('transform', /scale\(1\.35\)/);
          await page.getByRole('button', { name: 'Reset zoom' }).click();
          await expect(page.locator('.world')).toHaveAttribute('transform', 'translate(0 0) scale(1)');
          if (width === 390) {
            await page.locator('#map').evaluate(svg => {
              const { left, top } = svg.getBoundingClientRect();
              svg.setPointerCapture = () => {};
              const send = (type, id, x) => svg.dispatchEvent(new PointerEvent(type, {
                pointerId: id, pointerType: 'touch', button: 0, clientX: left + x, clientY: top + 160
              }));
              send('pointerdown', 1, 120); send('pointerdown', 2, 200);
              send('pointermove', 2, 260); send('pointerup', 1, 120); send('pointerup', 2, 260);
            });
            await expect(page.locator('.world')).toHaveAttribute('transform', /scale\(1\.7/);
          }
        } else {
          await expect(page.getByRole('button', { name: 'Print / Save PDF' })).toBeVisible();
          await expect(page.locator('.hole-grid')).toBeHidden();
          await page.emulateMedia({ media: 'print' });
          await expect(page.locator('.sitebar')).toBeHidden();
          await expect(page.locator('.map-frame')).toBeVisible();
        }
        if (errors.length) throw new Error(errors.join('\n'));
        await page.waitForTimeout(300);
        await context.close();
        await rename(await video.path(), `${output}/${name}.webm`);
        console.log(`WebKit ${width} ${colorScheme}: ${surface} verified`);
      }
    }
  }
} finally {
  await browser.close();
}
const printer = await chromium.launch();
try {
  const page = await printer.newPage();
  await page.goto(hole + '?hole=7&print=1');
  await expect(page.getByRole('heading', { name: 'Hole 7', exact: true })).toBeVisible();
  await page.pdf({ path: `${output}/yardage-book-hole-7.pdf`, preferCSSPageSize: true, printBackground: true });
  console.log(`Saved ${(await readdir(output)).length} artifacts including Chromium A4 PDF`);
} finally {
  await printer.close();
}
