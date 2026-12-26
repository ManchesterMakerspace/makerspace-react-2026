const mockPlatform = jest.fn();
const mockSave = jest.fn();
jest.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => mockPlatform() },
  registerPlugin: (name: string) => {
    if (name !== 'MakerspaceGiftPdf') throw new Error('Unexpected plugin');
    return { save: mockSave };
  },
}));

import { downloadGift } from 'api/giftCertificates';

const originalFetch = global.fetch;
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const pdf = new Blob(['%PDF-', new Uint8Array([0, 128, 255])], { type: 'application/pdf' });

beforeEach(() => {
  mockPlatform.mockReturnValue('android');
  mockSave.mockReset().mockResolvedValue(undefined);
  global.fetch = jest.fn().mockResolvedValue({
    ok: true, headers: new Headers({ 'Content-Type': 'application/pdf' }), blob: async () => pdf,
  });
  URL.createObjectURL = jest.fn().mockReturnValue('blob:gift');
  URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  global.fetch = originalFetch;
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

it('passes the authenticated PDF byte-for-byte to the Android document picker', async () => {
  await downloadGift(1001);
  expect(global.fetch).toHaveBeenCalledWith('/api/billing/gift_certificates/1001/pdf', expect.objectContaining({
    credentials: 'include', cache: 'no-store', headers: expect.objectContaining({ Accept: 'application/pdf' }),
  }));
  expect(mockSave).toHaveBeenCalledWith({ filename: 'gift-1001.pdf', base64: btoa('%PDF-\x00\x80\xff') });
  expect(URL.createObjectURL).not.toHaveBeenCalled();
  expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
});

it('propagates Android write failures without silently trying a browser download', async () => {
  mockSave.mockRejectedValueOnce(new Error('Write failed'));
  await expect(downloadGift(1001)).rejects.toThrow('Write failed');
  expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
});

it.each([403, 200])('does not open a picker for a JSON response with status %i', async status => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: status === 200, status, headers: new Headers({ 'Content-Type': 'application/json' }),
  });
  await expect(downloadGift(1001)).rejects.toMatchObject({ status: status === 200 ? 502 : status });
  expect(mockSave).not.toHaveBeenCalled();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it('keeps the browser download and revokes its object URL', async () => {
  mockPlatform.mockReturnValue('web');
  jest.useFakeTimers();
  await downloadGift(1001);
  expect(mockSave).not.toHaveBeenCalled();
  expect(URL.createObjectURL).toHaveBeenCalledWith(pdf);
  const link = (HTMLAnchorElement.prototype.click as jest.Mock).mock.instances[0];
  expect(link.download).toBe('gift-1001.pdf');
  expect(link.href).toBe('blob:gift');
  jest.runAllTimers();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:gift');
});
