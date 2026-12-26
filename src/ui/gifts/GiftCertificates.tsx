import * as React from 'react';
import { Alert, Button, FormControlLabel, Grid, LinearProgress, Paper, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { listPaymentMethods } from 'makerspace-ts-api-client';
import { GiftError, GiftPrice, GiftPurchase, purchaseGift } from 'api/giftCertificates';
import { Routing } from 'app/constants';
import { useAuthState } from 'ui/reducer/hooks';
import useReadTransaction from 'ui/hooks/useReadTransaction';
import PaymentMethod from 'ui/checkout/PaymentMethod';
import { useConfirmation } from 'ui/common/ConfirmDialog';
import { useGiftFeature, useGiftOptions } from './hooks';
import { creditMessage, RedeemGift, term } from './RedeemGift';
import GiftHistory, { amount, statusText } from './GiftHistory';

function Purchase({ prices, memberId, onChange, reload }: {
  prices: GiftPrice[];
  memberId: string;
  onChange: (result: string) => void;
  reload: () => void;
}) {
  const { data: methods, isRequesting, refresh, error } = useReadTransaction(listPaymentMethods, {});
  const [months, setMonths] = React.useState<number>();
  const [paymentMethodId, setMethod] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [uncertain, setUncertain] = React.useState<GiftPurchase>();
  const [failure, setFailure] = React.useState('');
  const confirm = useConfirmation();
  const price = prices.find(p => p.months === months) ?? prices[0];
  const selected = methods?.find(m => m.id === paymentMethodId) ?? methods?.[0];
  const locked = busy || !!uncertain;
  if (error) return <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>
    Could not load saved payment methods.
  </Alert>;
  if (isRequesting || !methods) return <LinearProgress aria-label="Loading saved payment methods" />;
  if (!selected) return <Stack spacing={1}>
    <Typography>Add a payment method before buying a gift.</Typography>
    <Button component={Link as React.ElementType} variant="outlined" to={`/members/${memberId}/settings/payment-methods`}>Payment Methods</Button>
  </Stack>;
  if (!price) return <Alert severity="warning">Pricing is unavailable. Check back later.</Alert>;

  async function buy() {
    if (busy || !await confirm(
      `Charge ${amount(price)} once to the selected payment method for ${term(price.months)}? You will receive a link after payment settles.`,
      'Confirm gift purchase', 'Buy')) return;
    const order = uncertain ?? { months: price.months, priceVersion: price.priceVersion,
      paymentMethodId: selected.id, requestId: crypto.randomUUID() };
    setBusy(true);
    setFailure('');
    try {
      const result = await purchaseGift(order);
      setUncertain(undefined);
      onChange(`Certificate #${result.id}. ${statusText[result.status]}`);
    } catch (e) {
      const status = e instanceof GiftError ? e.status : 0;
      if (status === 409 && !uncertain) {
        reload();
      } else {
        const unknown = !status || status >= 500 || status === 408 || !!uncertain;
        if (unknown) setUncertain(order);
        const reason = status === 429 ? 'Too many attempts. Wait before trying again.' :
          unknown ? 'Payment unconfirmed. Check purchases or contact staff before retrying this same request.' :
          'Could not complete purchase. Check your saved payment method and verify the outcome before trying again.';
        setFailure(reason + ' Support request ID ' + order.requestId);
      }
    } finally {
      setBusy(false);
    }
  }

  return <Stack spacing={2}>
    <Typography variant="body2">Give individual membership to yourself or someone else. This one-time purchase creates no subscription. Time is added only on redemption.</Typography>
    <RadioGroup aria-label="Gift term" value={price.months} onChange={e => setMonths(Number(e.target.value))}>
      {prices.map(p => <FormControlLabel key={p.months} disabled={locked} value={p.months}
        label={term(p.months) + ' · ' + amount(p)} control={<Radio />} />)}
    </RadioGroup>
    <Typography variant="subtitle1">Saved payment method</Typography>
    <RadioGroup aria-label="Saved payment method" value={selected.id} onChange={e => setMethod(e.target.value)}>
      {methods.map(m => <FormControlLabel key={m.id} disabled={locked} value={m.id}
        sx={{ mb: 1, mr: 0, '& .MuiFormControlLabel-label': { minWidth: 0 } }}
        label={<PaymentMethod {...m} id={undefined} />} control={<Radio />} />)}
    </RadioGroup>
    <Typography>One-time total <strong>{amount(price)}</strong></Typography>
    {failure && <Alert severity="error">{failure}</Alert>}
    {busy && <LinearProgress aria-label="Submitting purchase" />}
    <Button variant="contained" onClick={buy} disabled={busy}>{uncertain ? 'Retry same request' : 'Buy certificate'}</Button>
  </Stack>;
}

function Account({ memberId, name }: { memberId: string; name: string }) {
  const { data, failed, refresh } = useGiftOptions();
  const [revision, updated] = React.useReducer(n => n + 1, 0);
  const [notice, setNotice] = React.useState('');
  function changed(message: string) {
    setNotice(message);
    updated();
  }
  return <Stack spacing={3} sx={{ maxWidth: 1080, mx: 'auto' }}>
    <Typography component="h1" variant="h4">Gift Certificates</Typography>
    {notice && <Alert severity="info" onClose={() => setNotice('')}>{notice}</Alert>}
    {failed ? <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>
      Could not check gift eligibility or pricing.
    </Alert> : !data ? <LinearProgress aria-label="Checking gift options" /> :
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: data.canPurchase ? 6 : 12 }}>
          <Paper sx={{ p: 2 }}>
            <Typography component="h2" variant="h6" gutterBottom>Redeem a gift</Typography>
            <RedeemGift options={data} memberId={memberId} name={name} onRedeemed={gift => changed(creditMessage(gift))} />
          </Paper>
        </Grid>
        {data.canPurchase && <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2 }}>
            <Typography component="h2" variant="h6" gutterBottom>Buy a gift</Typography>
            <Purchase prices={data.options} memberId={memberId} onChange={changed} reload={() => {
              setNotice('The offer changed. Review the updated total before confirming again.');
              refresh();
            }} />
          </Paper>
        </Grid>}
      </Grid>}
    <GiftHistory key={revision} />
    <Button component={Link as React.ElementType} to={`${Routing.Members}/${memberId}`}>Return to profile</Button>
  </Stack>;
}

export default function GiftCertificates() {
  const { currentUser } = useAuthState();
  const { data: enabled, failed, refresh } = useGiftFeature();
  if (failed) return <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>Could not load settings.</Alert>;
  if (enabled === undefined) return <LinearProgress aria-label="Loading gift certificates" />;
  if (!enabled) return <Alert severity="info">Gift certificates are unavailable. Contact staff for assistance.</Alert>;
  return <Account memberId={currentUser.id} name={`${currentUser.firstname} ${currentUser.lastname} (${currentUser.email})`} />;
}
