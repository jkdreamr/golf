import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';

const report = new URL('../REPORT.html', import.meta.url);
const evidence = new URL('../screenshots/', import.meta.url);
for (const config of [
  { engine: chromium, name: 'chromium-1440-light', width: 1440, height: 1050, colorScheme: 'light' },
  { engine: webkit, name: 'webkit-390-dark', width: 390, height: 844, colorScheme: 'dark' },
]) {
  const browser = await config.engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: config.width, height: config.height },
      colorScheme: config.colorScheme,
      offline: true,
    });
    const errors = [];
    const network = [];
    await page.route(/^https?:/, route => {
      network.push(route.request().url());
      return route.abort();
    });
    page.on('request', request => {
      const url = request.url();
      if (url !== report.href && !/^(about:|data:)/.test(url)) network.push(url);
    });
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(report.href);
    await page.getByRole('link', { name: 'Yardage Book', exact: true }).click();

    const frame = page.frameLocator('#viewer');
    await frame.getByRole('heading', { name: 'Hole 7', exact: true }).waitFor();
    assert.equal(await frame.locator('#holes button').count(), 18);
    assert.equal(await frame.locator('#error').textContent(), '');
    assert.ok(await page.locator('.gallery img').evaluateAll(images => images.every(img => img.complete && img.naturalWidth > 0)));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    const csv = page.getByRole('link', { name: 'Coverage CSV' });
    const payload = (await csv.getAttribute('href')).split(',')[1];
    assert.deepEqual(Buffer.from(payload, 'base64'), await readFile(new URL('../coverage.csv', import.meta.url)));
    await frame.getByRole('button', { name: 'Hole 1', exact: true }).click();
    await frame.getByText('Hole 1 Green Match Unverified.').waitFor();
    await frame.getByRole('button', { name: 'Hole 12', exact: true }).click();
    await frame.getByRole('heading', { name: 'Hole 12', exact: true }).waitFor();
    assert.equal(await frame.getByRole('button', { name: 'Hole 12', exact: true }).getAttribute('aria-current'), 'true');
    assert.equal(await frame.locator('#match-warning').isVisible(), false);
    const world = frame.locator('.world');
    const unzoomed = await world.getAttribute('transform');
    await frame.getByRole('button', { name: 'Zoom in', exact: true }).click();
    const zoomed = await world.getAttribute('transform');
    assert.notEqual(zoomed, unzoomed);
    const map = frame.locator('#map');
    await map.scrollIntoViewIfNeeded();
    const bounds = await map.boundingBox();
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 + 35, bounds.y + bounds.height / 2 + 25, { steps: 6 });
    await page.mouse.up();
    const panned = await world.getAttribute('transform');
    assert.notEqual(panned, zoomed);
    assert.equal(panned.split('scale(')[1], zoomed.split('scale(')[1]);
    await frame.getByRole('button', { name: 'Reset zoom', exact: true }).click();
    assert.equal(await world.getAttribute('transform'), unzoomed);
    const mode = config.colorScheme === 'dark' ? 'light' : 'dark';
    await frame.getByRole('button', { name: 'Use ' + mode + ' appearance' }).click();
    assert.equal(await frame.locator('html').getAttribute('data-theme'), mode);
    await frame.getByRole('button', { name: 'Use ' + config.colorScheme + ' appearance' }).click();
    const screenshot = { path: fileURLToPath(new URL('report-' + config.name + '.png', evidence)), scale: 'css' };
    if (config.width > 390) {
      await frame.getByRole('button', { name: 'Hole 7', exact: true }).click();
      await page.locator('#yardage-book').evaluate(section => section.scrollIntoView());
      await page.screenshot(screenshot);
    } else {
      await page.locator('#viewer').screenshot(screenshot);
    }
    assert.deepEqual(network, []);
    assert.deepEqual(errors, []);
    console.log(config.name + ': offline file, 18 holes, switching, zoom, drag, reset, appearance, images and CSV checked; 0 network requests; 0 errors');
  } finally {
    await browser.close();
  }
}
