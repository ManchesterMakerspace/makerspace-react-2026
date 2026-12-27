import { execSync } from 'child_process';
import { expect, Page, test } from '@playwright/test';
import { adminMember, basicMember, basicMember1, buildTestMember } from './testData';
import { completeAccountAndAgreements } from './fobRegistration';
import { AuthPage } from '../pages/AuthPage';
import { MemberPage } from '../pages/MemberPage';

// Both controls default off. Use a separate admin session so the purchaser
// and new registrant still exercise the ordinary member permissions.
export function configureGiftAccess() {
  if (process.env.GIFT_CERTIFICATES_ENABLED !== 'true') return;
  let admin: Page;
  const changed: string[] = [];
  const toggle = (action: string) => admin.getByLabel(`Gift Certificate ${action} Enabled`, { exact: true });
  test.beforeAll(async ({ browser, baseURL }) => {
    admin = await browser.newPage({ baseURL });
    await new AuthPage(admin).signIn(adminMember.email, adminMember.password);
    await admin.goto('/admin/system-settings');
    await admin.getByRole('tab', { name: 'Security' }).click();
    const actions = ['Redemption'];
    if (process.env.GIFT_CERTIFICATE_SANDBOX_PURCHASE === 'true' && process.env.BT_ENV === 'sandbox') actions.push('Purchase');
    for (const action of actions) {
      const control = toggle(action);
      await expect(control).toBeEnabled();
      if (await control.isChecked()) continue;
      await control.click();
      await expect(control).toBeChecked();
      changed.push(action);
    }
  });
  test.afterAll(async () => {
    try {
      for (const action of changed) {
        const control = toggle(action);
        if (await control.isChecked()) await control.click();
        await expect(control).not.toBeChecked();
      }
    } finally {
      await admin?.close();
    }
  });
}

function fixture(months: 1 | 3) {
  const command = `bundle exec rake "db:gift_certificate_fixture[${basicMember.email},${months}]"`;
  const container = process.env.RAILS_CONTAINER;
  if (container && !/^[a-zA-Z0-9_.-]+$/.test(container)) throw new Error('Invalid test container');
  const output = execSync(container ? `docker exec ${container} ${command}` : command, {
    cwd: process.env.RAILS_DIR, env: { ...process.env, RAILS_ENV: 'test' }, encoding: 'utf8', stdio: 'pipe',
  });
  const result = JSON.parse(output.trim().split(/\r?\n/).pop()) as { id: number; code: string; months: number };
  expect(result.months).toBe(months);
  return result;
}

async function submit(page: Page, name: string) {
  await page.getByRole('button', { name: 'Redeem certificate' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Confirm redemption' });
  await expect(dialog).toContainText(name);
  await expect(dialog).toContainText('Recurring payments continue on schedule');
  await dialog.getByRole('button', { name: 'Redeem', exact: true }).click();
}

export async function signupGift({ page }: { page: Page }) {
  const gift = fixture(3);
  const member = buildTestMember('gift' + Date.now());
  let payments = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && /\/billing\/(transactions|payment_methods|subscriptions)$/.test(request.url())) payments++;
  });
  await test.step('Scan a settled gift and sign the agreements', async () => {
    // Keep the bearer value out of Playwright navigation and assertion descriptions.
    await page.addInitScript(code => {
      if (location.pathname === '/signup') history.replaceState(null, '', '/signup#gift=' + code);
    }, gift.code);
    await page.goto('/signup');
    await expect(page.getByText(/Gift Certificate selected/)).toBeVisible();
    expect(new URL(page.url()).hash).toBe('');
    await completeAccountAndAgreements(page, member);
  });
  await test.step('Confirm held membership without a card or subscription', async () => {
    await expect(page.getByRole('radio', { name: 'Gift Certificate' })).toBeChecked();
    expect((await page.getByLabel('14-digit code').inputValue()) === gift.code).toBe(true);
    await submit(page, member.email);
    await expect(page).toHaveURL(/\/home\?newMember=true$/);
    await expect(page.getByText(/Held until first fob/)).toBeVisible();
    expect(payments).toBe(0);
  });
}

export async function selfGift({ page }: { page: Page }) {
  const gift = fixture(1);
  await new AuthPage(page).signIn(basicMember.email, basicMember.password);
  const member = new MemberPage(page);
  await member.gotoOwnProfile();
  await member.dismissNotificationModal();
  await test.step('Open the available redemption action from Home', async () => {
    await page.goto('/home');
    const redeem = page.getByRole('link', { name: 'Redeem a gift certificate' });
    await expect(redeem).toHaveAttribute('href', '/gift-certificates#redeem');
    await redeem.click();
    await expect(page.getByRole('heading', { name: 'Redeem a gift', exact: true })).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Member access', exact: true })).toHaveCount(0);
  });
  const summary = page.getByRole('status').filter({ hasText: /^\d+ total:/ });
  const newest = page.getByRole('heading', { name: /^#\d+ ·/ }).first();
  await test.step('Check purchase counts and download the newest purchase', async () => {
    await expect(summary).toContainText(/\b[1-9]\d* available\b/);
    await expect(newest).toContainText(`#${gift.id} ·`);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PDF' }).first().click();
    expect((await download).suggestedFilename()).toBe(`gift-${gift.id}.pdf`);
  });
  await test.step('Block invalid codes locally, redeem once and verify the updated purchase status', async () => {
    let claims = 0;
    page.on('request', request => { if (request.url().endsWith('/gift_certificates/redeem')) claims++; });
    const code = page.getByLabel('14-digit code');
    await code.fill('00000000000019');
    await page.getByRole('button', { name: 'Redeem certificate' }).click();
    await expect(page.getByText(/Check all 14 digits/)).toBeVisible();
    expect(claims).toBe(0);
    await code.fill(gift.code);
    await submit(page, basicMember.email);
    await expect(page.getByText(`Certificate #${gift.id} redeemed`, { exact: false })).toBeVisible();
    expect(claims).toBe(1);
    await expect(summary).toContainText(/\b[1-9]\d* redeemed\b/);
    await expect(newest).toContainText(`#${gift.id} ·`);
  });
  await test.step('Verify the zero-dollar portal gift credit in Payment History', async () => {
    await page.getByRole('link', { name: 'Return to profile' }).click();
    await member.dismissNotificationModal();
    await member.clickTab('Payment History');
    const row = page.getByRole('row').filter({ hasText: /Gift Certificate . 1 month/ }).first();
    await expect(row).toContainText('$0.00');
    await row.getByRole('button', { name: 'View Transaction' }).click();
    await expect(page.locator('#view-transaction-id')).toHaveText('GIFT-GC-' + gift.id);
  });
}

export async function assistedGift({ page }: { page: Page }) {
  const gift = fixture(3);
  await new AuthPage(page).signIn(adminMember.email, adminMember.password);
  const member = new MemberPage(page);
  await test.step('Check the member switches and plan IDs, then recheck eligibility and prices as an admin', async () => {
    const options = () => page.waitForResponse(r => new URL(r.url()).pathname === '/api/billing/gift_certificates/options');
    const initial = options();
    await page.goto('/gift-certificates');
    const settings = page.getByRole('region', { name: 'Member access' });
    await expect(settings).toContainText('Gift Certificate Redemption Enabled · On');
    await expect(settings).toContainText('Gift Certificate Purchase Enabled');
    for (const months of [1, 3]) await expect(settings).toContainText('GIFT_CERTIFICATE_PLAN_' + months);
    expect((await initial).ok()).toBe(true);
    const rechecked = options();
    await settings.getByRole('button', { name: 'Recheck configuration' }).click();
    expect((await rechecked).ok()).toBe(true);
  });
  await test.step('Find the paid unredeemed gift in staff billing', async () => {
    await page.goto('/billing/gift-certificates');
    await expect(page.getByLabel('Status', { exact: true })).toHaveValue('outstanding');
    await page.getByLabel('Certificate number').fill(String(gift.id));
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page.getByText('1 total · 1 available')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download PDF' })).toHaveCount(0);
  });
  await test.step('Confirm redemption for the selected member', async () => {
    await member.goToMembersList();
    await member.searchMembers(basicMember1.email);
    await member.clickMemberLink('Basic Member1');
    await member.waitForProfile();
    await page.locator('#members-list-renew').click();
    await page.getByRole('button', { name: 'Redeem portal gift' }).click();
    await page.getByLabel('14-digit code').fill(gift.code);
    await submit(page, basicMember1.email);
    await expect(page.getByText(`Certificate #${gift.id} redeemed`, { exact: false })).toBeVisible();
  });
  await test.step('Verify staff audit by public number', async () => {
    await page.goto('/admin/audit-log');
    const row = page.getByRole('row').filter({ hasText: 'Gift certificate · ' + gift.id }).first();
    await expect(row).toBeVisible();
    expect((await row.innerText()).includes(gift.code)).toBe(false);
  });
}

export async function sandboxPurchase({ page }: { page: Page }) {
  test.skip(process.env.GIFT_CERTIFICATE_SANDBOX_PURCHASE !== 'true' || process.env.BT_ENV !== 'sandbox',
    'Only submit a sandbox sale with explicit opt-in');
  await new AuthPage(page).signIn(basicMember.email, basicMember.password);
  await test.step('Confirm a one-time sandbox purchase and verify pending status', async () => {
    await page.goto('/home');
    await page.getByRole('link', { name: 'Buy a gift certificate' }).click();
    await expect(page.getByRole('heading', { name: 'Buy a gift', exact: true })).toBeFocused();
    await page.getByRole('radio', { name: /3 months/ }).check();
    await page.getByRole('button', { name: 'Buy certificate' }).click();
    const response = page.waitForResponse(r => r.url().endsWith('/api/billing/gift_certificates') && r.request().method() === 'POST');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Buy', exact: true }).click();
    const sale = await response;
    expect(sale.status()).toBe(202);
    const { id, status } = await sale.json();
    expect(status).toBe('pending');
    await expect(page.getByText(`Certificate #${id}. Payment pending`, { exact: false })).toBeVisible();
  });
}
