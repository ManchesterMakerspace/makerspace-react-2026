// Production bundle and local test data only. No Rails reset or Slack connection.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');

const origin = 'https://portal.example.test';
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'tmp/ticket-photos-browser');
const html = fs.readFileSync(path.join(root, 'src/assets/index.html'), 'utf8')
  .replace('</head>', '<link rel="stylesheet" href="/assets/makerspace-react.css"><script defer src="/assets/makerspace-react.js"></script></head>');
const image = fs.readFileSync(path.join(root, 'dist/favicon.png'));
const file = { name: 'private-name.png', mimeType: 'image/png', buffer: image };
const createdAt = '2026-12-23T22:30:00Z';
const member = { id: 'testmember1', firstname: 'Test', lastname: 'Member', role: 'member', status: 'activeMember',
  memberContractOnFile: true, subscription: true, expirationTime: 4102444800000, email: 'test@example.test' };

async function check(browser, width) {
  const named = width === 600 || width === 900;
  const page = await browser.newPage({ viewport: { width, height: 880 }, reducedMotion: 'reduce',
    colorScheme: [320, 900].includes(width) ? 'dark' : 'light', serviceWorkers: 'block' });
  const errors = [], uploads = [], notes = [], reports = [], changes = [];
  const ticket = { id: '42', title: 'Broken belt', description: 'The drive belt snapped.', status: 'open',
    reporter: named ? { id: member.id, name: 'Test Member' } : undefined,
    confirmation: 'unverified', assignees: [], createdAt, updatedAt: createdAt, revision: 1,
    capabilities: { canAddNote: true, canChangeStatus: true, requiresNoteRole: true },
    events: [
      { id: '1', actor: 'Reporter', kind: 'created', createdAt, changes: {},
        photos: [{ id: 'first', status: 'ready' }, { id: 'second', status: 'pending' }],
        fileLinks: [{ url: 'https://workspace.slack.com/files/U1/F1/manual.pdf', label: 'Manual' }] },
      { id: '2', actor: 'Alex', kind: 'slack_photo', createdAt, changes: {}, note: 'Replacement <@U1> fitted',
        photos: [{ id: 'slack', status: 'ready' }] }
    ] };
  let rejectUpload = false, rejectFirstRead = width === 600;
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (req.isNavigationRequest()) return route.fulfill({ contentType: 'text/html', body: html });
    if (p.startsWith('/assets/')) {
      const asset = path.join(root, p.endsWith('/FilledLaserableLogo.svg') ? 'src/assets' : 'dist', path.basename(p));
      return fs.existsSync(asset) ? route.fulfill({ path: asset }) : route.abort();
    }
    let json = [];
    if (p === '/api/members/sign_in') json = member;
    if (p.endsWith('/permissions')) json = {};
    if (p === '/api/config') json = { background_hue: 216, wiki_url: '' };
    if (p === '/api/signup_status') json = { locked: false };
    if (p === '/api/fix_tickets/catalog') json = { shops: [], tools: [], canCreate: true, centralSlackEnabled: true, openCount: 1, openLimit: 10 };
    if (p === '/api/fix_tickets') {
      if (req.method() === 'GET') json = { tickets: [ticket], total: 1 };
      else { reports.push(req.postDataJSON()); json = ticket; }
    }
    if (p === '/api/fix_tickets/photos') {
      const body = req.postDataJSON();
      uploads.push(body);
      if (rejectUpload || uploads.length === 2) return route.fulfill({ status: 422,
        json: { error: 'Skipped', failureReason: 'The image data is incomplete or incorrectly encoded.' } });
      json = { photoId: 'photo-' + uploads.length };
    }
    if (p.startsWith('/api/fix_tickets/42/photos/')) {
      if (p.endsWith('/first') && rejectFirstRead) {
        rejectFirstRead = false;
        return route.fulfill({ status: 503, body: '' });
      }
      return route.fulfill({ contentType: 'image/jpeg', body: image });
    }
    if (p === '/api/fix_tickets/42' || p.endsWith('/42/notes')) {
      if (req.method() !== 'GET') {
        const body = req.postDataJSON();
        if (req.method() === 'PATCH') { changes.push(body); ticket.status = body.status; }
        else {
          notes.push(body);
          if (notes.length === 1) return route.fulfill({ status: 503, json: { error: 'Please try again.' } });
        }
        ticket.events.push({ id: String(ticket.events.length + 1), actor: 'Reporter', kind: body.status ? 'updated' : 'note',
          createdAt, changes: {}, note: body.note, photos: body.photo_ids?.map(id => ({ id, status: 'ready' })) });
      }
      json = ticket;
    }
    return route.fulfill({ json });
  });

  const button = name => page.getByRole('button', { name, exact: true });
  const dialog = page.getByRole('dialog');
  const choose = (...files) => dialog.locator('input[type=file]').setInputFiles(files);
  const confirm = button('Confirm');
  async function layout(label) {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 &&
      [...document.querySelectorAll('[role=dialog],.MuiDialogContent-root')].every(el => el.scrollWidth <= el.clientWidth + 1)),
    label + ' overflow at ' + width);
    await page.screenshot({ path: path.join(output, label + '-' + width + '.png'), animations: 'disabled', fullPage: true });
  }

  await page.goto(origin + '/fix-tickets');
  await button('Report a problem').click();
  await dialog.getByRole('textbox', { name: 'Title' }).fill(ticket.title);
  await choose(file, file, file);
  await expect(button('Choose photos')).toBeDisabled();
  await expect(button('Submit report')).toBeDisabled();
  await button('Remove photo 2').click();
  await expect(button('Choose photos')).toBeEnabled();
  await choose(file);
  await dialog.getByRole('textbox', { name: 'Description' }).fill(ticket.description);
  if (named) await dialog.getByRole('checkbox', { name: 'Show my identity' }).check();
  await dialog.getByAltText('Photo 2 preview').scrollIntoViewIfNeeded();
  await layout('report');
  await button('Submit report').click();
  await page.getByText(/Photo 2 failed to upload\. The image data is incomplete/).waitFor();
  assert.deepEqual(reports[0].photo_ids, ['photo-1', 'photo-3']);
  assert.equal(reports[0].show_identity, named);
  assert.equal(new Set(uploads.map(body => body.uploadId)).size, 3);
  assert(uploads.every(body => body.imageBase64 === image.toString('base64') && !JSON.stringify(body).includes(file.name)));

  await page.getByRole('link', { name: ticket.title }).click();
  await page.getByText('Photo 2 is processing…').waitFor();
  await expect(page.getByText('Submitter: Test Member')).toHaveCount(named ? 1 : 0);
  if (width === 600) await button('Retry').click();
  ticket.events[0].photos[1].status = 'ready';
  await page.getByText('Replacement <@U1> fitted').waitFor();
  await expect(page.getByRole('link', { name: 'Manual' })).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(button('Enlarge Photo 1')).toHaveCount(2);
  const enlarge = button('Enlarge Photo 1').first();
  await enlarge.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Photo 1' })).toBeVisible();
  await layout('zoom');
  await page.keyboard.press('Escape');
  await expect(enlarge).toBeFocused();
  if (width === 320) await button('Enlarge Photo 2').waitFor();
  await layout('history');

  await button('Change status').click();
  await dialog.getByRole('combobox', { name: 'Status', exact: true }).click();
  await page.getByRole('option', { name: 'Resolved', exact: true }).click();
  await choose(file);
  await page.getByRole('radio', { name: 'Assignee' }).check();
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('textbox', { name: /^Note/ }).fill('Tested with a replacement belt.');
  rejectUpload = width === 900;
  await confirm.click();
  await page.getByText('Tested with a replacement belt.').waitFor();
  assert.equal(changes[0].respond_as, 'assignee');
  if (rejectUpload) {
    await page.getByText(/Photo 1 failed to upload\. The image data is incomplete/).waitFor();
    assert.equal(changes[0].photo_ids, undefined);
  } else {
    assert.equal(changes[0].photo_ids.length, 1);
    assert(changes[0].submission_key);
  }
  await button('Add note').click();
  await choose(file);
  await expect(confirm).toBeDisabled();
  await page.getByRole('radio', { name: 'Reporter' }).check();
  const note = dialog.getByRole('textbox', { name: 'Note', exact: true });
  await note.fill('x');
  await expect(confirm).toBeDisabled();
  await note.fill('');
  await layout('late-proof');
  rejectUpload = true;
  await confirm.click();
  await dialog.getByText(/Nothing was saved/).waitFor();
  assert.equal(notes.length, 0);
  await expect(confirm).toBeDisabled();
  rejectUpload = false;
  await choose(file);
  await confirm.click();
  await dialog.getByText('Please try again.').waitFor();
  const uploadCount = uploads.length;
  await confirm.click();
  await expect(dialog).toBeHidden();
  await page.getByText('Resolved', { exact: true }).first().waitFor();
  assert.equal(uploads.length, uploadCount);
  assert.deepEqual(notes[0], notes[1]);
  assert(notes[0].submission_key && notes[0].submission_key !== changes[0].submission_key);
  assert.equal(notes[0].respond_as, 'reporter');
  assert.equal(notes[0].note, undefined);
  assert.equal(notes[0].photo_ids.length, 1);

  rejectUpload = true;
  await button('Add note').click();
  await page.getByRole('radio', { name: 'Reporter' }).check();
  await note.fill('The belt is running smoothly.');
  await choose(file);
  await confirm.click();
  await page.getByText('The belt is running smoothly.').waitFor();
  assert.equal(notes.at(-1).photo_ids, undefined);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
  try {
    for (const width of [320, 600, 900, 1280]) await check(browser, width);
    console.log('Ticket photo checks passed at 320, 600, 900 and 1280 px.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
