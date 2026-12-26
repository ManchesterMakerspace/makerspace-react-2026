import * as React from 'react';
import { FormLabel, Stack, TextField } from '@mui/material';
import Form from 'ui/common/Form';

export const manualReasons = {
  manual: 'Manual renewal',
  complimentary: 'Complimentary membership',
  class: 'Class membership',
  nonmember: 'Nonmember access',
  correction: 'Date correction',
  other: 'Other',
};

export const giftReason = 'gift_certificate';
const giftLabel = 'Gift Certificate Number or last 5 of transaction ID';
const fobReasons: Record<string, string> = {
  ...manualReasons, [giftReason]: 'Gift Certificate', subscription: 'Subscription', earned: 'Earned membership',
  braintree_prepaid: 'Braintree non-recurring pre-paid', cash_check: 'Cash/check',
  legacy_manual: 'Manual change, reason unknown', unrecorded: 'Unrecorded',
};

export const fobReasonLabel = (reason: string) =>
  Object.prototype.hasOwnProperty.call(fobReasons, reason) ? fobReasons[reason] : reason;

// Form walks its children to bind named inputs, so return the fields directly.
export function allowsGift(member: unknown) {
  const record = member as { householdRole?: string; household?: { role?: string }; householdSetupNeeded?: boolean };
  return !!record && !(record.householdRole || record.household?.role || record.householdSetupNeeded);
}

export function reasonFields(reason: string, onChange: (value: string) => void, giftAllowed = false) {
  return <Stack spacing={2} sx={{ mt: 2 }}>
    <TextField select required fullWidth label="Renewal reason" name="renewalReason"
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
      onChange={e => onChange(e.target.value)}>
      <option value="">Choose a reason</option>
      {Object.entries(manualReasons).map(([value, label]) => (
        <React.Fragment key={value}>
          <option value={value}>{label}</option>
          {giftAllowed && value === 'class' && <option value={giftReason}>Gift Certificate</option>}
        </React.Fragment>
      ))}
    </TextField>
    {giftAllowed && reason === giftReason && <Stack spacing={0.5}>
      <FormLabel>Legacy certificates only. Verify the original purchase and term. Never use a portal number or code suffix.</FormLabel>
      <FormLabel htmlFor="giftReference" required>{giftLabel}</FormLabel>
      <TextField required fullWidth name="giftReference" autoComplete="off"
        slotProps={{ htmlInput: { maxLength: 64, spellCheck: false } }}
        helperText="1–64 letters or numbers. Enter the reference without the GIFT- prefix." />
    </Stack>}
    {reason === 'other' && <TextField required fullWidth multiline label="Describe the reason"
      name="renewalReasonDescription" helperText="Visible to admins and board members in the audit log." />}
  </Stack>;
}

export async function reasonPayload(form: Form, changed: boolean, giftAllowed = false) {
  const { renewalReason, renewalReasonDescription, giftReference } = form.getValues();
  if (changed && giftAllowed && renewalReason === giftReason) {
    const portal = /^[0-9]{14}$/.test(giftReference);
    const valid = typeof giftReference === 'string' && /^[a-zA-Z0-9]{1,64}$/.test(giftReference);
    await form.setError('giftReference', portal ? 'Use Redeem portal gift for 14-digit codes.' :
      valid ? undefined : 'Enter 1 to 64 letters or numbers for the gift certificate.');
    if (portal) return {};
    return { renewalReason, renewalReasonDescription: giftReference };
  }
  const description = renewalReasonDescription?.trim();
  const other = changed && renewalReason === 'other';
  await form.setError('renewalReason', changed && !renewalReason ? 'Select a renewal reason.' : undefined);
  await form.setError('renewalReasonDescription', other && !description ? 'Enter a description.' : undefined);
  return changed ? { renewalReason, ...(other && { renewalReasonDescription: description }) } : {};
}
