import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { giftOptions, giftReadiness, purchaseGift } from 'api/giftCertificates';
import GiftCertificates from 'ui/gifts/GiftCertificates';

jest.mock('api/giftCertificates', () => ({
  giftOptions: jest.fn(), giftReadiness: jest.fn(), purchaseGift: jest.fn(), GiftError: class extends Error {},
}));
jest.mock('api/clientConfig', () => ({ loadClientConfig: async () => ({ gift_certificates_enabled: true }) }));
jest.mock('app/permissions', () => ({ useCapabilities: () => ({ canManageBilling: true }) }));
jest.mock('ui/reducer/hooks', () => ({ useAuthState: () => ({ currentUser: { id: 'board' } }) }));
jest.mock('ui/gifts/GiftHistory', () => ({
  __esModule: true, default: () => null, amount: p => String(p.amountCents), statusText: { pending: 'Pending' },
}));
jest.mock('ui/hooks/useReadTransaction', () => () => ({ data: [{ id: 'saved' }] }));
jest.mock('ui/checkout/PaymentMethod', () => () => null);
jest.mock('ui/common/ConfirmDialog', () => ({ useConfirmation: () => async () => true }));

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

it('retains the submitted order if a recheck removes the form while payment is in flight', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const button = (name: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent === name)!;
  const action = { enabled: true, blockers: [] };
  (giftReadiness as jest.Mock).mockResolvedValue({ deploymentEnabled: true, plans: [], purchase: action, redemption: action });
  const options = { canPurchase: true, canRedeem: true, options: [{ months: 3, priceVersion: 'v3', amountCents: 18000 }] };
  (giftOptions as jest.Mock).mockResolvedValueOnce(options)
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ ...options, canPurchase: false, options: [] })
    .mockResolvedValueOnce({ ...options, options: [{ months: 1, priceVersion: 'v1', amountCents: 6000 }] });
  let failPayment: (reason: Error) => void;
  (purchaseGift as jest.Mock).mockImplementationOnce(() => new Promise((_, reject) => { failPayment = reject; }))
    .mockResolvedValueOnce({ id: 1001, status: 'pending' });
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await act(async () => root.render(<MemoryRouter><GiftCertificates /></MemoryRouter>));
    await act(async () => button('Buy certificate').click());
    const order = (purchaseGift as jest.Mock).mock.calls[0][0];
    expect(order).toEqual({ months: 3, priceVersion: 'v3', paymentMethodId: 'saved', requestId: expect.any(String) });
    await act(async () => button('Recheck configuration').click());
    expect(host.textContent).toContain('Could not check gift eligibility');
    await act(async () => failPayment(new Error('Payment timed out')));
    await act(async () => button('Retry').click());
    expect(host.textContent).not.toContain('Buy a gift');
    await act(async () => button('Recheck configuration').click());
    expect(host.textContent).toContain(order.requestId);
    expect(host.textContent).toContain('One-time total 18000');
    expect(button('Buy certificate')).toBeUndefined();
    await act(async () => button('Retry same request').click());
    expect(purchaseGift).toHaveBeenCalledTimes(2);
    expect(purchaseGift).toHaveBeenLastCalledWith(order);
    expect(host.textContent).toContain('One-time total 6000');
  } finally {
    await act(async () => root.unmount());
    delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  }
});
