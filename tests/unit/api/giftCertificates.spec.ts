import { validGiftCode, redeemGift, listGifts, purchaseGift, refundGift, denyRefund, giftOptions, giftReadiness } from 'api/giftCertificates';
import { captureGift, capturePortalQr, scannedGift, clearGift, bindGiftAccount } from 'app/giftScan';

const code = '00000000000018';
const send = jest.fn();
const previous = global.fetch;

beforeEach(() => {
  global.fetch = send;
  send.mockReset().mockResolvedValue({ ok: true, json: async () => [], headers: new Headers({ 'Total-Items': '18', 'Available-Items': '3' }) });
  document.cookie = 'XSRF-TOKEN=alpha%2Bbeta';
});

afterEach(() => {
  jest.useRealTimers();
  global.fetch = previous;
  clearGift();
  window.history.replaceState({}, '', '/');
});

it('removes a scan before routing and binds it to at most one signed-in account', () => {
  window.history.replaceState({}, '', '/signup#gift=' + code);
  captureGift();
  expect(location.hash).toBe('');
  bindGiftAccount(undefined);
  bindGiftAccount('member');
  expect(scannedGift()).toBe(code);
  bindGiftAccount('other');
  expect(scannedGift()).toBeUndefined();
  expect(sessionStorage.length).toBe(0);
  expect(localStorage.length).toBe(0);
});

it('removes malformed fragments without retaining arbitrary content', () => {
  window.history.replaceState({}, '', '/signup#gift=garbage');
  captureGift();
  expect(location.hash).toBe('');
  expect(scannedGift()).toBe('');
});

it.each(['popstate', 'hashchange'])('replaces an earlier scan before the router handles %s', event => {
  window.history.replaceState(null, '', '/signup#gift=' + code);
  captureGift();
  window.history.replaceState(null, '', '/signup#gift=00000000000026');
  window.dispatchEvent(new Event(event));
  expect(location.hash).toBe('');
  expect(scannedGift()).toBe('00000000000026');
});

it('uses the uncached staff endpoint and rejects a missing readiness report', async () => {
  await expect(giftReadiness()).rejects.toThrow('Gift certificate settings unavailable.');
  expect(send).toHaveBeenCalledWith('/api/admin/system_configs/gift_certificate_readiness',
    expect.objectContaining({ method: 'GET', credentials: 'include', cache: 'no-store' }));
});

it('expires unused scans and rejects other origins', () => {
  jest.useFakeTimers();
  expect(capturePortalQr('https://other.example/signup#gift=' + code, location.origin, 'member')).toBe(false);
  expect(capturePortalQr('/signup#gift=' + code, location.origin, 'member')).toBe(true);
  expect(scannedGift()).toBe(code);
  jest.advanceTimersByTime(15 * 60 * 1000);
  expect(scannedGift()).toBeUndefined();
});

it.each(['00000000000019', '0000000000018', '000000000000018', code + ' ', code + '\n', '０0000000000018'])(
  'never submits an invalid code', async value => {
    expect(validGiftCode(value)).toBe(false);
    await expect(redeemGift(value, 'key', { memberId: 'self' })).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });

it('requires an intended recipient before posting any claim', async () => {
  await expect(redeemGift(code, 'key', { memberId: '' })).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
});

it('binds each claim to the displayed member and keeps leading zeros and the code in the body only', async () => {
  expect(validGiftCode(code)).toBe(true);
  await redeemGift(code, 'first', { memberId: 'self' });
  await redeemGift(code, 'second', { memberId: 'member', assisted: true });
  const [[url, request], [staffUrl, staff]] = send.mock.calls;
  expect(url).toBe('/api/billing/gift_certificates/redeem');
  expect(staffUrl).toBe('/api/admin/billing/gift_certificates/redeem');
  expect(request.credentials).toBe('include');
  expect(request.headers['X-XSRF-TOKEN']).toEqual('alpha+beta');
  expect(JSON.parse(request.body)).toEqual({ code, requestId: 'first', memberId: 'self' });
  expect(JSON.parse(staff.body)).toEqual({ code, requestId: 'second', memberId: 'member' });
});

it('uses the current quote and sale, never the public number as a payment id', async () => {
  const purchase = { months: 3, priceVersion: 'v1', requestId: 'key', paymentMethodId: 'saved' };
  await giftOptions('recipient');
  await purchaseGift(purchase);
  await refundGift('sale', false);
  await refundGift('sale', true);
  await denyRefund(1001, 'Reviewed');
  expect(send.mock.calls.map(([url, { method }]) => method + ' ' + url)).toEqual([
    'GET /api/billing/gift_certificates/options?memberId=recipient',
    'POST /api/billing/gift_certificates',
    'DELETE /api/billing/transactions/sale',
    'DELETE /api/admin/billing/transactions/sale',
    'POST /api/admin/billing/gift_certificates/1001/deny_refund',
  ]);
  expect(JSON.parse(send.mock.calls[1][1].body)).toEqual(purchase);
  expect(JSON.parse(send.mock.calls[4][1].body)).toEqual({ reason: 'Reviewed' });
});

it('preserves pagination and distinguishes frozen from available', async () => {
  await expect(listGifts(2, { status: 'outstanding' })).resolves.toEqual({ gifts: [], total: 18, available: 3 });
  expect(send.mock.calls[0][0]).toContain('/api/admin/billing/gift_certificates?');
  expect(send.mock.calls[0][0]).toContain('page=2');
});

it('reads counts for the entire purchase history on later pages', async () => {
  const statusCounts = { pending: 1, redeemed: 10 };
  send.mockResolvedValueOnce({ ok: true, json: async () => [{ status: 'redeemed' }],
    headers: new Headers({ 'Total-Items': '11', 'Gift-Status-Counts': JSON.stringify(statusCounts) }) });
  await expect(listGifts(2)).resolves.toMatchObject({ total: 11, statusCounts });
  expect(send.mock.calls[0][0]).toContain('/api/billing/gift_certificates?page=2');
});

it('only derives missing counts if the response contains the entire history', async () => {
  const gifts = [{ status: 'pending' }, { status: 'redeemed' }, { status: 'pending' }];
  send.mockResolvedValueOnce({ ok: true, json: async () => gifts, headers: new Headers({ 'Total-Items': '3' }) });
  await expect(listGifts(1)).resolves.toMatchObject({ statusCounts: { pending: 2, redeemed: 1 } });
  send.mockResolvedValueOnce({ ok: true, json: async () => gifts, headers: new Headers({ 'Total-Items': '13' }) });
  expect((await listGifts(2)).statusCounts).toBeUndefined();
  send.mockResolvedValueOnce({ ok: true, json: async () => gifts,
    headers: new Headers({ 'Total-Items': '13', 'Gift-Status-Counts': 'invalid' }) });
  await expect(listGifts(2)).resolves.toMatchObject({ gifts, total: 13, statusCounts: undefined });
});

it('keeps any echoed code out of redemption errors', async () => {
  send.mockResolvedValueOnce({ ok: false, status: 422, json: async () => ({ error: code }) });
  await expect(redeemGift(code, 'key', { memberId: 'self' })).rejects.toMatchObject({ status: 422, message: expect.not.stringContaining(code) });
});
