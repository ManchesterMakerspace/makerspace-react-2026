import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { giftOptions, giftReadiness } from 'api/giftCertificates';
import GiftCertificates from 'ui/gifts/GiftCertificates';

jest.mock('api/giftCertificates', () => ({ giftOptions: jest.fn(), giftReadiness: jest.fn() }));
jest.mock('api/clientConfig', () => ({ loadClientConfig: async () => ({ gift_certificates_enabled: true }) }));
jest.mock('app/permissions', () => ({ useCapabilities: () => ({ canManageBilling: true }) }));
jest.mock('ui/reducer/hooks', () => ({ useAuthState: () => ({ currentUser: { id: 'board' } }) }));
jest.mock('ui/gifts/GiftHistory', () => () => null);
jest.mock('ui/hooks/useReadTransaction', () => () => ({ data: [] }));
jest.mock('ui/checkout/PaymentMethod', () => () => null);
jest.mock('ui/common/ConfirmDialog', () => ({ useConfirmation: () => jest.fn() }));

it('reloads account eligibility only after a successful staff recheck, including after a failed check', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const button = (name: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent === name)!;
  const report = {
    deploymentEnabled: true, plans: [], purchase: { enabled: true, blockers: ['Missing index'] },
    redemption: { enabled: true, blockers: [] },
  };
  (giftReadiness as jest.Mock).mockResolvedValueOnce(report)
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ ...report, purchase: { enabled: true, blockers: [] } });
  (giftOptions as jest.Mock).mockResolvedValueOnce({ canPurchase: false, canRedeem: true, options: [] })
    .mockResolvedValueOnce({ canPurchase: true, canRedeem: true, options: [{ months: 1 }] });
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await act(async () => root.render(<MemoryRouter><GiftCertificates /></MemoryRouter>));
    expect(host.textContent).toContain('Missing index');
    expect(host.textContent).not.toContain('Buy a gift');
    expect(giftOptions).toHaveBeenCalledTimes(1);
    await act(async () => button('Recheck configuration').click());
    expect(host.textContent).toContain('Could not verify gift certificate configuration.');
    expect(giftOptions).toHaveBeenCalledTimes(1);
    await act(async () => button('Retry').click());
    expect(giftOptions).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('Buy a gift');
  } finally {
    await act(async () => root.unmount());
    delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  }
});
