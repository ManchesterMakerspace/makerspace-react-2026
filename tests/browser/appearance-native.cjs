// Exercise the built Capacitor entry point. No native plugins or live services required.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = path.resolve(__dirname, '../../dist-native');
const origin = 'https://localhost';
async function smoke(browser, platform) {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, colorScheme: 'light', serviceWorkers: 'block' });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const file = path.resolve(base, '.' + (url.pathname === '/login' ? '/index.html' : url.pathname));
    if (!file.startsWith(base + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
    return route.fulfill({ path: file });
  });
  await page.addInitScript(os => {
    if (os === 'android') window.androidBridge = {};
    else window.webkit = { messageHandlers: { bridge: {} } };
    if (!sessionStorage.started) {
      localStorage.setItem('makerspace.appearance', 'dark');
      localStorage.setItem('makerspace.backgroundHue', '12');
      sessionStorage.started = 'yes';
    }
    window.configReads = 0;
    window.Capacitor = {
      PluginHeaders: [
        { name: 'CapacitorHttp', methods: [{ name: 'request', rtype: 'promise' }] },
        { name: 'MakerspaceCookies', methods: [{ name: 'read', rtype: 'promise' }] },
        { name: 'CapacitorCookies', methods: [{ name: 'getCookies', rtype: 'promise' }] },
        { name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }] },
      ],
      nativeCallback: () => 'callback',
      nativePromise: async (plugin, method, args) => {
        if (plugin !== 'CapacitorHttp') return {};
        const endpoint = new URL(args.url).pathname;
        const headers = { 'Content-Type': 'application/json' };
        if (endpoint === '/api/config') {
          window.configReads++;
          window.initialColor = document.querySelector('meta[name="theme-color"]').content;
          if (!sessionStorage.connected) return { status: 503, data: {}, headers };
          return { status: 200, data: { wiki_url: '', background_hue: 142 }, headers };
        }
        return { status: 401, data: {}, headers };
      },
    };
  }, platform);
  await page.goto(origin + '/login');
  const retry = page.getByRole('button', { name: 'Retry' });
  await retry.waitFor();
  assert.equal(await page.evaluate(() => window.initialColor), 'hsl(12, 22%, 9%)');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), 'dark');
  await page.evaluate(() => { sessionStorage.connected = 'yes'; });
  await retry.click();
  await page.getByRole('button', { name: 'Appearance' }).waitFor();
  const state = await page.evaluate(() => ({
    reads: window.configReads,
    meta: document.querySelector('meta[name="theme-color"]').content,
    hue: localStorage.getItem('makerspace.backgroundHue'),
    logo: getComputedStyle(document.querySelector('header img')).filter,
    manifest: !!document.querySelector('link[rel=manifest]'),
  }));
  assert.equal(state.reads, 1);
  assert.equal(state.meta, 'hsl(142, 22%, 9%)');
  assert.equal(state.hue, '142');
  assert.ok(state.logo.includes('invert'));
  assert.equal(state.manifest, false);
  await page.getByRole('button', { name: 'Appearance' }).click();
  await page.getByRole('menuitemradio', { name: 'System' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.appearance === 'light');
  await page.reload();
  await page.getByRole('button', { name: 'Appearance' }).waitFor();
  assert.equal(await page.evaluate(() => window.initialColor), 'hsl(142, 55%, 97%)');
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Packaged startup passed on simulated', platform);
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined) });
  try {
    for (const platform of ['android', 'ios']) await smoke(browser, platform);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
