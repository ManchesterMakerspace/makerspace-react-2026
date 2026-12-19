// Run against a local Rails test server serving the production React build.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = new URL(process.env.APP_URL || 'http://localhost:3035').origin;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(origin).hostname), 'Use a local Rails test server');

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined) });
  try {
    const context = await browser.newContext({ colorScheme: 'light', viewport: { width: 320, height: 800 } });
    const page = await context.newPage();
    await page.goto(origin + '/login', { waitUntil: 'domcontentloaded' });
    const button = page.getByRole('button', { name: 'Appearance' });
    await button.waitFor();
    await button.click();
    await page.getByRole('menuitemradio', { name: 'Dark' }).click();
    const themeColor = () => page.locator('meta[name="theme-color"]').getAttribute('content');
    const color = await themeColor();
    const hue = await page.locator('meta[name="background-hue"]').count()
      ? Number(await page.locator('meta[name="background-hue"]').getAttribute('content')) : undefined;
    assert.equal(color, hue === undefined ? '#121212' : 'hsl(' + hue + ', 22%, 9%)');
    await page.evaluate(() => Promise.race([
      navigator.serviceWorker.ready.then(() => true),
      new Promise((_, reject) => setTimeout(() => reject(Error('Service worker did not activate')), 20000)),
    ]));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button.waitFor();
    assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller));
    const cached = await page.evaluate(async () => {
      const key = (await caches.keys()).find(name => name.startsWith('makerspace-offline-'));
      const items = await (await caches.open(key)).keys();
      return items.map(req => new URL(req.url).pathname).sort();
    });
    assert.deepEqual(cached, ['/offline.html', '/pwa-icon-192.png', '/pwa-icon-512.png']);
    await context.setOffline(true);
    await page.goto(origin + '/offline-check');
    await page.getByRole('heading', { name: 'You are offline' }).waitFor();
    assert.equal(await themeColor(), color);
    assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), 'dark');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await context.setOffline(false);
    await page.getByRole('link', { name: 'Try again' }).click();
    await button.waitFor();
    assert.equal(await themeColor(), color);
    console.log('Rails PWA offline fallback, cache contents, preference, hue and retry passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
