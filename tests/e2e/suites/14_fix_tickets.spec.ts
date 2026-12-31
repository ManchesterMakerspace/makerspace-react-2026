import { test, expect } from '@playwright/test';
import { AuthPage } from '../pages/AuthPage';
import { FixTicketsPage } from '../pages/FixTicketsPage';
import { AdminToolCheckoutsPage } from '../pages/AdminToolCheckoutsPage';
import { adminMember, basicMember, basicMember1 } from '../fixtures/testData';

const RUN_ID = Date.now();
const SHOP = `fixticketshop${RUN_ID}`;
const TOOL = `fixtickettool${RUN_ID}`;

// ── Test 1: Member reports a problem ──────────────────────────────────────────
//
// Also a direct regression test for a real bug found via live testing: the
// catalog endpoint 500ed whenever every ticket in scope had an empty
// assignee_ids array (distinct(:assignee_ids) returning [BSON::Undefined]
// instead of [] against a fresh/lightly-used environment). Loading the
// ticket list right after creating the very first ticket exercises exactly
// that path.

test.describe('Member reports a problem', () => {
  test('Basic Member0 reports an uncatalogued broken item', async ({ page }) => {
    const auth = new AuthPage(page);
    const tickets = new FixTicketsPage(page);
    await auth.signIn(basicMember.email, basicMember.password);
    await tickets.goto();

    const title = `E2E broken widget ${RUN_ID}`;
    await tickets.reportProblem({
      title,
      description: 'Stopped working during E2E testing.',
      category: 'Broken',
      uncataloguedTool: 'Widget',
    });

    await tickets.goto();
    await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible({ timeout: 10_000 });
  });

  test('A rejected image leaves the report intact and records a private failure cause', async ({ page, browser, baseURL }) => {
    await new AuthPage(page).signIn(basicMember.email, basicMember.password);
    await new FixTicketsPage(page).goto();
    const title = `E2E damaged photo ${RUN_ID}`;
    await page.getByRole('button', { name: 'Report a problem' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Title' }).fill(title);
    await dialog.getByRole('textbox', { name: 'Description' }).fill('Broken clamp');
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'private-name.png', mimeType: 'image/png', buffer: Buffer.from('invalid image data'),
    });
    await dialog.getByRole('button', { name: 'Submit report' }).click();
    await expect(page.getByText('Report submitted.')).toBeVisible();
    await expect(page.getByText(/Photo 1 failed to upload\. Choose a readable, still JPEG or PNG/)).toBeVisible();
    await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();

    const adminPage = await browser.newPage({ baseURL });
    try {
      await new AuthPage(adminPage).signIn(adminMember.email, adminMember.password);
      const response = await adminPage.request.get('/api/admin/audit_logs?category=fix_tickets&event_type=ticket_photo_upload_failed');
      expect(response.ok()).toBe(true);
      const [entry] = await response.json();
      expect(entry.slackMessage).toContain('Choose a readable, still JPEG or PNG');
      expect(entry.actorId).toBeNull();
      expect(entry.ipAddress).toBeNull();
      expect(JSON.stringify(entry)).not.toContain('private-name.png');
    } finally {
      await adminPage.close();
    }
  });
});

// ── Test 2: Staff manages the ticket lifecycle ────────────────────────────────

test.describe('Staff manages a ticket', () => {
  test('Admin adds a note and resolves it', async ({ page }) => {
    const auth = new AuthPage(page);
    const tickets = new FixTicketsPage(page);
    await auth.signIn(adminMember.email, adminMember.password);
    await tickets.goto();

    const title = `E2E note-and-resolve ${RUN_ID}`;
    await tickets.reportProblem({ title, description: 'Needs a note then resolution.', category: 'Other' });
    await tickets.goto();
    await tickets.openTicketByTitle(title);

    await tickets.addNote('Looked into this, ordering a replacement part.');
    await expect(page.getByText('Looked into this, ordering a replacement part.')).toBeVisible({ timeout: 10_000 });

    // Exercise the real form without uploading a fixture to the configured Slack workspace.
    const photo = { name: 'repair.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64') };
    const dialog = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Change status' }).click();
    await dialog.getByRole('combobox', { name: 'Status', exact: true }).click();
    await page.getByRole('option', { name: 'Resolved', exact: true }).click();
    await dialog.locator('input[type=file]').setInputFiles(photo);
    await expect(dialog.getByAltText('Photo 1 preview')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await tickets.changeStatus({ status: 'Resolved', note: 'Replacement part installed and tested.' });
    await expect(page.getByText('Resolved', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Add note' }).click();
    await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    await dialog.locator('input[type=file]').setInputFiles(photo);
    await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Remove photo 1' }).click();
    await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await tickets.addNote('Final inspection complete.');
    await expect(page.getByText('Final inspection complete.')).toBeVisible();
    await expect(page.getByText('Resolved', { exact: true }).first()).toBeVisible();
  });
});

// ── Test 3: Reporter anonymity ────────────────────────────────────────────────

test.describe('Reporter anonymity', () => {
  test('Identity is hidden from other members but revealable by admin', async ({ page, browser, baseURL }) => {
    const auth = new AuthPage(page);
    const tickets = new FixTicketsPage(page);

    await auth.signIn(basicMember.email, basicMember.password);
    await tickets.goto();
    const title = `E2E anonymity check ${RUN_ID}`;
    await tickets.reportProblem({
      title,
      description: 'Checking anonymity defaults.',
      category: 'Other',
      publicReadOnly: true,
    });

    // Each actor gets a fresh cookie jar. Switching accounts in the reporter's
    // page can race late session responses from the previous member's requests.
    // browser.newPage creates its own context, disposed when the page closes.
    await test.step('Another member cannot see or reveal the reporter', async () => {
      const otherMemberPage = await browser.newPage({ baseURL });
      try {
        await new AuthPage(otherMemberPage).signIn(basicMember1.email, basicMember1.password);
        const otherMemberTickets = new FixTicketsPage(otherMemberPage);
        await otherMemberTickets.goto();
        await otherMemberTickets.openTicketByTitle(title);
        await expect(otherMemberPage.getByText('Submitter:')).not.toBeVisible();
        await expect(otherMemberPage.getByRole('button', { name: 'Reveal reporter' })).not.toBeVisible();
        await expect(otherMemberPage.getByRole('button', { name: 'Add note' })).not.toBeVisible();
        await expect(otherMemberPage.getByRole('button', { name: 'Change status' })).not.toBeVisible();
      } finally {
        await otherMemberPage.close();
      }
    });

    await test.step('An admin can explicitly reveal the reporter', async () => {
      const adminPage = await browser.newPage({ baseURL });
      try {
        await new AuthPage(adminPage).signIn(adminMember.email, adminMember.password);
        const adminTickets = new FixTicketsPage(adminPage);
        await adminTickets.goto();
        await adminTickets.openTicketByTitle(title);
        const revealed = await adminTickets.revealReporter();
        expect(revealed).toContain('Reporter:');
      } finally {
        await adminPage.close();
      }
    });
  });
});

// ── Test 4: Out-of-service ties into the checkout/reservation system ─────────
//
// Uses a dedicated shop/tool (not shared seed data) so marking it out of
// service here can't leak state into other suites.

test.describe('Marking a ticket tool out of service', () => {
  test('Admin sets up a shop/tool, then marks it out of service from a ticket', async ({ page }) => {
    const auth = new AuthPage(page);
    const checkouts = new AdminToolCheckoutsPage(page);
    const tickets = new FixTicketsPage(page);

    await auth.signIn(adminMember.email, adminMember.password);
    await checkouts.goto();
    await checkouts.goToTab('Shops');
    await checkouts.addShop(SHOP, `shop-${SHOP}`);
    await checkouts.verifyShopInTable(SHOP);
    await checkouts.goToTab('Tools');
    await checkouts.addTool(TOOL, 'tool for fix-ticket E2E', SHOP);
    await checkouts.verifyToolInTable(TOOL);

    await tickets.goto();
    const title = `E2E out-of-service ${RUN_ID}`;
    await tickets.reportProblem({
      title, description: 'This tool needs to be pulled from service.', category: 'Broken',
      shop: SHOP, tool: TOOL,
    });
    await tickets.goto();
    await tickets.openTicketByTitle(title);

    await tickets.markOutOfService();
    await expect(page.getByText('Out of service')).toBeVisible({ timeout: 10_000 });
  });
});

// ── Test 5: Bounty creation and claim ─────────────────────────────────────────

test.describe('Repair bounty lifecycle', () => {
  test('Admin creates a bounty and another member claims it', async ({ page, browser, baseURL }) => {
    const auth = new AuthPage(page);
    const tickets = new FixTicketsPage(page);

    await auth.signIn(basicMember.email, basicMember.password);
    await tickets.goto();
    const title = `E2E bounty ticket ${RUN_ID}`;
    await tickets.reportProblem({ title, description: 'Needs a volunteer to fix it.', category: 'Broken',
      shop: 'Woodshop', tool: 'Planer' });

    // Keep actors in separate cookie jars, as in the anonymity test above.
    // Late responses from the reporter must not restore that session after logout.
    const bountyHref = await test.step('Admin creates a bounty for the reported ticket', async () => {
      const adminPage = await browser.newPage({ baseURL });
      try {
        await new AuthPage(adminPage).signIn(adminMember.email, adminMember.password);
        const adminTickets = new FixTicketsPage(adminPage);
        await adminTickets.goto();
        await adminTickets.openTicketByTitle(title);
        await adminTickets.makeBounty({
          title: `Fix: ${title}`,
          affectedTool: 'Planer',
          description: 'Bring your own tools; replacement part is on the shelf.',
          creditValue: 1,
        });

        const bountyLink = await adminTickets.bountyLink();
        await expect(bountyLink).toBeVisible({ timeout: 10_000 });
        const href = await bountyLink.getAttribute('href');
        expect(href).toBeTruthy();
        return href!;
      } finally {
        await adminPage.close();
      }
    });

    await test.step('Another member claims the bounty', async () => {
      const claimantPage = await browser.newPage({ baseURL });
      try {
        await new AuthPage(claimantPage).signIn(basicMember1.email, basicMember1.password);
        await claimantPage.goto(bountyHref);
        await expect(claimantPage.getByText('Affected tools: Planer')).toBeVisible();
        await claimantPage.getByRole('button', { name: 'Claim bounty' }).click();
        await expect(claimantPage.getByRole('button', { name: 'Submit completion for verification' })).toBeVisible({ timeout: 10_000 });
      } finally {
        await claimantPage.close();
      }
    });
  });
});
