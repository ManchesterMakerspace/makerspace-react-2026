import { test, expect, type Page } from '@playwright/test';
import { adminMember, buildTestMember } from './testData';
import { createMemberAsAdmin } from './fobRegistration';
import { createRejectCard } from './seed';
import { AuthPage } from '../pages/AuthPage';
import { MemberPage } from '../pages/MemberPage';

async function submitGift(page: Page, value: string) {
  await page.locator('#members-list-renew').click();
  await page.locator('#renewal-term').selectOption('3');
  await page.locator('select[name="renewalReason"]').selectOption({ label: 'Gift Certificate' });
  await page.getByLabel(/Gift Certificate Number or last 5 of transaction ID/).fill(value);
  await page.locator('#renewal-form-submit').click();
}

export async function checkGiftRenewal({ page }: { page: Page }) {
  const member = new MemberPage(page);
  const reference = 'gift' + Date.now();
  await new AuthPage(page).signIn(adminMember.email, adminMember.password);
  await member.goToMembersList();
  await member.searchMembers('basic_member9@test.com');
  await member.clickMemberLink('Basic Member9');
  await member.waitForProfile();

  await test.step('Redeem an individual gift and reject a duplicate', async () => {
    const dialog = page.getByRole('dialog', { name: 'Renew Membership' });
    const previous = await member.getExpiration();
    await submitGift(page, reference);
    await expect(dialog).toBeHidden();
    await expect.poll(() => member.getExpiration()).not.toBe(previous);
    await submitGift(page, reference.toUpperCase());
    await expect(dialog.locator('#giftReference-error')).toHaveText('This gift certificate has already been redeemed.');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).toBeHidden();
  });
  await test.step('Find the zero-dollar gift in Payment History', async () => {
    await member.clickTab('Payment History');
    const row = page.getByRole('row').filter({ hasText: /Gift Certificate . 3 months/ }).first();
    await expect(row).toContainText('$0.00');
    await expect(row).toContainText('Redeemed');
    await row.getByRole('button', { name: 'View Transaction' }).click();
    await expect(page.locator('#view-transaction-id')).toHaveText('GIFT-' + reference.toUpperCase());
  });
  await test.step('Verify the same gift in Transactions and Audit Log', async () => {
    await page.goto('/billing/transactions?transactionStatus=Redeemed');
    const row = page.getByRole('row').filter({ hasText: 'Basic Member9' }).filter({ hasText: 'Gift Certificate' }).first();
    await row.getByRole('button', { name: 'View Transaction' }).click();
    await expect(page.locator('#view-transaction-id')).toHaveText('GIFT-' + reference.toUpperCase());
    await page.goto('/admin/audit-log');
    const audit = page.getByRole('row').filter({ hasText: 'Basic Member9' }).filter({ hasText: 'Gift Certificate' }).first();
    await audit.getByRole('button', { name: 'Show detail' }).click();
    await expect(page.locator('pre').filter({ hasText: 'GIFT-' + reference.toUpperCase() })).toBeVisible();
  });
}

export async function checkHeldGift({ page }: { page: Page }) {
  const member = new MemberPage(page);
  const uid = 'gift-test-' + Date.now();
  await test.step('Reserve a gift before the first fob', async () => {
    await createMemberAsAdmin(page, buildTestMember('giftrecipient'));
    await submitGift(page, 'held' + Date.now());
    await expect(page.getByText(/Gift certificate redeemed.*first fob/)).toBeVisible();
    await expect(page.getByText('Continuous paid membership: 0 months')).toBeVisible();
    await member.clickTab('Payment History');
    await expect(page.getByRole('row').filter({ hasText: 'Gift Certificate' })).toContainText('Held until first fob');
  });
  await test.step('Issue the fob and verify one paid term', async () => {
    createRejectCard(uid);
    await member.openFobModal();
    await member.importFob();
    await member.waitForFobUid(uid);
    await member.checkIdVerified();
    // Stay on the recipient's open history and verify the live refresh.
    await member.submitFobModal({ reload: false });
    await expect(page.getByText('Continuous paid membership: 3 months')).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'Gift Certificate' })).toContainText('Redeemed');
  });
}
