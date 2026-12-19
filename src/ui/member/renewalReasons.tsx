import * as React from 'react';
import { Stack, TextField } from '@mui/material';
import Form from 'ui/common/Form';

export const manualReasons = {
  manual: 'Manual renewal',
  complimentary: 'Complimentary membership',
  class: 'Class membership',
  nonmember: 'Nonmember access',
  correction: 'Date correction',
  other: 'Other',
};

const fobReasons: Record<string, string> = {
  ...manualReasons, subscription: 'Subscription', earned: 'Earned membership',
  braintree_prepaid: 'Braintree non-recurring pre-paid', cash_check: 'Cash/check',
  legacy_manual: 'Manual change, reason unknown', unrecorded: 'Unrecorded',
};

export const fobReasonLabel = (reason: string) =>
  Object.prototype.hasOwnProperty.call(fobReasons, reason) ? fobReasons[reason] : reason;

// Form walks its children to bind named inputs, so return the fields directly.
export function reasonFields(reason: string, onChange: (value: string) => void) {
  return <Stack spacing={2} sx={{ mt: 2 }}>
    <TextField select required fullWidth label="Renewal reason" name="renewalReason"
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
      onChange={e => onChange(e.target.value)}>
      <option value="">Choose a reason</option>
      {Object.entries(manualReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </TextField>
    {reason === 'other' && <TextField required fullWidth multiline label="Describe the reason"
      name="renewalReasonDescription" helperText="Visible to admins and board members in the audit log." />}
  </Stack>;
}

export async function reasonPayload(form: Form, changed: boolean) {
  const { renewalReason, renewalReasonDescription } = form.getValues();
  const description = renewalReasonDescription?.trim();
  const other = changed && renewalReason === 'other';
  await form.setError('renewalReason', changed && !renewalReason ? 'Select a renewal reason.' : undefined);
  await form.setError('renewalReasonDescription', other && !description ? 'Enter a description.' : undefined);
  return changed ? { renewalReason, ...(other && { renewalReasonDescription: description }) } : {};
}
