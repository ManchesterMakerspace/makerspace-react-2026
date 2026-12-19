import * as React from 'react';
import { Alert, Button, CircularProgress, Container, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { listVolunteerReviews, decideVolunteerReview } from 'api/volunteer';
import { VolunteerClaimReview } from 'app/entities/volunteer';
import { apiErrorMessage } from 'ui/common/apiErrors';

export default function VolunteerReviewsPage() {
  const [query, setQuery] = useSearchParams();
  const [claims, setClaims] = React.useState<VolunteerClaimReview[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [revision, setRevision] = React.useState(0);
  const id = query.get('task') || '';
  const claim = claims.find(row => row.id === id);
  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    listVolunteerReviews().then(rows => { if (active) setClaims(rows); })
      .catch(() => { if (active) { setClaims([]); setError('Could not load volunteer claims.'); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  React.useEffect(() => { setReason(''); }, [id]);

  const decide = async (action: string) => {
    if (!claim || busy) return;
    setBusy(true);
    setError('');
    try {
      await decideVolunteerReview(claim, action, reason.trim());
      setNotice(`Decision saved for ${claim.title} (#${claim.number}).`);
      setQuery({});
      setRevision(value => value + 1);
    } catch (e) {
      setError(apiErrorMessage(e?.response?.data, 'Could not save this decision. Refresh the claims and try again.'));
    } finally {
      setBusy(false);
    }
  };

  return <Container maxWidth="sm" disableGutters><Paper sx={{ my: 3, p: { xs: 1.5, sm: 3 }, overflowWrap: "anywhere" }}><Stack spacing={2}>
    <Typography variant="h5" component="h1">Volunteer claim review</Typography>
    {error && <Alert severity="error" action={<Button onClick={() => { setError(''); setRevision(n => n + 1); }}>Refresh</Button>}>{error}</Alert>}
    {notice && <Alert severity="success">{notice}</Alert>}
    {loading ? <Stack direction="row" spacing={1} role="status"><CircularProgress size={20} /><Typography>Loading claims…</Typography></Stack> : <>
      {id && !claim && <Alert severity="info">This claim is no longer available for you to review.</Alert>}
      {claims.length ? <TextField select label="Pending claim" value={claim?.id || ''} disabled={busy}
        onChange={event => { setNotice(''); setQuery({ task: event.target.value }); }}>
        {claims.map(row => <MenuItem value={row.id} key={row.id}>#{row.number} {row.title} — {row.claimant}</MenuItem>)}
      </TextField> : <Typography>No pending claims to review.</Typography>}
      {claim && <>
        <Typography variant="h6" component="h2">{claim.title} (#{claim.number})</Typography>
        <Typography>{claim.description}</Typography>
        <Typography>{claim.claimant || 'Unknown member'} · {claim.credits} volunteer credit(s)</Typography>
        <Typography>Claimed {claim.claimedAt ? new Date(claim.claimedAt).toLocaleString() : 'time unavailable'} · Submitted {claim.submittedAt ? new Date(claim.submittedAt).toLocaleString() : 'time unavailable'}</Typography>
        {claim.shop && <Typography>Shop: {claim.shop}</Typography>}
        {!!claim.tools.length && <Typography>Prerequisite tools: {claim.tools.join(', ')}</Typography>}
        <TextField label="Reason for release or rejection" value={reason} multiline disabled={busy}
          onChange={event => setReason(event.target.value)} />
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap" }}>
          <Button variant="contained" disabled={busy} onClick={() => decide('verify')}>Verify</Button>
          <Button disabled={busy || !reason.trim()} onClick={() => decide('release')}>Release</Button>
          <Button color="error" disabled={busy || !reason.trim()} onClick={() => decide('reject')}>Reject</Button>
        </Stack>
      </>}
    </>}
  </Stack></Paper></Container>;
}
