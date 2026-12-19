// Run against yarn build. Intercept every request, including the application shell.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');

const img = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const toolId = '0123456789abcdef01234568';
const shopId = '0123456789abcdef01234567';
const photos = `/api/tools/${toolId}/photos`;
const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/makerspace-react.css"><script defer src="/assets/makerspace-react.js"></script></head><body></body></html>';

async function check(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 860 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(15000);
  const manager = width > 600;
  const ids = ['one', 'two'];
  await page.route('**/*', async route => {
    const req = route.request();
    const { pathname, origin } = new URL(req.url());
    if (origin !== 'https://portal.example.test') return route.abort();
    if (pathname === '/workshops') return route.fulfill({ contentType: 'text/html', body: html });
    if (/^\/assets\/[\w.-]+$/.test(pathname)) {
      const asset = path.join(__dirname, '../../dist', path.basename(pathname));
      if (fs.existsSync(asset)) return route.fulfill({ path: asset });
    }
    if (pathname === photos && req.method() === 'POST') {
      const data = req.postDataJSON();
      assert.equal(data.imageBase64, img.toString('base64'));
      assert.ok(data.uploadId);
      ids.push('new');
      return route.fulfill({ status: 201, json: { photoId: 'new' } });
    }
    if (pathname.startsWith(photos + '/')) {
      assert.ok(ids.includes(path.basename(pathname)), `${req.method()} ${pathname} in ${ids}`);
      if (req.method() === 'DELETE') {
        assert.equal(path.basename(pathname), 'new');
        ids.pop();
        return route.fulfill({ status: 204 });
      }
      return route.fulfill({ body: img, contentType: 'image/jpeg' });
    }
    let data = [];
    if (pathname === '/api/members/sign_in') data = { id: 'member1', firstname: 'Test', lastname: 'Member',
      role: manager ? 'admin' : 'member', status: 'activeMember', expirationTime: 4102444800000,
      memberContractOnFile: true, subscription: true, email: 'member@example.test' };
    if (pathname === '/api/config') data = { wiki_url: '', app_domain: 'portal.example.test' };
    if (pathname === '/api/signup_status') data = { locked: false };
    if (pathname.endsWith('/permissions')) data = {};
    if (pathname === '/api/workshops') data = { canAddShop: false, workshops: [{
      id: shopId, name: 'Woodworking', resourceManagers: [], upcomingVolunteerEvents: [], volunteerTasks: [],
      reservationPrerequisiteIds: [], reservationPrerequisiteToolIds: [], tools: [{
        id: toolId, shopId, name: 'Lathe', disabled: false, open: true, prerequisiteNames: [], prerequisiteIds: [],
        unmetPrerequisiteNames: [], unmetPrerequisiteIds: [], photoIds: ids, canAddPhoto: manager, canRemovePhoto: manager
      }]
    }] };
    return route.fulfill({ json: data });
  });
  const click = name => page.getByRole('button', { name, exact: true }).click();
  await page.goto('https://portal.example.test/workshops');
  await page.getByRole('tab', { name: 'Tools', exact: true }).click();
  await click('Find tool');
  await expect(page.getByRole('heading', { name: 'Lathe photos' })).toBeVisible();
  assert.equal(new URL(page.url()).searchParams.get('findTool'), toolId);
  await click('Next');
  await click('Enlarge Lathe, photo 2');
  await expect(page.getByRole('dialog')).toBeVisible();
  await click('Close');
  if (manager) {
    await page.locator('input[type=file][aria-label="Choose photo"]').setInputFiles({
      name: 'tool.png', mimeType: 'image/png', buffer: img
    });
    await expect(page.getByAltText('Upload preview')).toBeVisible();
    await click('Upload photo');
    await expect(page.getByText('3 of 3', { exact: true })).toBeVisible();
    await click('Remove photo');
    await click('Remove');
    await expect(page.getByText('1 of 2', { exact: true })).toBeVisible();
  } else {
    await expect(page.getByText('Choose photo')).toHaveCount(0);
    await expect(page.getByText('Remove photo')).toHaveCount(0);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(ids, ['one', 'two']);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
  try {
    for (const width of [375, 1280]) await check(browser, width);
    console.log('Tool gallery browser checks passed.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
