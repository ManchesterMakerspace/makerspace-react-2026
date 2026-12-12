// Run after yarn build. Every request is intercepted, including the app shell.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');
const dist = path.join(root, 'dist');
const images = path.join(process.env.RAILS_DIR || path.join(root, '../makerspace-rails-2026'), 'app/assets/images');
const screenshots = path.join(root, 'tmp/tour-browser');
const origin = 'https://portal.example.test';
const member = {
  id: 'visitor', firstname: 'Test', lastname: 'Member', role: 'member', email: 'visitor@example.test',
  memberContractOnFile: true, status: 'activeMember', expirationTime: 4102444800000, subscription: true,
};
const shop = { id: 'wood', name: 'Woodworking', color: '#ffb878', floorName: '1' };
const tool = (id, name, locationId) => ({ id, name, locationId, floorName: '1', shopId: shop.id });
const area = (shopId, floorName, left, top, right, bottom) => ({
  id: shopId + '-room', shopId, floorName, toolIds: [],
  shapePoints: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }],
});
const tour = {
  shops: [shop, { id: 'metal', name: 'Metalworking', color: '#7ae7bf', floorName: '1' },
    { id: 'fiber', name: 'Fiber arts', color: '#dbadff', floorName: '2' }],
  locations: [
    area('wood', '1', 18, 30, 48, 65), area('metal', '1', 58, 26, 86, 55), area('fiber', '2', 15, 20, 43, 60),
    { id: 'pin', shopId: 'wood', floorName: '1', parentId: 'wood-room', icon: 'saw', xPct: 26, yPct: 42, toolIds: ['saw'] },
    { id: 'bench', shopId: 'wood', floorName: '1', parentId: 'wood-room', icon: 'workbench', xPct: 40, yPct: 53,
      toolIds: ['drill', 'plane'] },
  ],
  tools: [tool('saw', 'Band saw', 'pin'), tool('drill', 'Drill', 'bench'), tool('plane', 'Plane', 'bench'),
    tool('sander', 'Sander', null)],
};
function details(id, signedIn, protectedBoard) {
  const item = tour.tools.find(t => t.id === id);
  const board = protectedBoard ? null : '/volunteer/bounties';
  return { ...item, shopName: shop.name, description: 'Cut straight lines and curves.',
    requestorAnnotation: 'Bring safety glasses.', photoUrl: id === 'saw' ? '/api/tool/saw/public/photo/one' : null,
    open: id === 'plane', outOfService: id === 'sander', shopOutOfService: false, reservable: true,
    prerequisiteNames: ['Orientation'], reservationPrerequisiteNames: ['Woodworking safety'],
    checkoutTrainingPlanUrl: 'https://example.test/training', wikiUrl: 'https://example.test/wiki',
    bounties: signedIn ? [{ title: 'Replace blade', url: '/volunteer/tasks/saw-blade' }] :
      [{ title: 'Replace blade', url: board }, { title: 'Clean wheels', url: board }],
    ...(signedIn ? { checkedOut: id === 'drill', gdriveId: 'test-folder',
      requestCheckoutUrl: id === 'saw' ? '/tools/saw/request-checkout' : null } : {}),
  };
}

async function check(browser, width, signedIn) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: width === 320,
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [];
  const protectedBoard = width === 600;
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (['/tour', '/home', '/workshops'].includes(p)) return route.fulfill({ path: path.join(dist, 'index.html') });
    if (/^\/assets\/(?:assets\/)?[\w.-]+$/.test(p)) {
      const asset = path.join(dist, p.slice(8));
      if (fs.existsSync(asset)) return route.fulfill({ path: asset });
    }
    if (/^\/assets\/(?:shopFloorPlans\/floor-[12]|FilledLaserableLogo)\.svg$/.test(p)) {
      const asset = path.join(images, p.slice(8));
      if (fs.existsSync(asset)) return route.fulfill({ path: asset });
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"/>' });
    }
    if (p === '/api/tool/saw/public/photo/one') return route.fulfill({ path: path.join(dist, 'favicon.png') });
    if (p === '/api/members/sign_in') return signedIn ? route.fulfill({ json: member }) :
      route.fulfill({ status: 401, json: { error: 'Sign in required' } });
    if (p === '/api/config') return route.fulfill({ json: { wiki_url: '', app_domain: 'portal.example.test' } });
    if (p.endsWith('/permissions')) return route.fulfill({ json: {} });
    if (p === '/api/home') return route.fulfill({ json: { member, availableCheckouts: [], availableVolunteerOpportunities: [],
      slack: { accepted: true, newMembersChannelUrl: 'https://example.test/slack' } } });
    if (p === '/api/workshops' && signedIn) return route.fulfill({ json: { canAddShop: false, workshops: [] } });
    if (p === '/api/tour') return route.fulfill({ json: tour });
    if (p.startsWith('/api/tour/tools/')) return route.fulfill({ json: details(path.basename(p), signedIn, protectedBoard) });
    if (/^\/api\/(workshops|locations|shops|tools|admin)\b/.test(p)) errors.push('Unexpected catalog request ' + p);
    return route.fulfill({ json: [] });
  });
  const role = signedIn ? 'member' : 'guest';
  const button = name => page.getByRole('button', { name, exact: true });
  const link = name => page.getByRole('link', { name, exact: true });
  const enter = async target => {
    await target.focus();
    await expect(target).toBeFocused();
    await page.keyboard.press('Enter');
  };
  const capture = async view => {
    const overflow = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main,[role=dialog],.MuiDialogContent-root')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => [el.tagName, el.scrollWidth, el.clientWidth]));
    assert.deepEqual(overflow, [], [role, width, view, JSON.stringify(overflow)].join(' '));
    await page.screenshot({ path: path.join(screenshots, [role, width, view].join('-') + '.png'),
      animations: 'disabled', fullPage: view !== 'details' });
  };
  try {
    if (signedIn) {
      await page.goto(origin + '/workshops');
      await expect(link('Virtual makerspace tour')).toHaveAttribute('href', '/tour');
      await page.goto(origin + '/home');
      await expect(link('Get started with Slack')).toBeVisible();
      await expect(page.locator('a[href="https://example.test/slack"] + a[href="/tour"]')).toBeVisible();
      await enter(link('Virtual makerspace tour'));
    } else await page.goto(origin + '/tour');
    const floor = page.locator('.leaflet-image-layer');
    const mapWidth = () => floor.evaluate(el => el.getBoundingClientRect().width);
    await expect(floor).toHaveAttribute('src', '/assets/shopFloorPlans/floor-1.svg');
    await floor.evaluate(img => img.decode());
    assert.equal(new URL(page.url()).pathname, '/tour');
    await expect(page.getByText('Basement')).toHaveCount(0);
    await expect(button('Fiber arts')).toBeVisible();
    const fullWidth = await mapWidth();
    await capture('overview');
    const room = page.locator('.leaflet-overlay-pane path[fill="#ffb878"]');
    if (width === 320) await room.tap();
    else await room.click();
    const saw = page.locator('.leaflet-marker-icon[aria-label="Band saw"]');
    await expect(saw).toBeVisible();
    const shopWidth = await mapWidth();
    assert(shopWidth > fullWidth, 'Selected shop should be zoomed in');
    await page.locator('.leaflet-control-zoom-in').click();
    await expect.poll(mapWidth).toBeGreaterThan(shopWidth);
    await enter(button('Woodworking'));
    await expect.poll(mapWidth).toBeCloseTo(shopWidth, 0);
    await capture('shop');
    await saw.hover();
    await expect(page.getByRole('tooltip', { name: 'Band saw' })).toBeVisible();
    await page.mouse.move(0, 0);
    await saw.focus();
    await expect(page.getByRole('tooltip', { name: 'Band saw' })).toBeVisible();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Band saw' });
    await expect(dialog).toContainText('Bring safety glasses.');
    await expect(dialog).toContainText('Woodworking safety');
    await dialog.getByRole('img', { name: 'Band saw' }).evaluate(img => img.decode());
    await expect(dialog.locator('[target="_blank"][rel="noopener noreferrer"]')).toHaveCount(signedIn ? 3 : 2);
    await expect(dialog).toContainText('Bounty available:');
    if (signedIn) {
      await expect(link('Request checkout')).toHaveAttribute('href', '/tools/saw/request-checkout');
      await expect(link('GDrive ID: test-folder')).toHaveAttribute('href', 'https://drive.google.com/drive/folders/test-folder');
      await expect(link('Replace blade')).toHaveAttribute('href', '/volunteer/tasks/saw-blade');
      await expect(dialog).not.toContainText('Clean wheels');
    } else {
      await expect(dialog).not.toContainText('GDrive');
      await expect(link('Request checkout')).toHaveCount(0);
      await expect(dialog).toContainText('Clean wheels');
      await expect(dialog.locator('a[href="/volunteer/bounties"]')).toHaveCount(protectedBoard ? 0 : 2);
    }
    await capture('details');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(saw).toBeFocused();
    const shared = page.locator('.leaflet-marker-icon[aria-label="Drill, Plane"]');
    if (width === 320) await shared.tap();
    else await shared.click();
    const chooser = page.getByRole('dialog', { name: 'Choose a tool' });
    await enter(chooser.getByRole('button', { name: 'Drill' }));
    await expect(page.getByRole('dialog', { name: 'Drill' })).toContainText('Orientation');
    if (signedIn) await expect(page.getByRole('dialog')).toContainText('You are checked out');
    await button('Close').click();
    await button('Sander (Not on the map yet)').click();
    await expect(page.getByRole('dialog')).toContainText('Out of service');
    await button('Close').click();
    await enter(button('Fiber arts'));
    await expect(floor).toHaveAttribute('src', '/assets/shopFloorPlans/floor-2.svg');
    await expect(page.getByRole('region', { name: 'Fiber arts, 2nd floor' })).toBeVisible();
    await button('Show entire floor').click();
    await expect(page.getByRole('region', { name: 'All shops, 2nd floor' })).toBeVisible();
    await enter(button('1st floor'));
    await expect(floor).toHaveAttribute('src', '/assets/shopFloorPlans/floor-1.svg');
    assert.deepEqual(errors, []);
    console.log('PASS virtual tour', role, width);
  } finally { await page.close(); }
}

(async () => {
  fs.mkdirSync(screenshots, { recursive: true });
  const channel = process.env.BROWSER_CHANNEL || (process.platform === 'win32' && !process.env.PLAYWRIGHT_BROWSERS_PATH ? 'msedge' : undefined);
  const browser = await chromium.launch({ channel });
  try {
    for (const width of [320, 600, 900, 1280]) {
      for (const signedIn of [false, true]) await check(browser, width, signedIn);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
