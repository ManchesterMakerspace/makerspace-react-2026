// Production bundle, mocked API, disposable browser; no external writes.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'tmp/eventbrite-browser');
const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/makerspace-react.css"><script defer src="/assets/makerspace-react.js"></script></head><body></body></html>';
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = path.join(root, 'dist', path.basename(url.pathname));
  if (url.pathname.startsWith('/assets/') && fs.existsSync(file)) {
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'image/svg+xml');
    res.end(fs.readFileSync(file));
  } else { res.setHeader('Content-Type', 'text/html'); res.end(html); }
});
(async () => {
  fs.mkdirSync(output, { recursive: true });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined, headless: true });
  try {
    const page = await browser.newPage();
    await page.clock.setFixedTime(new Date('2026-08-31T23:30:00-04:00'));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let fail = true, historyCalls = 0, role = 'resource_manager', pending = false, savedSource;
    const member = () => ({ id: 'member1', firstname: 'Test', lastname: 'Member', email: 'test@example.com', role, status: 'activeMember', memberContractOnFile: true, expirationTime: 4102444800000, signupSourcePromptPending: pending });
    const record = { source: 'Eventbrite', sources: ['Eventbrite', 'Google'], id: 'record1', organizationId: 'org1', eventbriteId: 'event1', name: 'Introduction to Welding Saturday January 9 2027', startsAt: '2027-01-09T23:00:00Z', endsAt: '2027-01-10T02:00:00Z', timezone: 'America/New_York', status: 'live' };
    const google = { id: 'google1', source: 'Google', sources: ['Google'], name: 'Studio day', creatorId: 'member1',
      creatorName: 'Test Member', editId: 'google1', visibility: 'public', status: 'confirmed', etag: 'v1',
      dateStart: '2027-01-09', dateEnd: '2027-01-10', startsAt: '2027-01-09T05:00:00Z', endsAt: '2027-01-10T05:00:00Z',
      summary: 'Studio orientation', venueLabel: 'Studio' };
    let editFailed = false, holdFailed = false, publishCalls = 0, drafts = [];
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      let body = [], status = 200;
      if (url.pathname === '/api/config') body = {};
      else if (url.pathname === '/api/members/sign_in') body = member();
      else if (url.pathname.endsWith('/permissions')) body = {};
      else if (url.pathname === '/api/signup_events') body = [{ ...record, id: 'local-event' }];
      else if (url.pathname === '/api/signup_source') {
        assert.equal(route.request().method(), 'PUT');
        savedSource = route.request().postDataJSON(); pending = false; body = member();
      }
      else if (url.pathname === '/api/admin/staff_events/drafts') {
        if (route.request().method() === 'GET') body = { enabled: true, shops: [{ id: 'studio', name: 'Studio' }], drafts };
        else {
          const params = route.request().postDataJSON();
          assert.equal(params.localStart, '2027-01-09T14:00');
          assert.ok(params.requestId);
          body = { event: { id: 'hold', portalState: 'draft' }, conflicts: [
            { source: 'Reservation', name: 'Studio booking', startsAt: record.startsAt, endsAt: record.endsAt, location: 'Studio' }
          ] };
        }
      } else if (url.pathname.endsWith('/Google/google1')) {
        body = google;
      } else if (url.pathname.endsWith('/google1/edit')) {
        assert.equal(route.request().postDataJSON().visibility, 'private');
        if (!editFailed) {
          editFailed = true; status = 502; body = { error: 'Google Calendar: writer access required' };
        } else body = { event: { ...google, visibility: 'private' }, conflicts: [] };
      } else if (url.pathname.endsWith('/hold/hold')) {
        body = { event: { id: 'hold', portalState: 'draft' }, conflicts: [] };
        if (route.request().postDataJSON().localStart === '2027-01-09T16:00') {
          if (!holdFailed) {
            holdFailed = true; status = 503; body = { error: 'Scheduling check unavailable' };
          } else {
            body.conflicts = [{ source: 'Reservation', name: 'Evening booking', startsAt: record.startsAt, endsAt: record.endsAt }];
          }
        }
      } else if (url.pathname.endsWith('/hold/publish')) {
        publishCalls++;
        const params = route.request().postDataJSON();
        assert.equal(params.localStart, '2027-01-09T16:00');
        assert.equal(params.name, 'Workshop');
        assert.equal(params.venueLabel, 'Studio');
        body = { event: { id: 'hold', portalState: 'published' }, conflicts: [] };
      }
      else if (url.pathname.startsWith('/api/admin/staff_events') || url.pathname.startsWith('/api/admin/eventbrite/')) {
        historyCalls++;
        if (fail) { status = 503; body = { error: 'Retry' }; fail = false; }
        else if (url.pathname === '/api/admin/staff_events' && ['google', 'eventbrite'].every(s => url.searchParams.get(s) === 'false')) body = [];
        else if (url.pathname === '/api/admin/staff_events' && url.searchParams.get('eventbrite') === 'false') body = [google];
        else body = url.pathname.endsWith('/record1') ? { ...record, ticketClasses: [{ ...record, id: 'ticket1', name: 'General Admission' }] } : [record];
      } else if (url.pathname === '/api/home') body = { member: member(), slack: {}, availableCheckouts: [], availableVolunteerOpportunities: [] };
      await route.fulfill({ status, contentType: 'application/json', headers: { 'total-items': '1' }, body: JSON.stringify(body) });
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${base}/admin/eventbrite`);
    try { await page.getByRole('button', { name: 'Retry', exact: true }).click(); }
    catch (error) { console.error('Page:', page.url(), await page.locator('body').innerText(), errors); throw error; }
    await page.getByRole('heading', { name: record.name, exact: true }).waitFor();
    assert.equal(await page.getByText(/Jan 9, 2027/).count(), 0, 'same-day date is already in the title');
    assert.equal(await page.getByText(record.name, { exact: true }).count(), 1);
    const from = page.getByLabel('From', { exact: true });
    const to = page.getByLabel('To', { exact: true });
    assert.equal(await from.inputValue(), '2026-08-31');
    assert.equal(await to.inputValue(), '2027-02-28');
    async function checkFilters(tab, action, expected) {
      const received = page.waitForRequest(req => new URL(req.url()).pathname === (tab === 'events' ? '/api/admin/staff_events' : '/api/admin/eventbrite/' + tab));
      await action();
      const query = new URL((await received).url()).searchParams;
      assert.deepEqual(['from_date', 'to_date', 'exclude_open_house', 'pageNum'].map(key => query.get(key)), [...expected, '0']);
    }
    await checkFilters('orders', () => page.getByRole('tab', { name: 'Orders' }).click(), ['2026-08-31', '2027-02-28', 'true']);
    await checkFilters('orders', () => page.getByRole('button', { name: 'Show all dates' }).click(), [null, null, 'true']);
    assert.equal(await from.inputValue(), '');
    assert.equal(await to.inputValue(), '');
    await checkFilters('attendees', () => page.getByRole('tab', { name: 'Attendees' }).click(), [null, null, 'true']);
    await checkFilters('attendees', () => page.getByRole('button', { name: 'Show Open House' }).press('Enter'), [null, null, null]);
    await checkFilters('attendees', () => from.fill('2026-12-01'), ['2026-12-01', null, null]);
    await to.fill('2026-11-30');
    await page.getByText('From must be on or before To.').waitFor();
    await checkFilters('attendees', () => to.fill('2026-12-31'), ['2026-12-01', '2026-12-31', null]);
    await checkFilters('events', () => page.getByRole('tab', { name: 'Events' }).click(), ['2026-12-01', '2026-12-31', null]);
    await checkFilters('events', () => page.getByRole('button', { name: 'Hide Open House' }).click(), ['2026-12-01', '2026-12-31', 'true']);
    for (const width of [320, 600, 900, 1280]) {
      await page.setViewportSize({ width, height: 1000 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `filter overflow at ${width}`);
      await page.getByRole('button', { name: 'View details' }).click();
      await page.getByRole('heading', { name: 'General Admission' }).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `overflow at ${width}`);
      await page.screenshot({ path: path.join(output, `details-${width}.png`), fullPage: true, animations: 'disabled' });
      await page.getByRole('button', { name: 'Close', exact: true }).focus();
      await page.keyboard.press('Enter');
    }
    await page.getByLabel('Google', { exact: true }).uncheck();
    await page.getByLabel('Eventbrite', { exact: true }).uncheck();
    await page.getByText('No matching records.').waitFor();
    await page.getByLabel('Google', { exact: true }).check();
    await page.getByText('2027-01-09 · All day').waitFor();
    await page.getByRole('button', { name: 'View details' }).click();
    await page.getByRole('dialog').getByText('Created by Test Member').waitFor();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const details = ['Summary (title)', 'Description', 'Location'].map(label => page.getByLabel(label));
    const visibility = page.getByRole('combobox', { name: 'Visibility' });
    async function checkPendingMutation(path, submit, fields) {
      const response = Promise.withResolvers();
      await page.route(path, async route => {
        await response.promise;
        await route.fallback();
      }, { times: 1 });
      try {
        await Promise.all([page.waitForRequest(path), submit()]);
        for (const field of fields) assert(await field.isDisabled(), 'Field must be locked during ' + path);
      } finally { response.resolve(); }
    }
    await page.getByRole('combobox', { name: 'Visibility' }).click();
    await page.getByRole('option', { name: 'private', exact: true }).click();
    await checkPendingMutation('**/google1/edit', () => page.getByRole('button', { name: 'Save changes' }).click(), [...details, visibility]);
    await page.getByText('Google Calendar: writer access required').waitFor();
    for (const field of [...details, visibility]) assert(await field.isEnabled(), 'Failed save must allow corrections');
    assert.equal(await details[0].inputValue(), google.name);
    assert.equal(await visibility.innerText(), 'private');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Event updated.').waitFor();
    await page.getByRole('tab', { name: 'Create New' }).click();
    await page.getByLabel('Eastern start', { exact: true }).fill('2027-01-09T14:00');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('Scheduling conflicts').waitFor();
    await page.getByLabel('Summary (title)').fill('Workshop');
    await page.getByLabel('Description').fill('Orientation');
    await page.getByLabel('Location').fill('Studio');
    for (const width of [320, 600, 900, 1280]) {
      await page.setViewportSize({ width, height: 950 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'editor overflow at ' + width);
    }
    const publish = page.getByRole('button', { name: 'Publish', exact: true });
    await page.getByText('No scheduling conflicts.').waitFor();
    assert(await publish.isEnabled());
    for (const [label, choice] of [['Duration (hours)', '2'], ['Shop', 'Studio']]) {
      await page.getByRole('combobox', { name: label }).click();
      await page.getByRole('option', { name: choice, exact: true }).click();
      assert(await publish.isDisabled(), 'Publish must wait for ' + label);
      await page.getByText('No scheduling conflicts.').waitFor();
      assert(await publish.isEnabled());
    }
    await page.getByLabel('Eastern start', { exact: true }).fill('2027-01-09T16:00');
    assert(await publish.isDisabled(), 'Publish must wait for the changed slot');
    await publish.evaluate(button => button.click());
    await page.getByText('Scheduling check unavailable').waitFor();
    assert(await publish.isDisabled(), 'Publish must stay disabled after a failed refresh');
    assert.equal(publishCalls, 0);
    await page.getByRole('button', { name: 'Retry hold' }).click();
    await page.getByText(/Evening booking/).waitFor();
    await checkPendingMutation('**/hold/publish', () => publish.press('Enter'), details);
    await page.getByText('Event published.').waitFor();
    assert.equal(publishCalls, 1);
    drafts = [{ ...google, id: 'hold', portalState: 'publishing', name: 'Workshop',
      startsAt: '2027-01-09T21:00:00Z', endsAt: '2027-01-09T22:00:00Z' }];
    await page.getByRole('tab', { name: 'Create New' }).click();
    await page.getByRole('button', { name: 'Retry publication' }).click();
    await page.getByText('Event published.').waitFor();
    assert.equal(publishCalls, 2);
    role = 'member'; const before = historyCalls;
    await page.goto(`${base}/admin/eventbrite`);
    await page.waitForTimeout(1500);
    assert.equal(historyCalls, before, 'ordinary member must not fetch history');
    pending = true;
    await page.goto(`${base}/home`);
    await page.getByRole('heading', { name: 'Welcome to the makerspace', exact: true }).waitFor();
    await page.getByRole('combobox', { name: 'How did you hear about us? (optional)' }).click();
    await page.getByRole('option', { name: /Introduction to Welding/ }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.waitForFunction(() => !document.body.innerText.includes('Welcome to the makerspace'));
    assert.deepEqual(savedSource, { signupSource: 'eventbrite', signupEventbriteEventId: 'local-event' });
    pending = true;
    await page.goto(`${base}/home`);
    await page.getByRole('button', { name: 'Skip this question', exact: true }).click();
    await page.waitForFunction(() => !document.body.innerText.includes('Welcome to the makerspace'));
    assert.equal(savedSource.signupSource, '');
    assert.deepEqual(errors, []);
    console.log('Events sources, all-day dates, edit retry, publication with a warning, Eventbrite attribution, keyboard and four widths passed');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
