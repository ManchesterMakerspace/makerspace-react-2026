import * as React from 'react';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, LinearProgress, Pagination, Paper,
  Stack, TextField, Typography,
} from '@mui/material';
import { Capacitor } from '@capacitor/core';
import { DocumentInternalFrame } from 'ui/documents/Document';
import { Link } from 'react-router-dom';
import { Certificate, GiftFilters, listGifts, pageSize, refundGift, denyRefund, downloadGift } from 'api/giftCertificates';
import { buildReceiptUrl } from 'ui/checkout/Receipt';
import { useConfirmation } from 'ui/common/ConfirmDialog';
import { timeToDateAndTime } from 'ui/utils/timeToDate';
import { useGiftRequest } from './hooks';
import { creditStatus, term } from './RedeemGift';

export const statusText: Record<Certificate['status'], string> = {
  pending: 'Payment pending. Wait for settlement before downloading.',
  failed: 'Payment failed. Confirm the outcome before trying again.',
  outstanding: 'Available',
  review: 'Frozen for payment review. Contact staff before trying again.',
  refund_requested: 'Frozen for refund review',
  refunding: 'Frozen while refund is processing',
  refunded: 'Refunded',
  redeemed: 'Redeemed',
};

const countLabels: Record<Certificate['status'], string> = {
  pending: 'pending',
  failed: 'failed',
  review: 'under payment review',
  outstanding: 'available',
  redeemed: 'redeemed',
  refund_requested: 'refund requested',
  refunding: 'being refunded',
  refunded: 'refunded',
};

function purchaseSummary({ total, statusCounts }: Awaited<ReturnType<typeof listGifts>>) {
  const counts = Object.entries(countLabels)
    .filter(([status]) => statusCounts?.[status] > 0)
    .map(([status, label]) => `${statusCounts[status]} ${label}`);
  return `${total} total` + (counts.length ? ': ' + counts.join(', ') : '');
}

export const amount = (gift: Pick<Certificate, 'amountCents' | 'currency'>) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: gift.currency }).format(gift.amountCents / 100);

function GiftInvoice({ gift, admin }: { gift: Certificate; admin: boolean }) {
  const [open, setOpen] = React.useState(false);
  const title = 'Invoice ' + gift.invoiceId;
  if (!gift.transactionId) return <Typography>{title}</Typography>;
  const src = buildReceiptUrl(gift.invoiceId, admin);
  if (!Capacitor.isNativePlatform()) {
    return <Typography><a href={src} target="_blank" rel="noopener noreferrer">{title}</a></Typography>;
  }
  return <>
    <Button onClick={() => setOpen(true)}>{title}</Button>
    {open && <Dialog open fullWidth onClose={() => setOpen(false)} aria-label={title}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent><DocumentInternalFrame id="gift-invoice" src={src} style={{ height: '60vh' }} /></DialogContent>
      <DialogActions><Button onClick={() => setOpen(false)}>Close</Button></DialogActions>
    </Dialog>}
  </>;
}

function GiftActions({ gift, admin, updated }: { gift: Certificate; admin: boolean; updated: (message: string) => void }) {
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const confirm = useConfirmation();
  const refundLabel = admin ? 'Refund in full' : 'Request refund';

  async function act(action: 'download' | 'refund' | 'deny') {
    const deny = action === 'deny';
    const title = deny ? 'Deny refund' : refundLabel;
    const effect = deny ? 'This will restore use if payment is still valid.' :
      admin ? 'This freezes the certificate and starts a full refund.' : 'This freezes the certificate immediately while staff review your request.';
    if (action !== 'download' && !await confirm(
      `${title} for certificate #${gift.id} (${amount(gift)})? ${effect}`, title, 'Confirm')) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'download') {
        await downloadGift(gift.id);
      } else {
        if (deny) await denyRefund(gift.id, reason.trim());
        else await refundGift(gift.transactionId, admin);
        updated(`Certificate #${gift.id}. ${deny ? 'Refund denied.' : 'Refund submitted. Check the updated status.'}`);
      }
    } catch {
      setError('Could not confirm the action. Refresh the list and check the status before trying again.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    {busy && <LinearProgress aria-label="Updating certificate" />}
    {error && <Alert severity="error">{error}</Alert>}
    {!admin && gift.canDownload && <Button disabled={busy} variant="contained" onClick={() => act('download')}>Download PDF</Button>}
    {gift.transactionId && (admin ? gift.canRefund : gift.canRequestRefund) &&
      <Button color="error" disabled={busy} variant="outlined" onClick={() => act('refund')}>{refundLabel}</Button>}
    {admin && gift.canDenyRefund && <>
      <TextField label="Reason for denial" required multiline value={reason} disabled={busy} onChange={e => setReason(e.target.value)} />
      <Button disabled={busy || !reason.trim()} variant="outlined" onClick={() => act('deny')}>Deny refund</Button>
    </>}
  </>;
}

const fields = { index: 'Certificate number', purchaserId: 'Purchaser ID', memberId: 'Recipient ID', from: 'From', to: 'To' };
function Filters({ initial, onChange }: { initial: GiftFilters; onChange: (filters: GiftFilters) => void }) {
  const [values, setValues] = React.useState(initial);
  const invalidDates = values.from && values.to && values.from > values.to;
  const invalidIndex = !!values.index && !/^[0-9]{1,13}$/.test(values.index);
  const invalidId = (key: string) => ['memberId', 'purchaserId'].includes(key) && values[key] && !/^[a-f0-9]{24}$/i.test(values[key]);
  const input = (key: string) => ({
    value: values[key] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValues({ ...values, [key]: e.target.value.trim() }),
  });
  return <Grid component="form" container spacing={2} onSubmit={event => {
    event.preventDefault();
    if (!invalidIndex && !invalidDates && !invalidId('memberId') && !invalidId('purchaserId')) onChange(values);
  }}>
    <Grid size={{ xs: 12, sm: 6, md: 4 }}>
      <TextField fullWidth select label="Status" slotProps={{ select: { native: true } }}
        helperText={values.status === 'outstanding' ? 'Includes frozen certificates.' : undefined} {...input('status')}>
        <option value="outstanding">Paid, unredeemed</option>
        <option value="all">All statuses</option>
        <option value="pending">Payment pending</option>
        <option value="failed">Failed</option>
        <option value="review">Payment review</option>
        <option value="refund_requested">Refund requested</option>
        <option value="refunding">Refunding</option>
        <option value="refunded">Refunded</option>
        <option value="redeemed">Redeemed</option>
      </TextField>
    </Grid>
    {Object.entries(fields).map(([key, label]) => {
      const date = key === 'from' || key === 'to';
      const error = key === 'to' && invalidDates ? 'Choose an end date on or after the start.' :
        key === 'index' && invalidIndex ? 'Enter the public number, never the 14-digit code.' :
        invalidId(key) ? 'Enter the 24-character ID from the member profile URL.' : '';
      return <Grid key={key} size={{ xs: 12, sm: 6, md: 4 }}>
        <TextField fullWidth label={label} type={date ? 'date' : 'text'} {...input(key)}
          error={!!error} helperText={error} slotProps={{ inputLabel: { shrink: true } }} />
      </Grid>;
    })}
    <Grid size={12}><Button type="submit" variant="contained">Apply filters</Button></Grid>
  </Grid>;
}

export default function GiftHistory({ admin = false }: { admin?: boolean }) {
  const [page, setPage] = React.useState(1);
  const [filters, setFilters] = React.useState<GiftFilters>(admin ? { status: 'outstanding' } : undefined);
  const { data, failed, refresh } = useGiftRequest(React.useCallback(() => listGifts(page, filters), [page, filters]));
  const [notice, setNotice] = React.useState('');
  function updated(message: string) {
    setNotice(message);
    setPage(1);
    refresh();
  }

  return <Stack spacing={2}>
    <Typography component="h2" variant="h6">{admin ? 'Gift Certificates' : 'My purchases'}</Typography>
    {admin ? <Filters initial={filters} onChange={value => {
      setFilters({ ...value });
      setPage(1);
    }} /> : <Typography variant="body2">Keep every PDF private. Anyone with the code can redeem it. Reprints use the same code.</Typography>}
    {notice && <Alert severity="info" onClose={() => setNotice('')}>{notice}</Alert>}
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: 'center' }}>
      {data && <Typography role="status">{admin
        ? `${data.total} total` + (data.available != null ? ` · ${data.available} available` : '')
        : purchaseSummary(data)}</Typography>}
      <Button variant="outlined" sx={{ flexShrink: 0 }} onClick={refresh} disabled={!data && !failed}>{failed ? 'Retry' : 'Refresh purchases'}</Button>
    </Stack>
    {failed ? <Alert severity="error">Could not load certificates. Check your connection and retry.</Alert> :
      !data ? <LinearProgress aria-label="Loading certificates" /> : !data.gifts.length ?
        <Typography>No certificates found.</Typography> : <>
          <Grid container spacing={2}>
            {data.gifts.map(gift => <Grid size={{ xs: 12, md: 6 }} key={gift.id}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Stack spacing={1.5}>
                  <Typography variant="h6" component="h3">#{gift.id} · {term(gift.months)} · {amount(gift)}</Typography>
                  <Typography sx={{ fontWeight: 'bold',
                    color: !admin && ['pending', 'failed', 'review'].includes(gift.status) ? 'error.main' : 'text.primary' }}>
                    {statusText[gift.status]}
                  </Typography>
                  {admin && gift.reviewReason && <Alert severity="warning">{gift.reviewReason}</Alert>}
                  {gift.applicationState && <Typography>{creditStatus[gift.applicationState]}</Typography>}
                  <Typography variant="body2">
                    {gift.purchasedAt ? 'Purchased ' : 'Created '}{timeToDateAndTime(gift.purchasedAt || gift.createdAt)}
                    {gift.redeemedAt && ' · Redeemed ' + timeToDateAndTime(gift.redeemedAt)}
                  </Typography>
                  {admin && gift.purchaserId && <Typography>Purchaser <Link to={`/members/${gift.purchaserId}`}>{gift.purchaserName || gift.purchaserId}</Link></Typography>}
                  {admin && gift.memberId && <Typography>Recipient <Link to={`/members/${gift.memberId}/transactions`}>{gift.memberName || gift.memberId} · Payment History</Link></Typography>}
                  <GiftInvoice gift={gift} admin={admin} />
                  <GiftActions gift={gift} admin={admin} updated={updated} />
                </Stack>
              </Paper>
            </Grid>)}
          </Grid>
          {data.total > pageSize && <Pagination count={Math.ceil(data.total / pageSize)} page={page}
            siblingCount={0} onChange={(_, value) => setPage(value)} />}
        </>}
  </Stack>;
}
