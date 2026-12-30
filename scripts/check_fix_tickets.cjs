// Isolated browser UI verification. Backend contracts are covered by Rails specs.
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('node:assert/strict');
const webpack = require('webpack');
const { chromium } = require('@playwright/test');
const root = path.resolve(__dirname, '..');
const output = path.join(root, '.cache/fix-ui');
const config = require('../prod.config.js')({});
config.mode = 'development'; config.entry = path.join(root, 'tests/fixtures/fix-tickets-entry.tsx');
config.plugins.push(new webpack.NormalModuleReplacementPlugin(/[\\/]useReadTransaction(?:\.ts)?$/, path.join(root, 'tests/fixtures/empty-read-transaction.ts')));
config.output = { ...config.output, path: output, clean: true };
config.optimization = { minimize: false }; config.devtool = false;
const compile = () => new Promise((resolve, reject) => webpack(config, (err, stats) => {
  if (err || stats.hasErrors()) reject(err || Error(stats.toString({ all: false, errors: true })));
  else resolve();
}));
async function main() {
  await compile();
  const id = '42';
  const ticket = { id, title: 'Drill press stops unexpectedly', description: 'The switch intermittently stops the motor. Do not use until inspected.', category: 'broken', status: 'open', confirmation: 'unverified', priority: 1,
    shopId: '123456789012345678901235', shopName: 'Woodworking', toolId: '123456789012345678901236', toolName: 'Drill press', outOfService: true,
    publicReadOnly: false, iBrokeIt: false, iCanFixIt: true, assignees: [], announceToSlack: false, announcementNote: '', revision: 1,
    createdAt: '2026-09-10T12:00:00Z', updatedAt: '2026-09-12T12:00:00Z', capabilities: { canRead: true, canAddNote: true, canChangeStatus: true, canManage: true, canManageVisibility: true, canWithdraw: true, canCreateBounty: true, canReveal: true },
    events: [{ id: 'event-1', actor: 'Reporter', kind: 'created', createdAt: '2026-09-10T12:00:00Z', changes: {} }] };
  const noShopTicket = { ...ticket, id: '123456789012345678901239', shopId: null, shopName: null, toolId: null, toolName: null, uncataloguedTool: 'Bench grinder', outOfService: false, title: 'Loose grinder guard' };
  const catalog = { shops: [{ id: ticket.shopId, name: ticket.shopName }], tools: [{ id: ticket.toolId, name: ticket.toolName, shopId: ticket.shopId, outOfService: true }], canCreate: true, openCount: 1, openLimit: 10, centralSlackEnabled: true };
  catalog.shops.push({ id: 'other-shop', name: 'Metalworking' });
  catalog.tools.push({ id: 'other-tool', name: ticket.toolName, shopId: 'other-shop', outOfService: false });
  let creationReason = null;
  let failLimitLoad = true;
  let failTicketPath = '';
  ticket.capabilities.canReviewReward = true;
  ticket.deliveryFailed = true;
  let finishMutation;
  let bountyFail = true;
  let bountyCapabilities = { canClaim: false, canSubmitCompletion: false };
  const requests = [];
  let failFirstReport = true;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      let body = ''; req.on('data', data => body += data); req.on('end', () => {
        requests.push({ url: url.toString(), method: req.method, body: body && JSON.parse(body) });
        res.setHeader('Content-Type', 'application/json');
        if (url.pathname === '/api/admin/shops/resource_manager_options') { res.end(JSON.stringify([{ id: 'rm-one', name: 'First Manager' }, { id: 'rm-two', name: 'Second Manager' }])); return; }
        if (['/api/admin/shops', '/api/admin/tools'].includes(url.pathname)) { res.end('[]'); return; }
        if (req.method === 'POST' && url.pathname === `/api/fix_tickets/${id}/outage`) {
          res.end(JSON.stringify({ affectedCount: 1, affectedReservations: [{ id: 'booking-review', startAt: '2026-09-15T14:00:00Z' }] })); return;
        }
        if (req.method === 'POST' && url.pathname.startsWith('/api/volunteer/tasks/') && /\/(claim|complete)$/.test(url.pathname)) {
          bountyCapabilities = { canClaim: false, canSubmitCompletion: url.pathname.endsWith('/claim') };
          bountyFail = true;
          res.end(JSON.stringify({})); return;
        }
        if (url.pathname === failTicketPath) { failTicketPath = ''; res.writeHead(503).end(JSON.stringify({ error: 'Ticket load failed' })); return; }
        if (url.pathname === '/api/admin/system_configs') {
          if (failLimitLoad) { failLimitLoad = false; res.writeHead(503).end(JSON.stringify({ error: 'Configuration load failed' })); return; }
          res.end(JSON.stringify({ security: { ticket_open_limit: 17 } })); return;
        }
        if (req.method === 'POST' && /\/(reward|retry_delivery)$/.test(url.pathname)) {
          finishMutation = () => res.end(JSON.stringify(ticket));
          return;
        }
        if (url.pathname.startsWith('/api/volunteer/tasks/') && url.pathname.endsWith('/detail')) {
          if (bountyFail) { bountyFail = false; res.writeHead(503).end(JSON.stringify({ error: 'Bounty temporarily unavailable' })); return; }
          res.end(JSON.stringify({ id, title: 'Repair bounty', description: 'Replace switch', creditValue: 1, status: bountyCapabilities.canClaim ? 'available' : 'claimed', ticketId: id, capabilities: bountyCapabilities })); return;
        }
        if (url.pathname === '/api/fix_tickets' && req.method === 'POST' && failFirstReport) {
          failFirstReport = false;
          res.writeHead(503).end(JSON.stringify({ error: 'Repair ticket changes are unavailable. Configure MongoDB as a replica set (a single-node replica set is sufficient for development/test) and update MLAB_URI. MongoDB: Transactions are not supported for the cluster: standalone topology' }));
          return;
        }
        const data = url.pathname.endsWith('/catalog') ? { ...catalog, canCreate: !creationReason, creationUnavailableReason: creationReason } : url.pathname === '/api/fix_tickets' && req.method === 'GET' ? { tickets: [ticket, noShopTicket], total: 26, page: Number(url.searchParams.get('page') || 0), pageSize: 25 } : url.pathname.endsWith(noShopTicket.id) ? noShopTicket : ticket;
        res.end(JSON.stringify(data));
      }); return;
    }
    if (url.pathname.startsWith('/assets/')) {
      const file = path.resolve(output, url.pathname.slice('/assets/'.length));
      if (!file.startsWith(output + path.sep) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript; charset=utf-8' : file.endsWith('.css') ? 'text/css' : 'application/octet-stream');
      fs.createReadStream(file).pipe(res); return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script src="/assets/makerspace-react.js"></script></body></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try { browser = await chromium.launch({ channel: 'msedge', headless: true }); }
  catch (error) { server.close(); throw error; }
  try {
    const page = await browser.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(e.stack || e.message));
    const origin = `http://127.0.0.1:${server.address().port}`;
    // LAN HTTP origins do not expose randomUUID. Localhost is considered secure,
    // so explicitly remove it before application code to cover that environment.
    await page.addInitScript(() => Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true }));
    for (const width of [320, 600, 900, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`${origin}/fix-tickets?priority=1&sort=updated_at&direction=desc&page_size=10`);
      await page.getByRole('link', { name: ticket.title }).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `List overflow at ${width}`);
      await page.screenshot({ path: path.join(output, `list-${width}.png`), fullPage: true, animations: 'disabled' });
      await page.getByRole('button', { name: 'Report a problem' }).click();
      await page.getByRole('dialog').waitFor();
      await page.getByRole('dialog').evaluate(async node => { await Promise.all(node.getAnimations({ subtree: true }).map(a => a.finished)); });
      await page.getByRole('radio', { name: 'Donation offer', exact: true }).check();
      assert(await page.getByRole('checkbox', { name: 'Show my identity', exact: true }).isChecked());
      await page.getByRole('checkbox', { name: 'Show my identity', exact: true }).uncheck();
      assert(!(await page.getByRole('checkbox', { name: 'Show my identity', exact: true }).isChecked()));
      await page.getByRole('radio', { name: 'Broken', exact: true }).check();
      assert(!(await page.getByRole('checkbox', { name: 'Show my identity', exact: true }).isChecked()));
      await page.getByRole('combobox', { name: 'Shop (optional)', exact: true }).click();
      await page.getByRole('option', { name: ticket.shopName, exact: true }).click();
      await page.getByRole('combobox', { name: 'Tool (optional)', exact: true }).click();
      await page.getByRole('option', { name: 'Drill press - Out of service', exact: true }).click();
      assert.match(await page.getByRole('combobox', { name: 'Tool (optional)', exact: true }).innerText(), /Out of service/);
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Broken saw');
      await page.getByRole('textbox', { name: 'Description', exact: true }).fill('The guard is loose.');
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Saw <script>');
      assert(await page.getByRole('button', { name: 'Submit report' }).isDisabled());
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Broken saw');
      await page.screenshot({ path: path.join(output, `form-${width}.png`), fullPage: true, animations: 'disabled' });
      await page.getByRole('button', { name: 'Submit report' }).click();
      if (width === 320) {
        await page.getByRole('alert').filter({ hasText: 'Transactions are not supported for the cluster: standalone topology' }).waitFor();
        await page.getByRole('button', { name: 'Submit report' }).click();
      }
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.waitForURL(`${origin}/fix-tickets`);
      await page.getByText('Report submitted.', { exact: true }).waitFor();
      await page.getByRole('link', { name: ticket.title }).waitFor();
      const catalogReads = requests.filter(r => new URL(r.url).pathname.endsWith('/catalog')).length;
      await page.getByRole('combobox', { name: 'Tool', exact: true }).click();
      await page.getByRole('option', { name: 'Metalworking / Drill press', exact: true }).waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('combobox', { name: 'Shop', exact: true }).click();
      await page.getByRole('option', { name: ticket.shopName, exact: true }).click();
      await page.getByText('Report submitted.', { exact: true }).waitFor({ state: 'hidden' });
      await page.getByRole('combobox', { name: 'Tool', exact: true }).click();
      assert.equal(await page.getByRole('option').count(), 2);
      await page.getByRole('option', { name: 'Drill press - Out of service', exact: true }).click();
      await page.getByRole('combobox', { name: 'Shop', exact: true }).click();
      await page.getByRole('option', { name: 'No shop', exact: true }).click();
      assert.equal(new URL(page.url()).searchParams.has('tool_id'), false);
      await page.getByRole('combobox', { name: 'Tool', exact: true }).click();
      assert.equal(await page.getByRole('option').count(), 1);
      await page.keyboard.press('Escape');
      await page.getByRole('combobox', { name: 'Shop', exact: true }).click();
      await page.getByRole('option', { name: 'All shops', exact: true }).click();
      assert.equal(await page.getByRole('combobox', { name: 'List', exact: true }).innerText(), 'Default View');
      const sorting = page.waitForRequest(r => r.url().includes('/api/fix_tickets?') && r.url().includes('sort=created_at'));
      await page.getByRole('button', { name: 'Created', exact: true }).click();
      assert.equal(new URL((await sorting).url()).searchParams.get('direction'), 'asc');
      await page.getByRole('link', { name: ticket.title }).waitFor();
      const listQuery = new URL(page.url()).search;
      await page.evaluate(() => { window.ticketNavigationMarker = true; });
      const watermarkCss = fs.readFileSync(path.join(root, 'tests/fixtures/development-watermark.css'), 'utf8');
      await page.addStyleTag({ content: watermarkCss });
      await page.evaluate(() => { const mark = document.createElement('div'); mark.className = 'watermark'; mark.textContent = 'DEVELOPMENT'; Object.assign(mark.style, { position: 'fixed', inset: '0', zIndex: '9999' }); document.body.appendChild(mark); });
      await page.getByRole('link', { name: ticket.title, exact: true }).click();
      await page.getByRole('heading', { name: `#${id}: ${ticket.title}`, exact: true }).waitFor();
      assert.equal(await page.evaluate(() => window.ticketNavigationMarker), true, 'Ticket links must not reload the document');
      assert.equal(requests.filter(r => new URL(r.url).pathname.endsWith('/catalog')).length, catalogReads, 'Filtering/navigation must reuse the catalog');
      await page.getByRole('link', { name: 'All tickets', exact: true }).click();
      await page.getByRole('link', { name: ticket.title, exact: true }).waitFor();
      assert.equal(new URL(page.url()).search, listQuery);
      await page.goBack();
      await page.getByRole('heading', { name: `#${id}: ${ticket.title}`, exact: true }).waitFor();
      await page.evaluate(() => document.querySelector('.watermark').remove());
      await page.getByRole('heading', { name: ticket.title }).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Detail overflow at ${width}`);
      await page.getByRole('button', { name: 'Edit ticket', exact: true }).click();
      const editDialog = page.getByRole('dialog');
      await editDialog.getByRole('combobox', { name: 'Tool', exact: true }).click();
      await page.getByRole('option', { name: 'Drill press - Out of service', exact: true }).click();
      const editConfirm = editDialog.getByRole('button', { name: 'Confirm', exact: true });
      const editTitle = editDialog.getByRole('textbox', { name: 'Title', exact: true });
      assert.equal(await editTitle.getAttribute('maxlength'), '150');
      await editTitle.evaluate(input => input.removeAttribute('maxlength'));
      await editTitle.fill('A'.repeat(151));
      assert(await editConfirm.isDisabled());
      await editDialog.getByRole('textbox', { name: 'Title', exact: true }).fill('   ');
      assert(await editConfirm.isDisabled());
      await editDialog.getByRole('textbox', { name: 'Title', exact: true }).fill('Valid title');
      await editDialog.getByRole('textbox', { name: 'Description', exact: true }).fill('');
      assert(await editConfirm.isDisabled());
      await editDialog.getByRole('textbox', { name: 'Description', exact: true }).fill('Valid description');
      assert(await editConfirm.isEnabled());
      await editDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await page.getByRole('button', { name: 'Restore service', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click();
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.getByRole('heading', { name: ticket.title }).waitFor();
      const reviewLink = page.getByRole('list', { name: 'Affected reservations' }).getByRole('link');
      assert.equal(await reviewLink.getAttribute('href'), '/reservations?edit=booking-review');
      await page.getByRole('button', { name: 'Make this a bounty', exact: true }).click();
      const bountyDialog = page.getByRole('dialog');
      const bountyConfirm = bountyDialog.getByRole('button', { name: 'Confirm', exact: true });
      assert(await bountyConfirm.isDisabled(), 'Bounty description starts empty');
      await bountyDialog.getByRole('textbox', { name: 'Public bounty description' }).fill('Replace the switch');
      const points = bountyDialog.getByRole('spinbutton', { name: 'Volunteer points' });
      for (const invalid of ['', '0', '0.25', '2.5', '-1']) {
        await points.fill(invalid); assert(await bountyConfirm.isDisabled(), `Invalid bounty points: ${invalid}`);
      }
      for (const valid of ['0.5', '1', '1.5', '2']) { await points.fill(valid); assert(await bountyConfirm.isEnabled()); }
      await bountyDialog.getByRole('textbox', { name: 'Bounty title' }).fill('   '); assert(await bountyConfirm.isDisabled());
      await bountyDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await page.getByRole('button', { name: 'Change status', exact: true }).click();
      const statusDialog = page.getByRole('dialog');
      const statusConfirm = statusDialog.getByRole('button', { name: 'Confirm', exact: true });
      const statusNote = statusDialog.getByRole('textbox', { name: /Note \(required/ });
      for (const state of ['Resolved', 'Rejected']) {
        await statusDialog.getByRole('combobox', { name: 'Status', exact: true }).click();
        await page.getByRole('option', { name: state, exact: true }).click();
        assert(await statusConfirm.isDisabled());
        await statusNote.fill('   '); assert(await statusConfirm.isDisabled());
        await statusNote.fill('Required explanation'); assert(await statusConfirm.isEnabled());
        await statusNote.fill('');
      }
      await statusDialog.getByRole('combobox', { name: 'Status', exact: true }).click();
      await page.getByRole('option', { name: 'Open', exact: true }).click();
      assert(await statusConfirm.isEnabled(), 'An unchanged open status needs no note');
      await statusDialog.getByRole('combobox', { name: 'Confirmation', exact: true }).click();
      await page.getByRole('option', { name: 'Could not confirm', exact: true }).click();
      assert(await statusConfirm.isDisabled());
      await statusNote.fill('Unable to reproduce'); assert(await statusConfirm.isEnabled());
      await statusDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await page.screenshot({ path: path.join(output, `detail-${width}.png`), fullPage: true, animations: 'disabled' });
      await page.getByRole('button', { name: 'Add note', exact: true }).click();
      const noteInput = page.getByRole('textbox', { name: 'Note', exact: true });
      const noteConfirm = page.getByRole('button', { name: 'Confirm', exact: true });
      assert(await noteInput.getAttribute('required') !== null);
      for (const invalid of ['', '   ', 'a', ' a \n ', '\u00a0a\u00a0', '😀']) {
        await noteInput.fill(invalid); assert(await noteConfirm.isDisabled());
      }
      await noteInput.fill('a b'); assert(await noteConfirm.isEnabled());
      await page.getByRole('textbox', { name: 'Note', exact: true }).fill('Replacement switch ordered.');
      await page.keyboard.press('Tab');
      assert(await page.evaluate(() => document.activeElement !== document.body), 'Keyboard focus remains usable');
      await page.getByRole('button', { name: 'Confirm', exact: true }).click();
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await page.getByRole('list', { name: 'Affected reservations' }).getByRole('link').waitFor();
    }
    ticket.capabilities.requiresNoteRole = true;
    await page.goto(`${origin}/fix-tickets/${id}`);
    await page.getByRole('button', { name: 'Add note', exact: true }).click();
    await page.getByRole('textbox', { name: 'Note', exact: true }).fill('Repair update');
    assert(await page.getByRole('button', { name: 'Confirm', exact: true }).isDisabled());
    await page.getByRole('radio', { name: 'Assignee', exact: true }).check();
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert(requests.some(r => r.body?.respond_as === 'assignee' && r.body?.note === 'Repair update'));
    ticket.capabilities.requiresNoteRole = false;
    ticket.status = 'resolved'; ticket.closedBy = { id: 'closer', name: 'Repair Volunteer' };
    await page.goto(`${origin}/fix-tickets/${id}`);
    await page.getByText('Closed by Repair Volunteer', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Change status', exact: true }).click();
    await page.getByRole('combobox', { name: 'Status', exact: true }).click();
    assert.deepEqual(await page.getByRole('option').allTextContents(), ['Open']);
    await page.keyboard.press('Escape');
    assert(await page.getByRole('button', { name: 'Confirm', exact: true }).isDisabled());
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    ticket.closedBy = null;
    await page.reload();
    await page.getByRole('heading', { name: ticket.title }).waitFor();
    assert.equal(await page.getByText('Closed by Repair Volunteer', { exact: true }).count(), 0);
    ticket.status = 'open';
    await page.goto(`${origin}/fix-tickets`);
    await page.getByRole('link', { name: ticket.title }).waitFor();
    await page.getByText('No shop / Bench grinder', { exact: true }).waitFor();
    await page.getByRole('link', { name: noShopTicket.title }).click();
    await page.getByRole('heading', { name: noShopTicket.title }).waitFor();
    await page.getByText('No shop / Bench grinder', { exact: true }).waitFor();
    await page.goto(`${origin}/fix-tickets`);
    await page.getByRole('link', { name: ticket.title }).waitFor();
    await page.getByRole('button', { name: 'Go to next page' }).click();
    await page.waitForURL(/page=1/);
    assert(requests.some(r => r.method === 'POST' && r.body?.title === 'Broken saw'));
    assert(requests.some(r => r.method === 'POST' && r.body?.note === 'Replacement switch ordered.'));
    const submissions = requests.filter(r => r.method === 'POST' && r.body?.title === 'Broken saw');
    assert.equal(submissions.length, 5);
    assert.equal(submissions[0].body.submission_key, submissions[1].body.submission_key, 'Retry must retain its submission key');
    assert.equal(new Set(submissions.map(r => r.body.submission_key)).size, 4, 'New reports need distinct keys');
    submissions.forEach(r => assert.match(r.body.submission_key, /^[\w-]{8,100}$/));
    for (const reason of ['Membership is inactive.', 'Membership has expired.', 'Open-ticket limit reached.']) {
      creationReason = reason;
      await page.goto(`${origin}/fix-tickets?new=true`);
      const dialog = page.getByRole('dialog');
      await dialog.getByText(reason).waitFor();
      assert.equal(await dialog.getByRole('textbox', { name: 'Title', exact: true }).count(), 0);
      assert.equal(await dialog.getByRole('button', { name: 'Submit report' }).count(), 0);
    }
    creationReason = null;
    await page.goto(`${origin}/fix-tickets?new=true&priority=1&tool_id=${ticket.toolId}`);
    await page.getByRole('dialog').getByRole('combobox', { name: 'Tool (optional)', exact: true }).waitFor();
    assert.match(await page.getByRole('dialog').getByRole('combobox', { name: 'Tool (optional)', exact: true }).innerText(), /Drill press/);
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(new URL(page.url()).searchParams.has('new'), false);
    assert.equal(new URL(page.url()).searchParams.get('priority'), '1');
    await page.reload();
    await page.getByRole('link', { name: ticket.title }).waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0);
    failTicketPath = '/api/fix_tickets/catalog';
    await page.goto(`${origin}/fix-tickets/${id}`);
    await page.getByRole('button', { name: 'Retry ticket options' }).waitFor();
    await page.getByRole('button', { name: 'Add note', exact: true }).waitFor();
    assert(await page.getByRole('button', { name: 'Edit ticket', exact: true }).isDisabled());
    await page.getByRole('button', { name: 'Retry ticket options' }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent === 'Edit ticket' && !b.disabled));
    for (const [path, destination] of [['/api/fix_tickets', '/fix-tickets'], [`/api/fix_tickets/${id}`, `/fix-tickets/${id}`]]) {
      failTicketPath = path;
      await page.goto(`${origin}${destination}`);
      await page.getByRole('button', { name: 'Retry loading tickets' }).waitFor();
      assert.equal(await page.getByRole('progressbar').count(), 0);
      assert.equal(await page.getByRole('table').count(), 0, 'Failed list loads must not appear empty');
      await page.getByRole('button', { name: 'Retry loading tickets' }).click();
      if (destination.endsWith(id)) await page.getByRole('heading', { name: ticket.title }).waitFor();
      else await page.getByRole('link', { name: ticket.title }).waitFor();
    }
    // A slow catalog must not gate detail rendering or independent actions.
    let releaseCatalog;
    const catalogGate = new Promise(resolve => { releaseCatalog = resolve; });
    const slowCatalog = async route => { await catalogGate; await route.continue(); };
    await page.route('**/api/fix_tickets/catalog', slowCatalog);
    await page.goto(`${origin}/fix-tickets/${id}`);
    await page.getByRole('heading', { name: `#${id}: ${ticket.title}`, exact: true }).waitFor();
    assert(await page.getByRole('button', { name: 'Edit ticket', exact: true }).isDisabled());
    assert(await page.getByRole('button', { name: 'Report a problem', exact: true }).isDisabled());
    await page.getByRole('button', { name: 'Add note', exact: true }).click();
    await page.getByRole('dialog').getByText(/Full notes may also be shared/).waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    releaseCatalog();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent === 'Edit ticket' && !b.disabled));
    await page.unroute('**/api/fix_tickets/catalog', slowCatalog);

    // Capture aborts without mocking fetch behavior, then leave a delayed detail.
    await page.addInitScript(() => {
      window.ticketAborts = [];
      const original = window.fetch.bind(window);
      window.fetch = (input, init) => {
        init?.signal?.addEventListener('abort', () => window.ticketAborts.push(String(input)));
        return original(input, init);
      };
    });
    await page.goto(`${origin}/fix-tickets`);
    await page.getByRole('link', { name: ticket.title, exact: true }).waitFor();
    let releaseDetail, detailStarted;
    const detailGate = new Promise(resolve => { releaseDetail = resolve; });
    const started = new Promise(resolve => { detailStarted = resolve; });
    const slowDetail = async route => { detailStarted(); await detailGate; await route.fulfill({ json: ticket }).catch(() => {}); };
    await page.route(`**/api/fix_tickets/${id}`, slowDetail);
    await page.getByRole('link', { name: ticket.title, exact: true }).click();
    await started;
    await page.getByRole('link', { name: 'All tickets', exact: true }).click();
    await page.getByRole('link', { name: noShopTicket.title, exact: true }).click();
    await page.getByRole('heading', { name: `#${noShopTicket.id}: ${noShopTicket.title}`, exact: true }).waitFor();
    assert(await page.evaluate(expected => window.ticketAborts.some(url => url.endsWith(expected)), `/api/fix_tickets/${id}`));
    releaseDetail();
    await page.unroute(`**/api/fix_tickets/${id}`, slowDetail);
    assert.equal(await page.getByRole('heading', { name: `#${id}: ${ticket.title}`, exact: true }).count(), 0);
    ticket.status = 'resolved';
    await page.goto(`${origin}/fix-tickets/${id}`);
    await page.getByRole('button', { name: 'Change status', exact: true }).click();
    await page.getByRole('dialog').getByRole('combobox', { name: 'Status', exact: true }).click();
    await page.getByRole('option', { name: 'Open', exact: true }).click();
    assert(await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).isDisabled());
    await page.getByRole('dialog').getByRole('textbox', { name: /Note \(required/ }).fill('Problem returned');
    assert(await page.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).isEnabled());
    ticket.status = 'open';
    for (const width of [320, 600, 900, 1440]) {
      failLimitLoad = true;
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`${origin}/ticket-limit`);
      await page.getByRole('alert').filter({ hasText: 'Configuration load failed' }).waitFor();
      const saveLimit = page.getByRole('button', { name: 'Save ticket limit', exact: true });
      const limitField = page.getByRole('spinbutton', { name: 'Open ticket limit per reporter' });
      assert(await saveLimit.isDisabled()); assert.equal(await limitField.inputValue(), '');
      assert.equal(await page.getByRole('progressbar').count(), 0);
      await page.getByRole('button', { name: 'Retry loading ticket limit' }).click();
      await page.waitForFunction(() => document.querySelector('input[type="number"]')?.value === '17');
      assert(await saveLimit.isEnabled());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Limit setting overflow at ${width}`);
      await saveLimit.click();
      await page.getByText('Ticket limit saved.', { exact: true }).waitFor();
    }
    const limitSaves = requests.filter(r => r.url.endsWith('/api/admin/system_configs/update_setting'));
    assert.equal(limitSaves.length, 4);
    assert(limitSaves.every(r => r.body.value === '17'), 'Only the retrieved limit may be saved');
    await page.goto(`${origin}/fix-tickets/${id}`);
    const mutationLabels = ['Approve reporter point', 'Reject reporter point', 'Retry notifications'];
    for (const label of mutationLabels) {
      const button = page.getByRole('button', { name: label, exact: true });
      await button.click();
      for (const other of mutationLabels) {
        assert(await page.getByRole('button', { name: other, exact: true }).isDisabled(), `${other} must be disabled while a mutation is pending`);
      }
      const deadline = Date.now() + 10000;
      while (!finishMutation && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
      assert(finishMutation, 'Mutation request must reach the server');
      finishMutation(); finishMutation = null;
      await button.waitFor();
      await page.waitForFunction(() => !Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Approve reporter point')?.disabled);
    }
    await page.goto(`${origin}/volunteer/tasks/${id}`);
    await page.getByRole('button', { name: 'Retry loading bounty' }).waitFor();
    assert.equal(await page.getByRole('progressbar').count(), 0, 'Failed loads must stop spinning');
    await page.getByRole('button', { name: 'Retry loading bounty' }).click();
    await page.getByRole('heading', { name: 'Repair bounty' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Submit completion for verification' }).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Claim bounty' }).count(), 0);
    for (const width of [320, 600, 900, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      bountyCapabilities = { canClaim: true, canSubmitCompletion: false };
      await page.reload();
      await page.getByRole('button', { name: 'Claim bounty' }).waitFor();
      await page.getByRole('button', { name: 'Claim bounty' }).click();
      await page.getByRole('button', { name: 'Retry loading bounty' }).waitFor();
      await page.getByRole('status').filter({ hasText: 'Task claimed.' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Claim bounty' }).count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Submit completion for verification' }).count(), 0);
      await page.getByRole('button', { name: 'Retry loading bounty' }).click();
      await page.getByRole('button', { name: 'Submit completion for verification' }).waitFor();
      await page.getByRole('button', { name: 'Submit completion for verification' }).click();
      await page.getByRole('button', { name: 'Retry loading bounty' }).waitFor();
      await page.getByRole('status').filter({ hasText: 'Completion submitted for verification.' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Submit completion for verification' }).count(), 0);
      await page.getByRole('button', { name: 'Retry loading bounty' }).click();
      await page.getByRole('heading', { name: 'Repair bounty' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Submit completion for verification' }).count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Bounty overflow at ${width}`);
    }
    for (const width of [320, 600, 900, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      catalog.bountyMaxCredit = 5;
      await page.goto(`${origin}/fix-tickets/${id}`);
      await page.getByRole('button', { name: 'Make this a bounty', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Public bounty description' }).fill('Replace switch');
      const points = dialog.getByRole('spinbutton', { name: 'Volunteer points' });
      assert.equal(await points.getAttribute('max'), '5');
      await points.fill('5'); assert(await dialog.getByRole('button', { name: 'Confirm', exact: true }).isEnabled());
      await points.fill('5.5'); assert(await dialog.getByRole('button', { name: 'Confirm', exact: true }).isDisabled());
      await page.goto(`${origin}/edit-bounty`);
      const credits = page.getByRole('spinbutton', { name: 'Credit Value' });
      await credits.waitFor();
      assert.equal(await credits.getAttribute('max'), null);
      for (const value of ['', '0', '-1']) {
        await credits.fill(value);
        assert(await page.getByRole('button', { name: 'Submit', exact: true }).isDisabled());
      }
      await credits.fill('1000.5');
      const saved = page.waitForRequest(request => request.url().endsWith('/api/admin/volunteer_tasks/credit-task') && request.method() === 'PUT');
      await page.getByRole('button', { name: 'Submit', exact: true }).click();
      const savedBody = (await saved).postDataJSON();
      assert.equal(savedBody.credit_value, 1000.5);
      assert(!Object.hasOwn(savedBody, 'shop_id')); assert(!Object.hasOwn(savedBody, 'days'));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Credit edit overflow at ${width}`);
      await page.goto(`${origin}/edit-bounty?recurring=true`);
      const interval = page.getByRole('spinbutton', { name: 'Recurrence Interval (days)' });
      await interval.fill('');
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Updated recurring task');
      const submit = page.getByRole('button', { name: 'Submit', exact: true });
      const before = requests.filter(r => r.method === 'PUT').length;
      for (const value of ['', '0', '-1', '1.5', '9007199254740992']) {
        await interval.fill(value);
        assert(await submit.isDisabled());
        await page.getByText('Enter a positive whole number of days.', { exact: true }).waitFor();
        assert.equal(await interval.getAttribute('aria-invalid'), 'true');
        await interval.press('Enter');
      }
      assert.equal(requests.filter(r => r.method === 'PUT').length, before);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Recurrence error overflow at ${width}`);
      await interval.fill('14');
      assert(await submit.isEnabled());
      const recurrenceSaved = page.waitForRequest(request => request.url().endsWith('/api/admin/volunteer_tasks/credit-task') && request.method() === 'PUT');
      await submit.click();
      const recurrenceBody = (await recurrenceSaved).postDataJSON();
      assert.equal(recurrenceBody.days, 14);
      assert.equal(recurrenceBody.title, 'Updated recurring task');
    }
    for (const width of [320, 600, 900, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`${origin}/shop-managers`);
      const picker = page.getByRole('combobox', { name: 'Resource Managers' });
      await picker.waitFor();
      await page.getByRole('button', { name: 'How to add a new RM' }).focus();
      await page.getByRole('tooltip', { name: "To add a new RM, first change the member's role to RM" }).waitFor();
      await page.waitForFunction(() => !document.querySelector('input[role="combobox"]').disabled);
      await picker.fill('Second');
      await page.getByRole('option', { name: 'Second Manager' }).click();
      await picker.press('Escape');
      await page.getByRole('button', { name: 'Second Manager' }).waitFor();
      await page.getByRole('button', { name: 'First Manager' }).focus();
      await page.keyboard.press('Backspace');
      assert.equal(await page.getByRole('button', { name: 'First Manager' }).count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Manager picker overflow at ${width}`);
    }
    for (const width of [320, 600, 900, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`${origin}/slack-setting`);
      await page.getByText('Channel where new and updated /fix tickets are announced', { exact: true }).waitFor();
      const editChannel = page.getByRole('button', { name: 'Edit Fix Tickets Channel', exact: true });
      await editChannel.click();
      const channelInput = page.getByRole('textbox', { name: 'Fix Tickets Channel', exact: true });
      assert.equal(await channelInput.inputValue(), 'C1234567890');
      await channelInput.fill('repair-announcements');
      await page.getByRole('button', { name: 'Save Fix Tickets Channel', exact: true }).click();
      await page.getByText('repair-announcements', { exact: true }).waitFor();
      await editChannel.click();
      await channelInput.fill('');
      await page.getByRole('button', { name: 'Save Fix Tickets Channel', exact: true }).click();
      await editChannel.click();
      assert.equal(await channelInput.inputValue(), '');
      const channelBox = await channelInput.boundingBox();
      assert(channelBox.x >= 0 && channelBox.x + channelBox.width <= width, `Ticket channel input fits at ${width}`);
      await page.screenshot({ path: path.join(output, `slack-setting-${width}.png`), fullPage: true });
      await page.goto(`${origin}/bounty-setting`);
      await page.getByRole('button', { name: 'Edit Max Credits for Ticket Bounties', exact: true }).click();
      const input = page.getByRole('textbox', { name: 'Max Credits for Ticket Bounties', exact: true });
      const save = page.getByRole('button', { name: 'Save Max Credits for Ticket Bounties', exact: true });
      for (const value of ['0.49', '', 'nope']) { await input.fill(value); assert(await save.isDisabled()); }
      await input.fill('0.5'); await save.click();
      await page.getByText('Network unavailable. Please retry.', { exact: true }).waitFor();
      assert.equal(await input.inputValue(), '0.5'); assert(await save.isEnabled());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Setting error overflow at ${width}`);
      await save.click(); await input.waitFor({ state: 'hidden' });
      await page.getByText('0.5', { exact: true }).waitFor();
    }
    assert.equal(errors.length, 0, errors.join('\n'));
    if (process.argv.includes('--tickets-only')) {
      // Exercise the same page helper used by the reported failing E2E test.
      const Module = require('module');
      const helperPath = path.join(root, 'tests/e2e/pages/FixTicketsPage.ts');
      const helper = new Module(helperPath, module);
      helper.filename = helperPath; helper.paths = Module._nodeModulePaths(path.dirname(helperPath));
      helper._compile(require('typescript').transpileModule(fs.readFileSync(helperPath, 'utf8'), {
        compilerOptions: { module: require('typescript').ModuleKind.CommonJS, target: require('typescript').ScriptTarget.ES2020 }
      }).outputText, helperPath);
      const lifecycle = { ...ticket, status: 'open', events: [] };
      const lifecycleRoute = async route => {
        const req = route.request();
        const body = req.postDataJSON();
        if (req.method() === 'POST' && req.url().endsWith('/notes')) {
          lifecycle.events.push({ id: 'note', actor: 'Member', kind: 'note', note: body.note, createdAt: new Date().toISOString(), changes: {} });
        }
        if (req.method() === 'PATCH') {
          lifecycle.status = body.status;
          lifecycle.events.push({ id: 'resolved', actor: 'Member', kind: 'updated', note: body.note, createdAt: new Date().toISOString(), changes: {} });
        }
        await route.fulfill({ json: lifecycle });
      };
      await page.route(`**/api/fix_tickets/${id}`, lifecycleRoute);
      await page.route(`**/api/fix_tickets/${id}/notes`, lifecycleRoute);
      const tickets = new helper.exports.FixTicketsPage(page);
      await page.goto(`${origin}/fix-tickets`);
      await tickets.openTicketByTitle(ticket.title);
      const beforeNote = requests.filter(r => new URL(r.url).pathname.endsWith('/catalog')).length;
      await tickets.addNote('Looked into this, ordering a replacement part.');
      await page.getByText('Looked into this, ordering a replacement part.', { exact: true }).waitFor();
      assert.equal(requests.filter(r => new URL(r.url).pathname.endsWith('/catalog')).length, beforeNote + 1);
      await tickets.changeStatus({ status: 'Resolved', note: 'Replacement part installed and tested.' });
      await page.getByText('Replacement part installed and tested.', { exact: true }).waitFor();
      assert.equal(lifecycle.status, 'resolved');
      await page.getByText('Saved.', { exact: true }).waitFor();
      await page.getByRole('link', { name: 'All tickets', exact: true }).click();
      await page.getByRole('heading', { name: 'Fix tickets', exact: true }).waitFor();
      await page.getByText('Saved.', { exact: true }).waitFor({ state: 'hidden' });
      await tickets.openTicketByTitle(ticket.title);
      assert.equal(await page.getByText('Saved.', { exact: true }).count(), 0);
      console.log('PASS success feedback clears on query changes and SPA ticket navigation.');
      console.log('PASS exact E2E page helper: open ticket, add note, resolve, refresh catalog after mutation.');
      await page.unroute(`**/api/fix_tickets/${id}`, lifecycleRoute);
      await page.route(`**/api/fix_tickets/${id}`, route => route.fulfill({ status: 503, json: { error: 'Ticket load failed' } }));
      await page.goto(`${origin}/fix-tickets`);
      const failedAt = Date.now();
      await assert.rejects(() => tickets.openTicketByTitle(ticket.title), error => {
        assert(error.message.includes('503') && error.message.includes('Ticket load failed'), error.message);
        assert(!error.message.includes(lifecycle.description));
        return true;
      });
      assert(Date.now() - failedAt < 17000, 'Detail failures must not consume the 180-second test timeout');
      console.log('PASS detail helper failure deadline and sanitized HTTP/error diagnostics.');
      console.log('PASS ticket browser checks at 320/600/900/1440px, SPA navigation/history, watermark clicks, catalog reuse/failure/delay, and aborted stale details.');
      return;
    }
    for (const mode of ['new', 'edit']) {
      await page.goto(`${origin}/tool-name/${mode}`);
      const name = page.getByRole('textbox', { name: 'Tool Name', exact: true });
      await name.fill('Drill');
      const save = page.getByRole('button', { name: mode === 'new' ? 'Add Tool' : 'Save Tool', exact: true });
      await save.click();
      await page.getByText(/A tool with this name already exists/).waitFor();
      assert.equal(await page.getByText('Tool accepted', { exact: true }).count(), 0);
      await name.fill(mode === 'new' ? 'Lathe' : 'Saw');
      await save.click();
      await page.getByText('Tool accepted', { exact: true }).waitFor();
    }
    for (const width of [320, 600, 900, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`${origin}/checkout-picker`);
      await page.getByRole('combobox', { name: 'Shop', exact: true }).selectOption('shop');
      const toolPicker = page.getByRole('combobox', { name: 'Tool', exact: true });
      assert.deepEqual(await toolPicker.locator('option').allTextContents(), ['— select tool —', 'Drill - Out of service', 'Saw']);
      await toolPicker.selectOption('broken');
      assert(await page.getByRole('button', { name: 'Check Out', exact: true }).isEnabled());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Checkout picker overflow at ${width}`);
    }
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log('Fix ticket browser checks passed at 320, 600, 900 and 1440 px; eligibility, bounty permissions/retry, name validation, creation, notes, keyboard focus and pagination verified.');
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
