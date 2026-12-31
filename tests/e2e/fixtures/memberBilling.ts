import { test, expect, type Page } from '@playwright/test';
import moment from 'moment-timezone';
import { adminMember } from './testData';
import { AuthPage } from '../pages/AuthPage';
import { MemberPage } from '../pages/MemberPage';

export async function checkMemberBilling({ page }: { page: Page }) {
  const member = new MemberPage(page);
  await new AuthPage(page).signIn(adminMember.email, adminMember.password);
  await member.goToMembersList();
  await member.searchMembers('basic_member0');
  await member.clickMemberLink('Basic Member0');
  const profile = new URL(page.url()).pathname.split('/').slice(0, 3).join('/');
  const memberId = profile.split('/')[2];
  const today = moment.tz('America/New_York');
  const start = today.clone().subtract(181, 'days').startOf('day');
  const end = today.clone().endOf('day');
  const waitForHistory = async (path: string) => {
    const response = await page.waitForResponse(r => new URL(r.url()).pathname === path);
    expect(response.ok()).toBeTruthy();
    const params = new URL(response.url()).searchParams;
    expect(params.get('startDate')).toBe(start.toISOString());
    expect(params.get('endDate')).toBe(end.toISOString());
    return params;
  };

  await test.step('Check default dues and choose an earlier date range', async () => {
    const request = waitForHistory('/api/admin/invoices');
    await page.goto(profile + '/dues');
    const params = await request;
    expect(params.getAll('memberId[]')).toEqual([memberId]);
    expect(params.has('settled')).toBe(false);
    await expect(page.getByRole('columnheader', { name: /amount/i })).toBeVisible();
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const from = page.getByLabel('Filter by Transaction Start', { exact: true });
    const to = page.getByLabel('Filter by Transaction End', { exact: true });
    await expect(from).toHaveValue(start.format('YYYY-MM-DD'));
    await expect(to).toHaveValue(end.format('YYYY-MM-DD'));
    await to.fill('2024-03-10');
    const apply = page.getByRole('button', { name: 'Apply dates' });
    await expect(apply).toBeDisabled();
    await from.fill('2024-03-10');
    const older = page.waitForResponse(r => new URL(r.url()).pathname === '/api/admin/invoices');
    await apply.press('Enter');
    const response = await older;
    expect(response.ok()).toBeTruthy();
    const earlier = new URL(response.url()).searchParams;
    expect(earlier.get('startDate')).toBe('2024-03-10T05:00:00.000Z');
    expect(earlier.get('endDate')).toBe('2024-03-11T03:59:59.999Z');
    expect(earlier.get('pageNum')).toBe('0');
    expect(earlier.getAll('memberId[]')).toEqual([memberId]);
  });
  await test.step('Check member Payment History', async () => {
    const request = waitForHistory('/api/admin/billing/transactions');
    await member.clickTab('Payment History');
    expect((await request).get('memberId')).toBe(memberId);
    await expect(page.getByRole('table', { name: 'transactions table' })).toBeVisible();
    const reloaded = waitForHistory('/api/admin/billing/transactions');
    await page.reload();
    await expect(page.getByRole('tab', { name: 'Payment History' })).toHaveAttribute('aria-selected', 'true');
    expect((await reloaded).get('memberId')).toBe(memberId);
  });
  await test.step('Check Manage Subscription for the same member', async () => {
    const link = page.getByRole('link', { name: 'Manage Subscription', exact: true });
    const id = new URL(await link.getAttribute('href'), page.url()).searchParams.get('q');
    expect(id).toBeTruthy();
    const request = waitForHistory('/api/admin/billing/subscriptions');
    await link.click();
    const params = await request;
    expect(params.get('search')).toBe(id);
    expect(params.has('subscriptionStatus[]')).toBe(false);
    await expect(page.locator('#subscriptions-table-title')).toBeVisible();
  });
}
