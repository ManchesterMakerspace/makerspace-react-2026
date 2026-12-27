import * as React from 'react';
import { Alert, Button, FormControlLabel, Grid, LinearProgress, Paper, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import CheckBoxIcon from '@mui/icons-material/CheckBox';
import { Link, useLocation } from 'react-router-dom';
import { listPaymentMethods } from 'makerspace-ts-api-client';
import { GiftError, GiftPrice, GiftPurchase, giftReadiness, GiftReadiness, purchaseGift } from 'api/giftCertificates';
import { Routing } from 'app/constants';
import { useCapabilities } from 'app/permissions';
import { useAuthState } from 'ui/reducer/hooks';
import useReadTransaction from 'ui/hooks/useReadTransaction';
import PaymentMethod from 'ui/checkout/PaymentMethod';
import { useConfirmation } from 'ui/common/ConfirmDialog';
import { useGiftFeature, useGiftOptions, useGiftRequest } from './hooks';
import { creditMessage, RedeemGift, term } from './RedeemGift';
import GiftHistory, { amount, statusText } from './GiftHistory';

// Keep a submitted order with the signed-in account, even when a configuration
// recheck temporarily removes the purchase form or changes the available terms.
interface Checkout {
  pending?: { order: GiftPurchase; price: GiftPrice };
  busy: boolean;
  failure?: string;
}
const CheckoutContext = React.createContext<[Checkout, (next: Checkout) => void] | undefined>(undefined);

function Purchase({ prices, memberId, onChange, reload }: {
  prices: GiftPrice[];
  memberId: string;
  onChange: (result: string) => void;
  reload: () => void;
}) {
  const { data: methods, isRequesting, refresh, error } = useReadTransaction(listPaymentMethods, {});
  const [months, setMonths] = React.useState<number>();
  const [paymentMethodId, setMethod] = React.useState('');
  const [{ pending, busy, failure }, setCheckout] = React.useContext(CheckoutContext)!;
  const confirm = useConfirmation();
  const price = pending?.price ?? prices.find(p => p.months === months) ?? prices[0];
  const selected = pending ? methods?.find(m => m.id === pending.order.paymentMethodId) :
    methods?.find(m => m.id === paymentMethodId) ?? methods?.[0];
  const locked = !!pending;
  if (error) return <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>
    Could not load saved payment methods.
  </Alert>;
  if (isRequesting || !methods) return <LinearProgress aria-label="Loading saved payment methods" />;
  if (!selected && pending) return busy ? <LinearProgress aria-label="Submitting purchase" /> :
    <Alert severity="error">{failure}</Alert>;
  if (!selected) return <Stack spacing={1}>
    <Typography>Add a payment method before buying a gift.</Typography>
    <Button component={Link as React.ElementType} variant="outlined" to={`/members/${memberId}/settings/payment-methods`}>Payment Methods</Button>
  </Stack>;
  if (!price) return <Alert severity="warning">Pricing is unavailable. Check back later.</Alert>;

  async function buy() {
    if (busy || !await confirm(
      `Charge ${amount(price)} once to the selected payment method for ${term(price.months)}? You will receive a link after payment settles.`,
      'Confirm gift purchase', 'Buy')) return;
    const order = pending?.order ?? { months: price.months, priceVersion: price.priceVersion,
      paymentMethodId: selected.id, requestId: crypto.randomUUID() };
    setCheckout({ pending: { order, price }, busy: true });
    try {
      const result = await purchaseGift(order);
      setCheckout({ busy: false });
      onChange(`Certificate #${result.id}. ${statusText[result.status]}`);
    } catch (e) {
      const status = e instanceof GiftError ? e.status : 0;
      if (status === 409 && !pending) {
        setCheckout({ busy: false });
        reload();
      } else {
        const unknown = !status || status >= 500 || status === 408 || !!pending;
        const reason = status === 429 ? 'Too many attempts. Wait before trying again.' :
          unknown ? 'Payment unconfirmed. Check purchases or contact staff before retrying this same request.' :
          'Could not complete purchase. Check your saved payment method and verify the outcome before trying again.';
        setCheckout({ busy: false, pending: unknown ? { order, price } : undefined,
          failure: reason + ' Support request ID ' + order.requestId });
      }
    }
  }

  return <Stack spacing={2}>
    <Typography variant="body2">Give individual membership to yourself or someone else. This one-time purchase creates no subscription. Time is added only on redemption.</Typography>
    <RadioGroup aria-label="Gift term" value={price.months} onChange={e => setMonths(Number(e.target.value))}>
      {(pending ? [price] : prices).map(p => <FormControlLabel key={p.months} disabled={locked} value={p.months}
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
    <Button variant="contained" onClick={buy} disabled={busy}>
      {busy ? 'Submitting purchase' : pending ? 'Retry same request' : 'Buy certificate'}
    </Button>
  </Stack>;
}

function StaffStatus({ report, refresh }: { report: GiftReadiness; refresh: () => void }) {
  return <Paper component="section" aria-labelledby="gift-settings" sx={{ p: 2, overflowWrap: 'anywhere' }}>
    <Stack spacing={1.5}>
      <Typography component="h2" variant="h6" id="gift-settings">Member access</Typography>
      <Grid container spacing={2}>
        {(['purchase', 'redemption'] as const).map(action => {
          const { enabled, blockers } = report[action];
          return <Grid key={action} size={{ xs: 12, md: 6 }}>
            <Typography component="h3" variant="subtitle1">
              Gift Certificate {action === 'purchase' ? 'Purchase' : 'Redemption'} Enabled
              {' · '}<strong>{enabled ? 'On' : 'Off'}{blockers.length > 0 && ' · Blocked'}</strong>
            </Typography>
            {!!blockers.length && <ul>{blockers.map(reason => <li key={reason}>{reason}</li>)}</ul>}
          </Grid>;
        })}
      </Grid>
      <Typography variant="body2">Admins and Board members can use actions that are switched off when configuration and eligibility allow.</Typography>
      {report.fullyConfigured && <Alert role="status" severity="success" icon={<CheckBoxIcon />}>
        Gift certificates are fully configured.
      </Alert>}
      {report.plans.map(plan => <Typography key={plan.variable} variant="body2">
        <code>{plan.variable}</code> = <strong>{plan.value || '(empty)'}</strong> ({plan.source})
        {!plan.available && <strong> — No verified {plan.months}-month price. This term is unavailable.</strong>}
      </Typography>)}
      {report.checkFailed && <Alert severity="warning">Some checks could not be completed. Retry to verify configuration.</Alert>}
      <Button sx={{ alignSelf: 'flex-start' }} onClick={refresh}>{report.checkFailed ? 'Retry' : 'Recheck configuration'}</Button>
    </Stack>
  </Paper>;
}

function Account({ optionsRevision }: { optionsRevision: number }) {
  const { currentUser } = useAuthState();
  const memberId = currentUser.id;
  const name = `${currentUser.firstname} ${currentUser.lastname} (${currentUser.email})`;
  const { data, failed, refresh } = useGiftOptions(undefined, optionsRevision);
  const { hash } = useLocation();
  React.useEffect(() => {
    if (!data || (hash !== '#buy' && hash !== '#redeem')) return;
    const heading = document.getElementById(hash.slice(1));
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView?.({ block: 'start' });
  }, [data, hash]);
  const [revision, updated] = React.useReducer(n => n + 1, 0);
  const [notice, setNotice] = React.useState('');
  function changed(message: string) {
    setNotice(message);
    updated();
  }
  return <Stack spacing={3}>
    {notice && <Alert severity="info" onClose={() => setNotice('')}>{notice}</Alert>}
    {hash === '#buy' && data && !data.canPurchase &&
      <Alert severity="info">Gift purchases are currently unavailable for this account.</Alert>}
    {failed ? <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>
      Could not check gift eligibility or pricing.
    </Alert> : !data ? <LinearProgress aria-label="Checking gift options" /> :
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: data.canPurchase ? 6 : 12 }}>
          <Paper sx={{ p: 2 }}>
            <Typography component="h2" variant="h6" id="redeem" tabIndex={-1} sx={{ scrollMarginTop: '112px' }} gutterBottom>Redeem a gift</Typography>
            <RedeemGift options={data} memberId={memberId} name={name} onRedeemed={gift => changed(creditMessage(gift))} />
          </Paper>
        </Grid>
        {data.canPurchase && <Grid size={{ xs: 12, md: 6 }}>
          <Paper sx={{ p: 2 }}>
            <Typography component="h2" variant="h6" id="buy" tabIndex={-1} sx={{ scrollMarginTop: '112px' }} gutterBottom>Buy a gift</Typography>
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

function MemberGifts({ optionsRevision = 0 }: { optionsRevision?: number }) {
  const { data: enabled, failed, refresh } = useGiftFeature(true);
  if (failed) return <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>Could not load settings.</Alert>;
  if (enabled === undefined) return <LinearProgress aria-label="Loading gift certificates" />;
  if (!enabled) return <Alert severity="info">Gift certificates are unavailable. Contact staff for assistance.</Alert>;
  return <Account optionsRevision={optionsRevision} />;
}

function StaffGifts() {
  const { data, failed, refresh, completedRevision } = useGiftRequest(giftReadiness);
  return <>
    {failed ? <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>
      Could not verify gift certificate configuration.
    </Alert> : data ? <StaffStatus report={data} refresh={refresh} /> :
      <LinearProgress aria-label="Checking gift certificate configuration" />}
    {data?.deploymentEnabled !== false && <MemberGifts optionsRevision={completedRevision} />}
  </>;
}

export default function GiftCertificates() {
  const { canManageBilling } = useCapabilities();
  const checkout = React.useState<Checkout>({ busy: false });
  return <Stack spacing={3} sx={{ maxWidth: 1080, mx: 'auto' }}>
    <Typography component="h1" variant="h4">Gift Certificates</Typography>
    <CheckoutContext.Provider value={checkout}>
      {canManageBilling ? <StaffGifts /> : <MemberGifts />}
    </CheckoutContext.Provider>
  </Stack>;
}
