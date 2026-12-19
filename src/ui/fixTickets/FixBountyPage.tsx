import * as React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, CircularProgress, Link, Paper, Stack, Typography } from '@mui/material';
import { fixRequest } from 'api/fixTickets';
import type { VolunteerTask } from 'app/entities/volunteer';
import { VOLUNTEER_CREDIT_TIMING_MESSAGE, VOLUNTEER_REVIEW_MESSAGE } from 'ui/volunteer/volunteerMessages';
type TaskDetail = VolunteerTask & {
  capabilities: { canClaim: boolean; canSubmitCompletion: boolean };
  ticket_id?: string;
  credit_value?: number;
};

export default function FixBountyPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [task, setTask] = React.useState<TaskDetail>();
  const [loading, setLoading] = React.useState(true);
  const [reload, setReload] = React.useState(0);
  const [error, setError] = React.useState(''); const [busy, setBusy] = React.useState(false);
  const [success, setSuccess] = React.useState<{ id: string; message: string }>();
  const successNotice = success?.id === id ? success?.message : undefined;
  const currentId = React.useRef(id);
  React.useEffect(() => {
    currentId.current = id;
    let active = true; setLoading(true); setTask(undefined); setError('');
    fixRequest<TaskDetail>(`/api/volunteer/tasks/${id}/detail`)
      .then(t => { if (active) setTask(t); })
      .catch(e => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; currentId.current = undefined; };
  }, [id, reload]);
  const act = async (action: 'claim' | 'complete') => {
    if (busy || loading || !task) return;
    setBusy(true); setError(''); setSuccess(undefined);
    try {
      const saved = await fixRequest<VolunteerTask>(`/api/volunteer/tasks/${id}/${action}`, {});
      if (currentId.current !== id) return;
      const target = saved.id || id;
      setSuccess({ id: target, message: action === 'claim'
        ? 'Task claimed. When you finish the work, submit completion for verification.'
        : 'Completion submitted for verification.' });
      setTask(undefined); setLoading(true);
      // Multi-use claims create a child. Completion belongs to that claim.
      if (target !== id) navigate(`/volunteer/tasks/${encodeURIComponent(target)}`, { replace: true });
      else setReload(n => n + 1);
    } catch (e: any) {
      if (currentId.current === id) setError(e.message);
    } finally { setBusy(false); }
  };
  const ticketId = task?.ticketId || task?.ticket_id;
  return <Paper sx={{ p: { xs: 1.5, sm: 3 }, my: 3, maxWidth: 900, mx: 'auto', overflowWrap: 'anywhere' }}>
    {(successNotice || task?.status === 'pending') && <Alert severity={successNotice ? 'success' : 'info'} role='status' sx={{ mb: 2 }}>
      {successNotice && <Typography>{successNotice}</Typography>}
      <Typography sx={{ mt: successNotice ? 1 : 0 }}>{VOLUNTEER_CREDIT_TIMING_MESSAGE}</Typography>
      <Typography sx={{ mt: 1 }}>{VOLUNTEER_REVIEW_MESSAGE}</Typography>
    </Alert>}
    {error && <Alert severity="error">{error}</Alert>}{loading ? <CircularProgress aria-label="Loading bounty" /> : !task ? <Button onClick={() => setReload(n => n + 1)}>Retry loading bounty</Button> : <Stack spacing={2}>
    <Typography component="h1" variant="h4">{task.title}</Typography><Typography sx={{ whiteSpace: 'pre-wrap' }}>{task.description}</Typography>
    <Typography>{task.status} · {task.creditValue ?? task.credit_value} volunteer points</Typography>
    {!!task.affectedToolNames?.length && <Typography>Affected tools: {task.affectedToolNames.join(', ')}</Typography>}
    {!!task.prerequisiteToolNames?.length && <Typography>Required checkouts: {task.prerequisiteToolNames.join(', ')}</Typography>}
    {ticketId && <Link href={`/fix-tickets/${ticketId}`}>View source ticket</Link>}
    {task.capabilities?.canClaim && <>
      {ticketId && <Typography>Claiming adds you as a ticket assignee with permission to add notes and update its status.</Typography>}
      <Button disabled={busy} variant="contained" onClick={() => act('claim')}>Claim bounty</Button>
    </>}
    {task.capabilities?.canSubmitCompletion && <Button disabled={busy} variant="contained" onClick={() => act('complete')}>Submit completion for verification</Button>}
  </Stack>}</Paper>;
}
