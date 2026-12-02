import * as React from 'react';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
jest.mock('app/permissions', () => ({ useCapabilities: () => ({ canViewPortalSettings: true }) }));
jest.mock('api/systemConfig', () => ({
  getSystemConfigs: jest.fn(),
  updateSystemSetting: jest.fn(),
  updateSystemFlag: jest.fn(),
  getBraintreeDiscounts: jest.fn(),
  runSystemJob: jest.fn(),
}));
import { getSystemConfigs, updateSystemFlag, updateSystemSetting, getBraintreeDiscounts, runSystemJob } from 'api/systemConfig';
import MemberPortalSettings from 'ui/admin/MemberPortalSettings';

describe('weekly membership report on the Jobs tab', () => {
  let root: Root; let host: HTMLDivElement;
  const toggle = () => document.querySelector('input#weekly_membership_report_enabled-switch') as HTMLInputElement;
  const usageToggle = () => document.querySelector('input#weekly_usage_report_enabled-switch') as HTMLInputElement;

  beforeEach(async () => {
    jest.clearAllMocks(); (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    (getSystemConfigs as jest.Mock).mockResolvedValue({
      data: {
        jobs: [{ key: 'weekly_membership_report', task: 'weekly_membership_report', last_run_at: null, last_run_status: null }],
        flags: { weekly_membership_report_enabled: false, weekly_usage_report_enabled: false },
        slack: { channel_cache: {} },
        volunteer: {},
        job_schedule: { channel_cache_refresh_day: '1', card_expiration_check_day: '1', garbage_collect_day: '1' },
      },
    });
    (getBraintreeDiscounts as jest.Mock).mockResolvedValue({ data: [] });
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
    await act(async () => root.render(<MemoryRouter><MemberPortalSettings /></MemoryRouter>));
    await act(async () => document.getElementById('settings-tab-jobs')!.click());
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  it('shows the switch off, with an accessible name, and describes the job', () => {
    expect(toggle().checked).toBe(false);
    expect(toggle().getAttribute('aria-label')).toBe('Weekly Membership Report');
    expect(host.textContent).toContain('Saturday posts');
    expect(host.textContent).toContain('The Membership channel, which everyone can read');
    expect(host.textContent).toContain('No member gets a message of their own.');
    expect(host.textContent).toContain('posts only on Saturdays; Run Now posts on any day');
  });

  it('switches the report on through the flag endpoint', async () => {
    (updateSystemFlag as jest.Mock).mockResolvedValue({ data: {} });

    await act(async () => toggle().click());

    expect(updateSystemFlag).toHaveBeenCalledWith('weekly_membership_report_enabled', true);
    expect(toggle().checked).toBe(true);
  });

  it('shows the membership channel on the Slack tab and saves it', async () => {
    await act(async () => document.getElementById('settings-tab-slack')!.click());
    expect(host.textContent).toContain('Membership Channel');
    const button = (prefix: string) => Array.from(document.querySelectorAll(`button[aria-label^="${prefix}"]`))
      .find(b => b.getAttribute('aria-label')!.toLowerCase().includes('membership channel')) as HTMLButtonElement;
    await act(async () => button('Edit').click());
    const field = document.querySelector('input:not([type="checkbox"]):not([aria-hidden="true"])') as HTMLInputElement;
    expect(field.value).toBe('membership');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, 'renewals');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    (updateSystemSetting as jest.Mock).mockResolvedValue({ data: {} });
    await act(async () => (document.querySelector('button[aria-label^="Save"]') as HTMLButtonElement).click());

    expect(updateSystemSetting).toHaveBeenLastCalledWith({ key: 'slack_channel_membership', value: 'renewals' });
    expect(host.textContent).toContain('renewals');
  });

  it('has a separate switch for the Wednesday usage report', async () => {
    expect(usageToggle().checked).toBe(false);
    expect(usageToggle().getAttribute('aria-label')).toBe('Weekly Usage Report');
    expect(host.textContent).toContain('Wednesday post');
    expect(host.textContent).toContain('A count only, no names.');
    (updateSystemFlag as jest.Mock).mockResolvedValue({ data: {} });

    await act(async () => usageToggle().click());

    expect(updateSystemFlag).toHaveBeenCalledWith('weekly_usage_report_enabled', true);
    expect(usageToggle().checked).toBe(true);
    expect(toggle().checked).toBe(false);
  });

  it('runs the job from Run Now', async () => {
    (runSystemJob as jest.Mock).mockResolvedValue({ data: { message: 'weekly_membership_report enqueued successfully' } });
    const runNow = Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Run Now')!;

    await act(async () => runNow.click());

    expect(runSystemJob).toHaveBeenCalledWith({ key: 'weekly_membership_report' });
    expect(host.textContent).toContain('enqueued successfully');
  });
});
