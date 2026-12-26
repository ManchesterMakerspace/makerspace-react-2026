import * as React from 'react';
import { Alert, Button, LinearProgress, Stack, TextField, Typography } from '@mui/material';
import { Certificate, GiftError, GiftOptions, GiftRecipient, redeemGift, validGiftCode } from 'api/giftCertificates';
import { clearGift, scannedGift } from 'app/giftScan';
import { useConfirmation } from 'ui/common/ConfirmDialog';
import { timeToDate } from 'ui/utils/timeToDate';
import { useGiftOptions } from './hooks';

export const term = (months: number) => months === 1 ? '1 month' : months + ' months';

export const creditStatus: Record<Certificate['applicationState'], string> = {
  held: 'Held until first fob',
  review: 'Held for review',
  applied: 'Membership time applied',
};

export function creditMessage(gift: Certificate) {
  const credit = creditStatus[gift.applicationState] + '.' + (gift.applicationState === 'applied' && gift.expirationTime
    ? ' Membership expires ' + timeToDate(gift.expirationTime) + '.' : '');
  return `Certificate #${gift.id} redeemed for ${term(gift.months)}. ${credit}`;
}

interface Recipient extends GiftRecipient {
  name: string;
  onRedeemed: (gift: Certificate) => void;
  onCancel?: () => void;
}

export function RedemptionPanel(props: Recipient) {
  const { data, failed, refresh } = useGiftOptions(props.assisted ? props.memberId : undefined);
  if (failed) return <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>
    Could not check membership details.
  </Alert>;
  if (!data) return <LinearProgress aria-label="Checking membership" />;
  return <RedeemGift {...props} options={data} />;
}

export function RedeemGift({ name, memberId, assisted, options, onRedeemed, onCancel }: Recipient & { options: GiftOptions }) {
  const [code, setCode] = React.useState(() => assisted ? '' : scannedGift() ?? '');
  const [validate, setValidate] = React.useState(() => !assisted && scannedGift() !== undefined);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState('');
  const request = React.useRef<string>(undefined);
  const activeCode = React.useRef(code);
  activeCode.current = code;
  const confirm = useConfirmation();

  React.useEffect(() => {
    if (!assisted) clearGift();
    const erase = () => { setCode(''); request.current = undefined; };
    const timer = window.setTimeout(erase, 15 * 60 * 1000);
    window.addEventListener('pagehide', erase);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', erase);
    };
  }, [code, assisted]);

  if (options.redemptionEnabled === false) return <Alert severity="info">
    Self-service gift redemption is paused. Ask an admin or Board member to help you redeem your certificate.
  </Alert>;

  if (!options.canRedeem) return <Alert severity="info">
    This account cannot redeem a gift. Check the signed agreements and individual membership eligibility.
  </Alert>;

  const billing = 'Recurring payments continue on schedule.' + (options.nextPaymentDate
    ? ' The next payment is due ' + timeToDate(options.nextPaymentDate) + '.' : '');
  const policy = 'Redemption is final. The full term starts today or when current membership expires, whichever is later. Without a fob, the term is held until the first fob is issued.';
  const invalid = validate && !validGiftCode(code);

  async function submit() {
    setValidate(true);
    if (!validGiftCode(code) || submitting) return;
    if (!await confirm(`Apply this gift to ${name}?\n\n${billing}\n\n${policy}`, 'Confirm redemption', 'Redeem')) {
      setCode('');
      setValidate(false);
      request.current = undefined;
      return;
    }
    if (activeCode.current !== code) return;
    setSubmitting(true);
    setError('');
    request.current ??= crypto.randomUUID();
    try {
      const gift = await redeemGift(code, request.current, { memberId, assisted });
      setCode('');
      setValidate(false);
      request.current = undefined;
      onRedeemed(gift);
    } catch (e) {
      const status = e instanceof GiftError ? e.status : 0;
      if (status === 401 || status === 403) {
        clearGift();
        setCode('');
        setValidate(false);
        request.current = undefined;
        setError('Could not verify the account. Refresh the page and sign in again before re-entering the code.');
        return;
      }
      const message = status === 429 ? 'Too many attempts. Wait before trying again.' :
        status === 422 ? 'This certificate is unavailable. Check the code or contact staff.' :
        'Could not confirm redemption. Check payment history before retrying.';
      setError(message + ' Support request ID ' + request.current);
    } finally {
      setSubmitting(false);
    }
  }

  return <Stack spacing={2}>
    <Typography>Redeem for <strong>{name}</strong></Typography>
    <Typography variant="body2">{billing} {policy}</Typography>
    <TextField fullWidth label="14-digit code" type="password" autoComplete="off"
      slotProps={{ htmlInput: { inputMode: 'numeric', spellCheck: false } }}
      value={code} disabled={submitting} error={invalid}
      helperText={invalid ? 'Check all 14 digits, including leading zeros and the check digit.' :
        'Enter the printed code or scan the QR code again. Never share this code with support.'}
      onChange={e => {
        request.current = undefined;
        setError('');
        setCode(e.target.value);
        setValidate(false);
      }} />
    {error && <Alert severity="error">{error}</Alert>}
    {submitting && <LinearProgress aria-label="Redeeming certificate" />}
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <Button variant="contained" onClick={submit} disabled={submitting}>Redeem certificate</Button>
      <Button disabled={submitting} onClick={() => {
        clearGift();
        setCode('');
        setError('');
        setValidate(false);
        request.current = undefined;
        onCancel?.();
      }}>{onCancel ? 'Cancel' : 'Clear code'}</Button>
    </Stack>
  </Stack>;
}
