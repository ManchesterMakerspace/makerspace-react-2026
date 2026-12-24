import { allowsGift, fobReasonLabel, giftReason, reasonPayload } from 'ui/member/renewalReasons';
import type Form from 'ui/common/Form';

describe('Gift Certificate renewals', () => {
  it('excludes household roles in both list and profile responses', () => {
    expect(allowsGift({})).toBe(true);
    expect(allowsGift({ householdRole: 'primary' })).toBe(false);
    expect(allowsGift({ household: { role: 'secondary' } })).toBe(false);
    expect(allowsGift({ householdSetupNeeded: true })).toBe(false);
    expect(fobReasonLabel(giftReason)).toBe('Gift Certificate');
  });

  it.each(['a', '001ab', 'A'.repeat(64), '', 'a?', ' A', 'a'.repeat(65)])('validates %s', async value => {
    const setError = jest.fn();
    const form = { setError, getValues: () => ({
      renewalReason: giftReason, giftReference: value, renewalReasonDescription: 'old note',
    }) } as unknown as Form;
    const payload = await reasonPayload(form, true, true);
    const valid = ['a', '001ab', 'A'.repeat(64)].includes(value);
    expect(setError).toHaveBeenCalledWith('giftReference', valid ? undefined : expect.any(String));
    if (valid) expect(payload).toEqual({ renewalReason: giftReason, renewalReasonDescription: value });
  });
});
