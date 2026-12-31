import { expect, Page } from '@playwright/test';
import { basicMember } from './testData';
import { AuthPage } from '../pages/AuthPage';
import { MemberPage } from '../pages/MemberPage';

interface SmokeTab {
  label: string;
  ready: string;
  alsoReady?: string;
}

interface AdminScreen {
  group: string;
  title: string;
  path: string;
  tabs: SmokeTab[];
}

export const memberProfileTabs: SmokeTab[] = [
  { label: 'Dues', ready: '#invoices-table-amount-header' },
  { label: 'Rentals', ready: '#member-rentals-table-title' },
  { label: 'Checkouts', ready: 'text="Request Checkout"' },
  { label: 'Volunteer', ready: 'text="Open Events"' },
];

export const memberSettingsPages = [
  { label: 'Profile', path: 'profile', text: /personal information/i },
  { label: 'Subscriptions', path: 'subscriptions', text: /subscription/i },
  { label: 'Payment Methods', path: 'payment-methods', text: /payment method/i },
  { label: 'Security', path: 'security', text: /two-factor|password/i },
];

export const adminScreens: AdminScreen[] = [
  {
    group: 'admin-rentals',
    title: 'Rental Management',
    path: '/admin/rentals',
    tabs: [
      { label: 'Rental Requests', ready: '#admin-rental-requests-table-title' },
      { label: 'Rental Types', ready: '#admin-rental-types-table-title' },
      { label: 'Rental Spots', ready: '#admin-rental-spots-table-title' },
    ],
  },
  {
    group: 'admin-checkouts',
    title: 'Tool Checkouts',
    path: '/tool-checkouts',
    tabs: [
      { label: 'Shops', ready: '#shops-table-title' },
      { label: 'Tools', ready: '#tools-table-title' },
      { label: 'Approvers', ready: '#approvers-table-title' },
    ],
  },
  {
    group: 'admin-volunteer',
    title: 'Volunteer',
    path: '/volunteer',
    tabs: [
      { label: 'Events', ready: '#volunteer-events-table-title' },
      { label: 'Bounty Tasks', ready: '#volunteer-tasks-table-title' },
    ],
  },
  {
    group: 'admin-analytics',
    title: 'Analytics',
    path: '/admin/analytics',
    tabs: [
      { label: 'Active Fobs', ready: 'text=/Active fobs by reason|No active fobs/' },
      { label: 'Volunteer', ready: 'text="Credits Issued per Month"' },
      { label: 'Space Usage', ready: 'text="Membership and volunteer activity over a rolling 30 day window."' },
    ],
  },
  {
    group: 'admin-billing',
    title: 'Billing Central',
    path: '/billing',
    tabs: [
      { label: 'Billing Options', ready: '#billing-options-table-title' },
      { label: 'Subscriptions', ready: '#subscriptions-table-title' },
      { label: 'Transactions', ready: '#transactions-table-title' },
      { label: 'Outstanding Invoices / Dues', ready: '#invoices-table-amount-header' },
    ],
  },
  {
    group: 'admin-settings',
    title: 'Member Portal Settings',
    path: '/admin/system-settings',
    tabs: [
      { label: 'Slack', ready: 'text="Slack Channels"', alsoReady: 'text=It includes descriptions from private tickets' },
      { label: 'Volunteer', ready: 'text="Credit Thresholds"' },
      { label: 'Jobs', ready: 'text="Monthly Job Schedule"', alsoReady: 'text="Sync Google Calendar"' },
      { label: 'Security', ready: 'text="Lock Out New Signups"' },
      { label: 'Templates', ready: 'button[aria-label="Edit Member Orientation"]', alsoReady: 'button[aria-label="Edit Gift certificate — Authorized By"]' },
      { label: 'WelcomePi Stations', ready: 'button:has-text("Add station")' },
    ],
  },
];

export const resourceManagerPages = [
  { label: 'Events', path: '/admin/eventbrite', text: 'Create New' },
  { label: 'Shop fees', path: '/shop-fees', text: /shop fee|charge/i },
  { label: 'Tool checkouts', path: '/tool-checkouts', text: /checkout|tool/i },
  { label: 'Volunteer', path: '/volunteer', text: /volunteer/i },
  { label: 'Admin rentals', path: '/admin/rentals', text: /rental/i },
];

export async function expectNoCrash(page: Page): Promise<void> {
  await expect(page.getByText(/something went wrong|cannot read propert/i)).not.toBeVisible();
  expect((await page.locator('body').innerText()).trim().length).toBeGreaterThan(10);
}

export async function gotoSmokePage(page: Page, path: string, text: string | RegExp): Promise<void> {
  await page.goto(path);
  if (path.endsWith('/settings/profile')) {
    await expect(page.locator('#member-form-firstname')).toHaveValue(/\S/);
  }
  await expect(page).toHaveURL(url => url.pathname === path || url.pathname.startsWith(`${path}/`));
  await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
  await expectNoCrash(page);
}

export async function checkSmokeTab(page: Page, tab: SmokeTab): Promise<void> {
  const control = page.getByRole('tab', { name: tab.label, exact: true });
  await control.click();
  await expect(control).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator(tab.ready)).toBeVisible();
  if (tab.alsoReady) await expect(page.locator(tab.alsoReady)).toBeVisible();
  if (tab.label === 'Jobs') await expect(page.getByText(/Rebuilds Open Tickets last/)).toBeVisible();
  if (tab.label === 'Security') {
    await expect(page.getByText('Checking gift certificate configuration…')).toHaveCount(0);
    await expect(page.getByText('Could not verify gift certificate configuration.')).toHaveCount(0);
    for (const action of ['Purchase', 'Redemption']) {
      const toggle = page.locator(`input[aria-label="Gift Certificate ${action} Enabled"]`);
      await expect(toggle).toBeVisible();
      if (await toggle.isDisabled()) await expect(toggle).toHaveAccessibleDescription(/.+/);
    }
  }
  if (tab.label === 'Active Fobs' && await page.getByText('Active fobs by reason').isVisible()) {
    const bar = page.locator('a[href*="fobReason="]').first();
    await expect(bar).toBeVisible();
    const reason = new URL(await bar.getAttribute('href'), page.url()).searchParams.get('fobReason');
    const response = page.waitForResponse(r => {
      const url = new URL(r.url());
      return url.pathname === '/api/members' && url.searchParams.get('fobReason') === reason;
    });
    await bar.click();
    expect((await response).ok()).toBeTruthy();
    await expect(page.getByText(/^Active fobs · /)).toBeVisible();
    await page.goBack();
    await expect(bar).toBeVisible();
  }
  await expectNoCrash(page);
}

export async function loginToMemberProfile(page: Page): Promise<string> {
  const member = new MemberPage(page);
  await new AuthPage(page).signIn(basicMember.email, basicMember.password);
  await member.gotoOwnProfile();
  await member.dismissNotificationModal();
  const path = new URL(await member.getProfileUrl()).pathname;
  const [, , memberId] = path.split('/');
  expect(memberId).toBeTruthy();
  return memberId;
}
