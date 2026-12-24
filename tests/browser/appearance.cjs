// Built application only. Every request is fulfilled locally or blocked.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const origin = 'https://portal.example.test';
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'tmp/appearance-browser');
const html = fs.readFileSync(path.join(root, 'src/assets/index.html'), 'utf8')
  .replace('</head>', '<link rel="stylesheet" href="/assets/makerspace-react.css"><script defer src="/assets/makerspace-react.js"></script></head>');
const member = {
  id: 'testmember1', firstname: 'Morgan', lastname: 'Member', role: 'admin', isFobIssuer: true,
  customerId: 'example', email: 'test@example.com', status: 'activeMember', memberContractOnFile: true,
  address: { street: '12 Trial St', city: 'Manchester', state: 'NH', postalCode: '03101' },
  subscription: true, expirationTime: 4102444800000,
};
const entries = [
  { id: 'normal', name: 'Monthly membership', description: 'Regular membership', amount: 65, planId: 'normal', quantity: 1 },
  { id: 'promo', name: 'Promotion', description: 'Promotion example', amount: 55, isPromotion: true, quantity: 1 },
];

async function fixture(context, url, { logged = false, enrollment = false, hue = 216 } = {}) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async r => {
    const u = new URL(r.request().url()), p = u.pathname;
    if (u.origin !== origin) return r.abort();
    if (r.request().isNavigationRequest()) return r.fulfill({ contentType: 'text/html', body: html });
    if (p.startsWith('/assets/')) {
      const f = path.join(root, p.endsWith('/FilledLaserableLogo.svg') ? 'src/assets' : 'dist', path.basename(p));
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({
        path: f, ...(p.endsWith('.js') ? { contentType: 'application/javascript; charset=utf-8' } : {}),
      });
      return r.abort();
    }
    if (!p.startsWith('/api/')) return r.abort();
    let status = 200, json = [];
    if (p === '/api/config') json = { background_hue: hue, wiki_url: 'https://wiki.example.test' };
    else if (p === '/api/members/sign_in') {
      if (logged) json = { ...member, totp_enrollment_required: enrollment };
      else if (r.request().postDataJSON()?.member) {
        status = 202;
        json = { totp_required: true };
      } else {
        status = 401;
        json = { error: 'Sign in required' };
      }
    } else if (p.includes('/invoice_options')) json = entries;
    else if (p.endsWith('/permissions')) json = { billing: true, earned_membership: true };
    else if (p === '/api/signup_status') json = { locked: false };
    else if (p === '/api/home') json = {
      member, slack: { accepted: false }, availableCheckouts: [], availableVolunteerOpportunities: [],
    };
    else if (p.endsWith('/members/testmember1')) json = member;
    else if (p === '/api/workshops') json = { canAddShop: false, workshops: [{
      id: 'shop1', name: 'Woodworking', resourceManagers: [], upcomingVolunteerEvents: [], volunteerTasks: [],
      reservationPrerequisiteIds: [], reservationPrerequisiteToolIds: [], tools: [],
    }] };
    else if (p === '/api/admin/system_configs') json = {
      flags: {}, jobs: [], slack: { slack_channel_upcoming_events: 'upcoming-events', channel_cache: {} },
      volunteer: {}, reservation: {}, totp: {}, job_schedule: {},
    };
    else if (p.endsWith('/mailtrap_events')) json = [{
      id: 'event', email: 'test@example.com', subject: 'Test email', status: 'delivered',
      occurred_at: '2026-12-01', message_id: 'a-long-synthetic-id-000001',
    }];
    else if (p === '/api/members/totp/setup') json = {
      secret: 'EXAMPLEONLY'.repeat(4),
      qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360"><rect width="360" height="360"/></svg>',
    };
    return r.fulfill({ status, json });
  });
  await page.goto(origin + url, { waitUntil: 'networkidle' });
  await page.locator('header #appearance-button').waitFor();
  assert.equal(await page.locator('main').count(), 1);
  return { page, errors };
}

const mode = async (page, value) => {
  await page.waitForFunction(expected => document.documentElement.dataset.appearance === expected, value);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), value);
  await page.waitForFunction(expected => getComputedStyle(document.querySelector("header img")).filter.includes("invert") === (expected === "dark"), value);
  const filter = await page.locator('header img').evaluate(img => getComputedStyle(img).filter);
  assert.equal(filter.includes('invert'), value === 'dark');
};
async function choose(page, label) {
  await page.getByRole('button', { name: 'Appearance' }).click();
  const menu = page.getByRole('menu', { name: 'Appearance' });
  assert.deepEqual(await menu.getByRole('menuitemradio').allTextContents(), ['System', 'Light', 'Dark']);
  assert.equal(await menu.locator('[aria-checked="true"]').count(), 1);
  await menu.getByRole('menuitemradio', { name: label }).click();
  await menu.waitFor({ state: 'hidden' });
}
async function widths(page, label) {
  for (const width of [320, 600, 899, 900, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const result = await page.evaluate(() => {
      const logo = document.querySelector('header img');
      return { scrollWidth: document.documentElement.scrollWidth, logo: logo.clientWidth, loaded: !!logo.naturalWidth };
    });
    assert.ok(result.loaded && result.logo >= 88, label + ' logo ' + JSON.stringify(result));
    assert.ok(result.scrollWidth <= width + 1, label + ' at ' + width + ' overflowed to ' + result.scrollWidth);
    if (label === 'gift') {
      assert.ok(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1),
        'Gift renewal overflow at ' + width);
    }
    if (width === 320 || width === 1280) await page.screenshot({ path: path.join(output, label + '-' + width + '.png') });
  }
}

async function checkActiveFobs(context) {
  const { page, errors } = await fixture(context, '/admin/analytics', { logged: true });
  await page.route('**/api/admin/analytics/active_fobs', r => r.fulfill({ json: {
    total: 3, asOf: new Date().toISOString(),
    reasons: [
      { reason: 'braintree_prepaid', count: 1, estimated: 0 },
      { reason: 'cash_check', count: 1, estimated: 1 },
      { reason: 'subscription', count: 1, estimated: 0 },
    ],
    dates: [
      { date: '2028-07-01', activeMember: 1, nonMember: 0 },
      { date: '2028-08-01', activeMember: 1, nonMember: 1 },
    ],
  } }));
  let request, body;
  await page.route(/\/api\/members(\?|$)/, r => {
    request = new URL(r.request().url());
    return r.fulfill({ json: [member], headers: { 'total-items': '1' } });
  });
  await page.route('**/api/admin/members/testmember1', r => {
    body = r.request().postDataJSON();
    if (body.renewalReason === 'gift_certificate') {
      return r.fulfill({ status: 422, json: { message: 'This gift certificate has already been redeemed.' } });
    }
    return r.fulfill({ json: member });
  });
  await page.locator('#analytics-tab-fobs').click();
  await page.getByText('View expiration data').waitFor();
  await page.getByText('Braintree non-recurring pre-paid', { exact: true }).waitFor();
  await page.getByText('Cash/check', { exact: true }).waitFor();
  await widths(page, 'active-fobs');
  const reasonLink = page.getByRole('link', { name: /Cash\/check/ });
  await reasonLink.click();
  await page.getByText('Active fobs · Cash/check').waitFor();
  await page.locator('tbody input[type=checkbox]').first().waitFor();
  assert.equal(request.searchParams.get('fobReason'), 'cash_check');
  assert.equal(request.searchParams.has('fobExpiresOn'), false);
  await page.goBack();
  await page.getByRole('link', { name: /Braintree non-recurring/ }).press('Enter');
  await page.getByText('Active fobs · Braintree non-recurring pre-paid').locator('..').press('Delete');
  await page.getByText('View only current members').waitFor();
  assert.equal(new URL(page.url()).searchParams.has('fobReason'), false);
  await page.goBack();
  await page.goBack();
  const dots = page.locator('.recharts-line-dot');
  await dots.first().hover({ position: { x: 4, y: 3 } });
  await page.getByText('nonMember: 0', { exact: true }).waitFor();
  await dots.last().hover();
  await page.getByText('nonMember: 1', { exact: true }).waitFor();
  await page.getByText('ActiveMember: 1', { exact: true }).waitFor();
  await page.mouse.down();
  await page.mouse.up();
  await page.getByText('Fobs expiring 2028-08-01').waitFor();
  await page.locator('tbody input[type=checkbox]').first().click();
  assert.equal(request.searchParams.get('fobExpiresOn'), '2028-08-01');
  await page.locator('#members-list-renew').click();
  await page.locator('#renewal-term').selectOption('1');
  await page.locator('#renewal-form-submit').click();
  await page.getByText('Select a renewal reason.').waitFor();
  const reasons = page.locator('select[name=renewalReason]');
  const options = await reasons.locator('option').allTextContents();
  assert.equal(options[options.indexOf('Class membership') + 1], 'Gift Certificate');
  await reasons.selectOption('gift_certificate');
  const ref = page.getByRole('textbox', { name: /Gift Certificate Number or last 5 of transaction ID/ });
  await reasons.press('Tab');
  assert.ok(await ref.evaluate(input => input === document.activeElement && input.maxLength === 64));
  await ref.fill('a-12');
  await page.locator('#renewal-form-submit').click();
  await page.getByText(/Enter 1 to 64 letters/).waitFor();
  assert.equal(body, undefined);
  await ref.fill('ab123');
  await page.locator('#renewal-form-submit').click();
  await page.locator('#giftReference-error').filter({ hasText: 'This gift certificate has already been redeemed.' }).waitFor();
  await page.locator('#renewal-form-error').waitFor({ state: 'hidden' });
  assert.equal(body.renewalReasonDescription, 'ab123');
  assert.equal(await ref.inputValue(), 'ab123');
  await widths(page, 'gift');
  await reasons.selectOption('class');
  await reasons.selectOption('gift_certificate');
  assert.equal(await ref.inputValue(), '');
  await page.locator('select[name=renewalReason]').selectOption('other');
  await page.locator('textarea[name=renewalReasonDescription]').fill('  example  ');
  await page.locator('#renewal-form-submit').click();
  await page.locator('[role=dialog]').waitFor({ state: 'hidden' });
  assert.equal(body.renewalReasonDescription, 'example');
  await page.goBack();
  await page.getByText('View expiration data').click();
  await page.locator('a[href*="fobExpiresOn"]').first().focus();
  await page.keyboard.press('Enter');
  await page.getByText('Fobs expiring 2028-07-01').waitFor();
  await page.getByText('Fobs expiring 2028-07-01').locator('..').press('Delete');
  await page.getByText('View only current members').waitFor();
  await page.goto(origin + '/members/testmember1');
  await page.locator('#member-detail-open-edit-modal').click();
  await page.getByLabel('Expiration Date').fill('2030-01-03');
  assert.equal(await reasons.locator('option[value=gift_certificate]').count(), 0);
  await page.locator('select[name=renewalReason]').selectOption('complimentary');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('[role=dialog]').waitFor({ state: 'hidden' });
  assert.equal(body.renewalReason, 'complimentary');
  assert.equal(body.expirationTime, Date.parse('2030-01-03T05:00:00Z'));
  await page.locator('#member-detail-open-edit-modal').click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('[role=dialog]').waitFor({ state: 'hidden' });
  assert.equal(body.expirationTime, undefined);
  assert.equal(body.renewalReason, undefined);

  // Delay the profile response on a cold load. The inline form must start with the retrieved data.
  let releaseProfile;
  const pendingProfile = new Promise(resolve => { releaseProfile = resolve; });
  await page.route('**/api/members/testmember1', async r => {
    await pendingProfile;
    await r.fulfill({ json: { ...member, firstname: 'Loaded' } });
  });
  await page.goto(origin + '/members/testmember1/settings/profile');
  await page.locator('#settings-profile').waitFor();
  const firstName = page.locator('#member-form-firstname');
  assert.equal(await firstName.count(), 0);
  releaseProfile();
  await firstName.waitFor();
  assert.equal(await firstName.inputValue(), 'Loaded');
  assert.equal(await page.locator('#member-form-role').inputValue(), 'admin');
  assert.ok(await page.locator('#member-form-contract').isChecked());
  assert.ok(await page.locator('#member-form-subscription').isChecked());
  await firstName.fill('Unsaved');
  await page.locator('#settings-profile').click();
  assert.equal(await firstName.inputValue(), 'Unsaved');
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined) });
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 900 }, colorScheme: 'dark', reducedMotion: 'reduce', serviceWorkers: 'block' });
    context.setDefaultTimeout(7000);
    const { page, errors } = await fixture(context, '/login');
    await mode(page, 'dark');
    const palette = await page.evaluate(() => ({
      background: getComputedStyle(document.body).backgroundColor,
      paper: getComputedStyle(document.querySelector('main .MuiPaper-root')).backgroundColor,
      meta: document.querySelector('meta[name="theme-color"]').content,
    }));
    assert.notEqual(palette.background, palette.paper);
    assert.match(palette.meta, /216, 22%, 9%/);
    await widths(page, 'login-dark');
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Contact Us' });
    await dialog.waitFor();
    assert.notEqual(await dialog.evaluate(el => getComputedStyle(el).backgroundColor), palette.paper);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.emulateMedia({ colorScheme: 'light' });
    await mode(page, 'light');
    await widths(page, 'login-light');
    const tab = await fixture(context, '/');
    await choose(page, 'Light');
    await mode(tab.page, 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await mode(page, 'light');
    await page.reload({ waitUntil: 'networkidle' });
    await mode(page, 'light');
    await page.locator('input[type=email]').fill('test@example.test');
    await page.locator('input[type=password]').fill('test-only-password');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.locator('#totp-code-input').fill('123');
    await choose(page, 'Dark');
    await mode(page, 'dark');
    await mode(tab.page, 'dark');
    assert.equal(await page.locator('#totp-code-input').inputValue(), '123');
    await widths(page, 'challenge');
    await widths(tab.page, 'landing');
    await choose(page, 'System');
    await page.emulateMedia({ colorScheme: 'light' });
    await mode(page, 'light');
    assert.equal(await page.evaluate(() => localStorage.getItem('makerspace.appearance')), 'system');
    assert.deepEqual([...errors, ...tab.errors], []);
    await page.close();
    await tab.page.close();
    for (const [label, url, options] of [
      ['signup', '/signup', {}],
      ['reset', '/resetPassword/synthetic-token', {}],
      ['enrollment', '/home', { logged: true, enrollment: true }],
      ['home', '/home', { logged: true }],
      ['profile', '/members/testmember1/email-log', { logged: true }],
      ['settings', '/admin/system-settings', { logged: true }],
      ['workshops', '/workshops', { logged: true }],
    ]) {
      const result = await fixture(context, url, options);
      await mode(result.page, 'dark');
      assert.equal(new URL(result.page.url()).pathname, options.enrollment ? '/members/testmember1/settings/security' : url);
      if (label === 'profile') await result.page.getByText('Test email', { exact: true }).waitFor();
      if (label === 'reset') await result.page.locator('#password-reset').waitFor();
      if (options.enrollment) {
        await result.page.locator('#totp-setup-start').click();
        const image = result.page.getByRole('img', { name: 'Authenticator setup QR code' });
        await image.waitFor();
        const code = await image.evaluate(async el => {
          await el.decode();
          return { src: decodeURIComponent(el.src), aspect: el.clientWidth / el.clientHeight,
            background: getComputedStyle(el).backgroundColor };
        });
        assert.match(code.src, /viewBox="0 0 360 360"/);
        assert.equal(code.aspect, 1);
        assert.equal(code.background, 'rgb(255, 255, 255)');
      }
      if (options.logged && !options.enrollment) await result.page.locator('#menu-button').waitFor();
      console.log('Checking', label);
      assert.deepEqual(result.errors, []);
      await widths(result.page, label);
      await result.page.emulateMedia({ colorScheme: 'light' });
      await mode(result.page, 'light');
      await widths(result.page, label + '-light');
      await result.page.close();
    }
    await checkActiveFobs(context);
    console.log('Appearance checks passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
