import * as React from 'react';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
jest.mock('api/giftCertificates', () => ({ giftReadiness: jest.fn() }));
import { giftReadiness } from 'api/giftCertificates';
jest.mock('app/permissions', () => ({ useCapabilities: () => ({ canViewPortalSettings: true }) }));
jest.mock('api/fixTickets', () => ({ fixRequest: async () => ({ security: { ticket_open_limit: 10 } }) }));
jest.mock('api/systemConfig', () => ({
  getSystemConfigs: jest.fn(),
  getExternalTemplates: jest.fn(async () => ({ data: { templates: [] } })),
  updateSystemSetting: jest.fn(),
  updateSystemFlag: jest.fn(),
  getBraintreeDiscounts: jest.fn(),
  runSystemJob: jest.fn(),
}));
import { getSystemConfigs, updateSystemSetting, updateSystemFlag, getBraintreeDiscounts } from 'api/systemConfig';
import MemberPortalSettings, { validateGiftAuthorizer, validateOrientationUrl, validateReminderDays } from 'ui/admin/MemberPortalSettings';

it('limits the authorizer to a printable line that fits the PDF', () => {
  ['', 'Treasurer — José', 'A'.repeat(80)].forEach(value => expect(validateGiftAuthorizer(value)).toBe(''));
  ['A'.repeat(81), 'Two\nLines', 'Unsupported ✓'].forEach(value => expect(validateGiftAuthorizer(value)).not.toBe(''));
});

it('allows clearing orientation or saving a web address without credentials', () => {
  ['', ' https://example.org/register?a=1&b=2 '].forEach(url => expect(validateOrientationUrl(url)).toBe(''));
  ['/relative', 'javascript:alert(1)', 'https://user@example.org', 'http://a|b'].forEach(url =>
    expect(validateOrientationUrl(url)).not.toBe(''));
});

describe('validateReminderDays', () => {
  it('accepts whole numbers from 1 to 14 only', () => {
    ['1', '7', '14'].forEach(value => expect(validateReminderDays(value)).toBe(''));
    ['', ' ', '0', '15', '-1', '3.5', 'abc', '1e1'].forEach(value =>
      expect(validateReminderDays(value)).toBe('Enter a whole number from 1 to 14.'));
  });
});

describe('Member Portal Settings', () => {
  let root: Root; let host: HTMLDivElement;
  const field = () => document.querySelector('input:not([type="checkbox"]):not([aria-hidden="true"])') as HTMLInputElement;
  const buttonFor = (prefix: string, label: string) => Array.from(document.querySelectorAll(`button[aria-label^="${prefix}"]`))
    .find(b => b.getAttribute('aria-label')!.toLowerCase().includes(label)) as HTMLButtonElement;
  const fill = async (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), text);
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });

  beforeEach(async () => {
    jest.clearAllMocks(); (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    (giftReadiness as jest.Mock).mockResolvedValue({ purchase: { blockers: [] }, redemption: { blockers: [] }, plans: [] });
    (getSystemConfigs as jest.Mock).mockResolvedValue({
      data: {
        member_orientation_url: 'https://example.org/override',
        jobs: [{ key: 'member_reminders', task: 'member_reminders', last_run_at: null, last_run_status: null }],
        flags: { fob_reminder_enabled: false, signup_reminder_enabled: true },
        slack: { channel_cache: {} },
        volunteer: {},
        job_schedule: { channel_cache_refresh_day: '1', card_expiration_check_day: '1', garbage_collect_day: '1' },
        reminders: { fob_reminder_days: '7', signup_reminder_days: '10' },
      },
    });
    (getBraintreeDiscounts as jest.Mock).mockResolvedValue({ data: [] });
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
    await act(async () => root.render(<MemoryRouter><MemberPortalSettings /></MemoryRouter>));
    await act(async () => document.getElementById('settings-tab-jobs')!.click());
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  it('waits for verified settings after a load error before offering the switches', async () => {
    (getSystemConfigs as jest.Mock).mockResolvedValueOnce({ error: 'Unavailable' });
    await act(async () => document.getElementById('settings-tab-security')!.click());
    const notice = host.querySelector('[role="alert"]')!;
    expect(notice.textContent).toContain('Failed to load security settings.');
    expect(host.textContent).not.toContain('Gift Certificate Purchase Enabled');
    (getSystemConfigs as jest.Mock).mockResolvedValueOnce({ data: { flags: { gift_certificate_purchase_enabled: true } } });
    await act(async () => notice.querySelector('button')!.click());
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Gift Certificate Purchase Enabled"]')!.checked).toBe(true);
  });

  it('disables only blocked activation and allows a blocked switch to be turned off', async () => {
    (getSystemConfigs as jest.Mock).mockResolvedValueOnce({ data: { flags: { gift_certificate_redemption_enabled: true } } });
    (giftReadiness as jest.Mock).mockResolvedValueOnce({
      purchase: { blockers: ['Missing invoice index'] }, redemption: { blockers: ['Missing claim index'] }, plans: [],
    });
    (updateSystemFlag as jest.Mock).mockResolvedValue({ data: {} });
    await act(async () => document.getElementById('settings-tab-security')!.click());
    const purchase = host.querySelector<HTMLInputElement>('input[aria-label="Gift Certificate Purchase Enabled"]')!;
    const redemption = host.querySelector<HTMLInputElement>('input[aria-label="Gift Certificate Redemption Enabled"]')!;
    expect(purchase.disabled).toBe(true);
    expect(host.textContent).toContain('Missing invoice index');
    expect(host.textContent).toContain('Missing claim index');
    expect(host.textContent).toContain('On · Blocked');
    expect(redemption.checked).toBe(true);
    expect(redemption.disabled).toBe(false);
    await act(async () => redemption.click());
    expect(redemption.checked).toBe(false);
    expect(redemption.disabled).toBe(true);
    expect(updateSystemFlag).toHaveBeenCalledWith('gift_certificate_redemption_enabled', false);
  });

  it('blocks activation after an unknown result and lets an admin retry the check', async () => {
    (giftReadiness as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await act(async () => document.getElementById('settings-tab-security')!.click());
    const purchase = host.querySelector<HTMLInputElement>('input[aria-label="Gift Certificate Purchase Enabled"]')!;
    expect(purchase.disabled).toBe(true);
    await act(async () => Array.from(host.querySelectorAll('button')).find(el => el.textContent === 'Retry')!.click());
    expect(purchase.disabled).toBe(false);
  });

  it('keeps a single priced term available and reports a new blocker after rejected activation', async () => {
    (giftReadiness as jest.Mock).mockResolvedValueOnce({
      purchase: { blockers: [] }, redemption: { blockers: [] },
      plans: [{ variable: 'GIFT_CERTIFICATE_PLAN_3', months: 3, available: false }],
    }).mockResolvedValueOnce({
      purchase: { blockers: ['Missing key'] }, redemption: { blockers: [] }, plans: [],
    });
    (updateSystemFlag as jest.Mock).mockResolvedValueOnce({ error: { status: 422 } });
    await act(async () => document.getElementById('settings-tab-security')!.click());
    const purchase = host.querySelector<HTMLInputElement>('input[aria-label="Gift Certificate Purchase Enabled"]')!;
    expect(host.textContent).toContain('GIFT_CERTIFICATE_PLAN_3');
    expect(purchase.disabled).toBe(false);
    await act(async () => purchase.click());
    expect(purchase.checked).toBe(false);
    expect(purchase.disabled).toBe(true);
    expect(host.textContent).toContain('Missing key');
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Gift Certificate Redemption Enabled"]')!.disabled).toBe(false);
  });

  it('defaults gift switches off and changes each independently only after a successful save', async () => {
    await act(async () => document.getElementById('settings-tab-security')!.click());
    const toggle = (action: string) =>
      host.querySelector<HTMLInputElement>(`input[aria-label="Gift Certificate ${action} Enabled"]`)!;
    const purchase = toggle('Purchase');
    const redemption = toggle('Redemption');
    expect(purchase.checked).toBe(false);
    expect(redemption.checked).toBe(false);
    (updateSystemFlag as jest.Mock).mockResolvedValue({ data: {} });
    await act(async () => purchase.click());
    expect(updateSystemFlag).toHaveBeenLastCalledWith('gift_certificate_purchase_enabled', true);
    expect(purchase.checked).toBe(true);
    expect(redemption.checked).toBe(false);
    (updateSystemFlag as jest.Mock).mockResolvedValueOnce({ error: 'Forbidden' });
    await act(async () => redemption.click());
    expect(host.textContent).toContain('Failed to save setting.');
    expect(redemption.checked).toBe(false);
    await act(async () => redemption.click());
    expect(updateSystemFlag).toHaveBeenLastCalledWith('gift_certificate_redemption_enabled', true);
    expect(redemption.checked).toBe(true);
    await act(async () => purchase.click());
    expect(updateSystemFlag).toHaveBeenLastCalledWith('gift_certificate_purchase_enabled', false);
    expect(purchase.checked).toBe(false);
    expect(redemption.checked).toBe(true);
  });

  it('saves and clears the certificate authorizer under Templates', async () => {
    await act(async () => document.getElementById('settings-tab-templates')!.click());
    for (const value of ['Gift desk', '']) {
      await act(async () => buttonFor('Edit', 'authorized by').click());
      await fill('A'.repeat(81));
      expect(buttonFor('Save', 'authorized by').disabled).toBe(true);
      await fill(value);
      const effective = value || 'Manchester Makerspace';
      (updateSystemSetting as jest.Mock).mockResolvedValue({ data: { value: effective } });
      await act(async () => buttonFor('Save', 'authorized by').click());
      expect(updateSystemSetting).toHaveBeenLastCalledWith({ key: 'gift_certificate_authorized_by', value });
      expect(host.textContent).toContain(effective);
    }
  });

  it('shows the effective environment URL after clearing the orientation setting', async () => {
    await act(async () => document.getElementById('settings-tab-templates')!.click());
    expect(host.textContent).toContain('https://example.org/override');
    await act(async () => buttonFor('Edit', 'member orientation').click());
    await fill('');
    (updateSystemSetting as jest.Mock).mockResolvedValue({ data: { value: 'https://example.org/default' } });
    await act(async () => buttonFor('Save', 'member orientation').click());
    expect(updateSystemSetting).toHaveBeenCalledWith({ key: 'member_orientation_url', value: '' });
    expect(host.textContent).toContain('https://example.org/default');
  });

  it('shows both reminders, their on/off state and their days, and names the job', () => {
    expect(host.textContent).toContain('Key fob reminder');
    expect(host.textContent).toContain('Finish-joining reminder');
    expect(host.textContent).toContain('Member Reminder Emails');
    expect((document.querySelector('input#fob_reminder_enabled-switch') as HTMLInputElement).checked).toBe(false);
    expect((document.querySelector('input#signup_reminder_enabled-switch') as HTMLInputElement).checked).toBe(true);
    expect(host.textContent).toContain('Days after first payment');
    expect(host.textContent).toContain('10');
  });

  it('switches a reminder on through the flag endpoint', async () => {
    (updateSystemFlag as jest.Mock).mockResolvedValue({ data: {} });

    await act(async () => (document.querySelector('input#fob_reminder_enabled-switch') as HTMLInputElement).click());

    expect(updateSystemFlag).toHaveBeenCalledWith('fob_reminder_enabled', true);
  });

  it('blocks invalid days and saves a valid value through the setting endpoint', async () => {
    await act(async () => buttonFor('Edit', 'after first payment').click());
    for (const invalid of ['', '0', '15', 'abc']) {
      await fill(invalid);
      expect((document.querySelector('button[aria-label^="Save"]') as HTMLButtonElement).disabled).toBe(true);
      expect(host.textContent).toContain('Enter a whole number from 1 to 14.');
    }
    expect(updateSystemSetting).not.toHaveBeenCalled();

    (updateSystemSetting as jest.Mock).mockResolvedValue({ data: {} });
    await fill('10');
    await act(async () => (document.querySelector('button[aria-label^="Save"]') as HTMLButtonElement).click());

    expect(updateSystemSetting).toHaveBeenLastCalledWith({ key: 'fob_reminder_days', value: '10' });
  });
});
