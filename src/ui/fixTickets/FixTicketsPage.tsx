import * as React from 'react';
import { Link as RouterLink, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Alert, Autocomplete, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControl, FormControlLabel, FormLabel, Link, MenuItem, Paper,
  Radio, RadioGroup, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TablePagination, TableSortLabel, TextField, Typography } from '@mui/material';
import { activeStatuses, categories, confirmations, FixCatalog, FixPerson, FixTicket, fixLabel, fixRequest, statuses, invalidFixName, fixNameHint, ToolOutageResult } from 'api/fixTickets';
import { photoOnlyPendingOrFailed, TicketAttachments, TicketPhotoPicker, useTicketPhotos } from './TicketPhotos';
import AffectedReservations from './AffectedReservations';
import AffectedToolsField, { affectedToolOptions } from 'ui/volunteer/AffectedToolsField';
import ToolAvailability, { toolAvailabilityLabel } from 'ui/common/ToolAvailability';
import generateUUID from 'ui/utils/generateUUID';

const base = '/api/fix_tickets';
const date = (value: string) => new Date(value).toLocaleString();
const fieldsSx = { display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))' }, gap: 2 };
const SelectField: React.FC<{ label: string; value: string; options: { id: string; name: string; outOfService?: boolean }[]; onChange: (v: string) => void; all?: string }> = p =>
  <TextField select fullWidth label={p.label} value={p.value} onChange={e => p.onChange(e.target.value)}>
    {p.all !== undefined && <MenuItem value="">{p.all}</MenuItem>}
    {p.options.map(o => <MenuItem key={o.id} value={o.id}>{toolAvailabilityLabel(o)}</MenuItem>)}
  </TextField>;
const opts = (values: string[]) => values.map(v => ({ id: v, name: fixLabel(v) }));

export default function FixTicketsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useSearchParams();
  const reportShortcut = location.pathname === '/fix-tickets-report';
  const [catalog, setCatalog] = React.useState<FixCatalog>();
  const [loadedTicket, setTicket] = React.useState<FixTicket>();
  const ticket = loadedTicket?.id === id ? loadedTicket : undefined;
  const [catalogLoading, setCatalogLoading] = React.useState(true);
  const [catalogError, setCatalogError] = React.useState('');
  const [catalogRetry, setCatalogRetry] = React.useState(0);
  const [rows, setRows] = React.useState<FixTicket[]>([]);
  const [total, setTotal] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [error, setError] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [photoWarning, setPhotoWarning] = React.useState('');
  const [outageReview, setOutageReview] = React.useState<{ ticketId: string; reservations: ToolOutageResult['affectedReservations'] }>();
  const [refresh, setRefresh] = React.useState(0);
  const [create, setCreate] = React.useState(reportShortcut || query.get('new') === 'true');
  const [action, setAction] = React.useState('');
  const attachments = useTicketPhotos(action === 'notes' || action === 'status');
  const [form, setForm] = React.useState<Record<string, any>>({});
  const [people, setPeople] = React.useState<FixPerson[]>([]);
  const [peopleSearch, setPeopleSearch] = React.useState('');
  const [selectedPeople, setSelectedPeople] = React.useState<FixPerson[]>([]);
  const [revealed, setRevealed] = React.useState('');
  React.useEffect(() => {
    setCreate(reportShortcut || query.get('new') === 'true');
  }, [reportShortcut, query]);
  const mode = query.get('mode') || 'all';
  const sort = query.get('sort') || 'priority';
  const direction = query.get('direction') === 'desc' ? 'desc' : 'asc';
  const changeSort = (field: string) => {
    const next = new URLSearchParams(query);
    next.set('sort', field); next.set('direction', sort === field && direction === 'asc' ? 'desc' : 'asc');
    next.set('page', '0'); setQuery(next);
  };
  const page = Number(query.get('page') || 0);
  const size = Number(query.get('page_size') || 25);
  const selectedStatuses = query.has('statuses') ? query.get('statuses')!.split(',').filter(Boolean) : activeStatuses;
  const selectedShop = query.get('shop_id') || '';
  const filterTools = (catalog?.tools || []).filter(tool => !selectedShop || tool.shopId === selectedShop)
    .map(tool => selectedShop ? tool : { ...tool, name: `${catalog?.shops.find(shop => shop.id === tool.shopId)?.name || 'No shop'} / ${tool.name}` });
  const changeQuery = (key: string, value: string) => {
    const next = new URLSearchParams(query); value ? next.set(key, value) : next.delete(key);
    if (key === 'shop_id') next.delete('tool_id');
    if (key !== 'page') next.set('page', '0');
    setQuery(next);
  };
  React.useEffect(() => {
    // Clear navigation feedback without clearing a mutation's subsequent refresh.
    setMessage('');
    setOutageReview(undefined);
    setPhotoWarning('');
  }, [id, query.toString()]);
  React.useEffect(() => {
    // Consume the report confirmation once so browser history cannot replay it.
    if (!location.state?.ticketMessage) return;
    setMessage(location.state.ticketMessage);
    setPhotoWarning(location.state.photoWarning || '');
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [location.state]);
  React.useEffect(() => {
    const controller = new AbortController();
    setCatalogLoading(true); setCatalogError(''); setCatalog(undefined);
    fixRequest<FixCatalog>(`${base}/catalog`, undefined, 'GET', controller.signal)
      .then(data => { if (!controller.signal.aborted) setCatalog(data); })
      .catch(e => { if (!controller.signal.aborted) setCatalogError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setCatalogLoading(false); });
    return () => controller.abort();
  }, [refresh, catalogRetry]);
  React.useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true); setLoadFailed(false); setError(''); setRevealed('');
    setTicket(undefined); setAction('');
    const q = new URLSearchParams(query); q.delete('new'); q.delete('statuses');
    q.set('mode', mode); selectedStatuses.forEach(s => q.append('statuses[]', s));
    fixRequest<FixTicket | { tickets: FixTicket[]; total: number }>(id ? `${base}/${id}` : `${base}?${q}`, undefined, 'GET', controller.signal)
      .then(data => {
        if (cancelled) return;
        if (id) setTicket(data as FixTicket); else { setRows((data as any).tickets); setTotal((data as any).total); setTicket(undefined); }
      }).catch(e => { if (!cancelled) { setError(e.message); setLoadFailed(true); } }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [id, query.toString(), refresh]);
  React.useEffect(() => {
    // Poll only the open ticket. Leave the form and its revision alone while editing.
    if (action || create || busy || !ticket?.events?.some(e => e.photos?.some(p => p.status === 'pending'))) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const updated = await fixRequest<FixTicket>(`${base}/${ticket.id}`, undefined, 'GET', controller.signal);
        if (!controller.signal.aborted) setTicket(updated);
      } catch {
        if (!controller.signal.aborted) timer = setTimeout(poll, 10000);
      }
    };
    timer = setTimeout(poll, 5000);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [ticket, action, create, busy]);
  React.useEffect(() => {
    if (action !== 'assignments' || !id) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => fixRequest<FixPerson[]>(`${base}/${id}/assignee_options?search=${encodeURIComponent(peopleSearch)}`, undefined, 'GET', controller.signal)
      .then(data => { if (!cancelled) setPeople(data); }).catch(e => { if (!cancelled) setError(e.message); }), 200);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); };
  }, [action, peopleSearch, id]);
  const mutate = async (path: string, body: Record<string, unknown>, method = 'POST') => {
    setBusy(true); setError(''); setMessage(''); setPhotoWarning('');
    try {
      let warning = '';
      if ((action === 'notes' || action === 'status') && attachments.photos.length) {
        const staged = await attachments.upload();
        if (!staged.ids.length && !form.note?.trim() &&
          (action === 'notes' || (form.status === ticket?.status && form.confirmation === ticket?.confirmation))) {
          setError('Nothing was saved. Choose photos again or write a note.');
          return;
        }
        if (staged.ids.length) body = { ...body, photo_ids: staged.ids, submission_key: form.submission_key };
        warning = staged.warning;
      }
      const result = await fixRequest<any>(path, body, method);
      setPhotoWarning(warning);
      if (action === 'outage' && id) setOutageReview({ ticketId: id, reservations: result.affectedReservations || [] });
      if (action === 'reveal') setRevealed(result.name);
      else { setRefresh(n => n + 1); setMessage(result.affectedCount !== undefined ? `Tool availability updated. ${result.affectedCount} existing reservations need review.` : 'Saved.'); }
      setAction('');
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };
  const openAction = (name: string) => {
    setError(''); setAction(name); setRevealed('');
    setSelectedPeople(ticket?.assignees || []);
    setForm(name === 'edit' && ticket ? { title: ticket.title, description: ticket.description, category: ticket.category,
      shop_id: ticket.shopId || '', tool_id: ticket.toolId || '', uncatalogued_tool: ticket.uncataloguedTool || '',
      public_read_only: ticket.publicReadOnly, announce_to_slack: ticket.announceToSlack, announcement_note: ticket.announcementNote } :
      name === 'notes' ? { note: '', submission_key: generateUUID() } :
      name === 'status' ? { submission_key: generateUUID(), status: ticket && activeStatuses.includes(ticket.status) ? ticket.status : 'open', confirmation: ticket?.confirmation, note: '', nominate_reward: false } :
      name === 'bounty' ? { title: ticket?.title, description: '', credit_value: 1,
        affected_tool_ids: affectedToolOptions(catalog?.tools || [], ticket?.shopId)
          .filter(tool => tool.id === ticket?.toolId && !ticket?.toolHidden).map(tool => tool.id),
      } : { note: '' });
  };
  const set = (key: string, value: any) => setForm(f => ({ ...f, [key]: value }));
  const statusNoteRequired = action === 'status' && !!ticket && (
    (form.status !== ticket.status && (['resolved', 'rejected'].includes(form.status) || !activeStatuses.includes(ticket.status))) ||
    (form.confirmation === 'could_not_confirm' && ticket.confirmation !== 'could_not_confirm')
  );
  const noteInvalid = Array.from((form.note || '').replace(/\s/gu, '')).length < 2 || Array.from((form.note || '').trim()).length > 10000;
  const hasPhotos = attachments.photos.length > 0;
  const needsNoteRole = ticket?.capabilities.requiresNoteRole && (action === 'notes' ||
    (action === 'status' && (statusNoteRequired || form.note?.trim() || hasPhotos)));
  const needsText = (action === 'notes' && !hasPhotos) || statusNoteRequired ||
    ((action === 'notes' || action === 'status') && form.note?.trim());
  const actionInvalid = (needsText && noteInvalid) ||
    (needsNoteRole && !['assignee', 'reporter'].includes(form.respond_as)) ||
    (action === 'bounty' && (!form.title?.trim() || !form.description?.trim() || !Number.isFinite(form.credit_value) || form.credit_value < 0.5 || form.credit_value > (catalog?.bountyMaxCredit ?? 2) || !Number.isInteger(form.credit_value * 2))) ||
    (action === 'edit' && (!form.title?.trim() || form.title.length > 150 || !form.description?.trim() || invalidFixName(form.title) || invalidFixName(form.uncatalogued_tool)));
  const submitAction = () => {
    if (!ticket || busy || actionInvalid) return;
    const path = `${base}/${ticket.id}`;
    if (action === 'notes' || action === 'status') {
      const { submission_key, note, ...fields } = form;
      const body = note?.trim() ? { ...fields, note } : fields;
      return action === 'notes' ? mutate(`${path}/notes`, body) : mutate(path, { ...body, revision: ticket.revision }, 'PATCH');
    }
    if (action === 'edit') return mutate(path, { ...form, revision: ticket.revision }, 'PATCH');
    if (action === 'assignments') return mutate(`${path}/assignments`, { member_ids: selectedPeople.map(p => p.id) });
    if (action === 'reveal') return mutate(`${path}/reveal`, { acknowledged: true });
    if (action === 'unassign') return mutate(`${path}/assignments`, { unassign_self: true });
    if (action === 'outage') return mutate(`${path}/outage`, { out_of_service: !ticket.outOfService });
    return mutate(`${path}/${action}`, action === 'withdraw' ? {} : form);
  };
  const privacy = <Alert severity="info">{ticket?.reporter ? 'The submitter chose to show their identity on this ticket.' : 'Reporter identity is hidden unless an admin explicitly reveals it.'} Text you write may identify you.
    {catalog ? (catalog.centralSlackEnabled && ' Full notes are also shared in the central tickets Slack channel.') : ' Full notes may also be shared in the central tickets Slack channel.'}</Alert>;
  return <Box sx={{ py: 3, maxWidth: 1400, mx: 'auto', overflowWrap: 'anywhere' }}>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: "space-between", mb: 2 }}>
      <Typography variant="h4" component="h1">{id ? 'Fix ticket' : 'Fix tickets'}</Typography>
      <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap" }}>
        {id && <Button component={RouterLink as React.ElementType} to={`/fix-tickets?${query}`}>All tickets</Button>}
        <Button variant="contained" disabled={catalogLoading || !catalog?.canCreate || busy} onClick={() => setCreate(true)}>Report a problem</Button>
      </Stack>
    </Stack>
    {catalog && <Typography color="text.secondary" sx={{ mb: 2 }}>{catalog.openCount} open reports · {catalog.openLimit === null ? 'No ticket cap' : `Limit ${catalog.openLimit}`}</Typography>}
    {catalog && !catalog.canCreate && <Alert severity="info" sx={{ mb: 2 }}>{catalog.creationUnavailableReason || 'Reporting is currently unavailable for this membership.'}</Alert>}
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {catalogLoading && <Typography role="status" sx={{ mb: 2 }}>Loading ticket options…</Typography>}
    {catalogError && <Alert severity="error" sx={{ mb: 2 }} action={<Button onClick={() => setCatalogRetry(n => n + 1)}>Retry ticket options</Button>}>Ticket options could not be loaded: {catalogError}</Alert>}
    {message && <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert>}
    {photoWarning && <Alert severity="warning" sx={{ mb: 2 }}>{photoWarning} Use Add note on the ticket to resubmit the failed photos.</Alert>}
    {outageReview && outageReview.ticketId === id && !!outageReview.reservations.length && <Box sx={{ mb: 2 }}>
      <Typography variant="h6" component="h2">Affected reservations</Typography>
      <AffectedReservations reservations={outageReview.reservations} />
    </Box>}
    {loading ? <CircularProgress aria-label="Loading tickets" /> : loadFailed ? <Button onClick={() => setRefresh(n => n + 1)}>Retry loading tickets</Button> : !id ? <>
      <Paper sx={{ p: 2, mb: 2 }}><Box sx={fieldsSx}>
        <SelectField label="List" value={mode} onChange={v => changeQuery('mode', v)} options={[
          { id: 'all', name: 'Default View' },
          { id: 'mine', name: 'My reports' }, { id: 'assigned', name: 'Assigned to me' }, { id: 'queue', name: 'Repair queue' }, { id: 'public', name: 'Public tickets' }]} />
        <SelectField label="Shop" value={query.get('shop_id') || ''} all="All shops" onChange={v => changeQuery('shop_id', v)} options={[{ id: 'none', name: 'No shop' }, ...(catalog?.shops || [])]} />
        <SelectField label="Priority" value={query.get('priority') || ''} all="All priorities" onChange={v => changeQuery('priority', v)} options={[{ id: 'none', name: 'Unprioritized' }, ...Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1), name: String(i + 1) }))]} />
        <Autocomplete multiple options={statuses} value={selectedStatuses} getOptionLabel={fixLabel}
          onChange={(_, v) => changeQuery('statuses', (v.length ? v : statuses).join(','))} renderInput={p => <TextField {...p} label="Statuses (clear for all)" />} />
        <SelectField label="Category" value={query.get('category') || ''} all="All categories" onChange={v => changeQuery('category', v)} options={opts(categories)} />
        <SelectField label="Confirmation" value={query.get('confirmation') || ''} all="All confirmations" onChange={v => changeQuery('confirmation', v)} options={opts(confirmations)} />
        <SelectField label="Tool" value={query.get('tool_id') || ''} all="All tools" onChange={v => changeQuery('tool_id', v)} options={filterTools} />
        <SelectField label="Assignee" value={query.get('assignee_id') || ''} all="All assignees" onChange={v => changeQuery('assignee_id', v)} options={catalog?.assignees || []} />
      </Box></Paper>
      <TableContainer component={Paper} role="region" aria-label="Fix tickets list" tabIndex={0}><Table size="small" aria-label="Fix tickets" sx={{ minWidth: 850, overflowWrap: 'normal' }}>
        <TableHead><TableRow>{[['Ticket', ''], ['Priority', 'priority'], ['Status', ''], ['Shop / tool', ''], ['Created', 'created_at'], ['Last update', 'updated_at']].map(([label, field]) =>
          <TableCell key={label} sortDirection={field === sort ? direction : false}>{field ? <TableSortLabel active={field === sort} direction={field === sort ? direction : 'asc'} onClick={() => changeSort(field)}>{label}</TableSortLabel> : label}</TableCell>)}</TableRow></TableHead>
        <TableBody>{rows.map(t => <TableRow key={t.id}><TableCell><Link component={RouterLink as React.ElementType} to={`/fix-tickets/${t.id}?${query}`}>{t.title}</Link></TableCell>
          <TableCell>{t.priority ?? '—'}</TableCell><TableCell>{fixLabel(t.status)}</TableCell>
          <TableCell>{t.shopName || 'No shop'} / {t.toolName || t.uncataloguedTool || '—'} <ToolAvailability outOfService={t.outOfService} /></TableCell>
          <TableCell>{date(t.createdAt)}</TableCell><TableCell>{date(t.updatedAt)}</TableCell></TableRow>)}</TableBody>
      </Table>{!rows.length && <Typography sx={{ p: 3 }}>No tickets match these filters.</Typography>}</TableContainer>
      <TablePagination component="div" count={total} page={page} rowsPerPage={size} rowsPerPageOptions={[10, 25, 50]}
        onPageChange={(_, p) => changeQuery('page', String(p))} onRowsPerPageChange={e => changeQuery('page_size', e.target.value)} />
    </> : ticket && <Stack spacing={2}>
      <Paper sx={{ p: 3 }}>
        <Typography variant="h5" component="h2">#{ticket.id}: {ticket.title}</Typography>
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap", my: 2 }}>
          <Chip label={fixLabel(ticket.status)} /><Chip variant="outlined" label={fixLabel(ticket.confirmation)} />
          <Chip variant="outlined" label={`Priority ${ticket.priority ?? 'unspecified'}`} />
          <Chip label={ticket.publicReadOnly ? 'Public (read-only)' : 'Private'} /><ToolAvailability outOfService={ticket.outOfService} />{ticket.toolHidden && <Chip label="Hidden" />}
        </Stack>
        <Typography sx={{ whiteSpace: 'pre-wrap' }}>{ticket.description}</Typography>
        <TicketAttachments ticketId={ticket.id} event={ticket.events?.find(e => e.kind === 'created')} />
        <Typography sx={{ mt: 2 }}>{ticket.shopName || 'No shop'} / {ticket.toolName || ticket.uncataloguedTool || 'No tool specified'}</Typography>
        <Typography color="text.secondary">Created {date(ticket.createdAt)} · Last update {date(ticket.updatedAt)}</Typography>
        {ticket.reporter && <Typography>Submitter: {ticket.reporter.name}</Typography>}
        {!activeStatuses.includes(ticket.status) && ticket.closedBy && <Typography>Closed by {ticket.closedBy.name}</Typography>}
        <Typography>Assignees: {ticket.assignees.map(p => p.name).join(', ') || 'Unassigned'}</Typography>
        {ticket.iBrokeIt && <Typography>Reporter indicated: I broke it</Typography>}
        {ticket.iCanFixIt && <Typography>Reporter indicated: I can fix it!</Typography>}
        {ticket.bountyUrl && <Link href={ticket.bountyUrl}>View volunteer bounty</Link>}
        {ticket.rewardStatus && <Typography>Reporter reward: {ticket.rewardStatus}</Typography>}
        {ticket.capabilities.publicLocked && <Alert severity="info">This ticket stays public while the linked bounty is active.</Alert>}
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap", mt: 2 }}>
          {ticket.capabilities.canAddNote && <Button variant="contained" onClick={() => openAction('notes')}>Add note</Button>}
          {ticket.capabilities.canChangeStatus && <Button onClick={() => openAction('status')}>Change status</Button>}
          {ticket.capabilities.canManage && <><Button disabled={!catalog || catalogLoading} onClick={() => openAction('edit')}>Edit ticket</Button><Button onClick={() => openAction('assignments')}>Assignees</Button></>}
          {ticket.capabilities.canUnassign && <Button onClick={() => openAction('unassign')}>Unassign myself</Button>}
          {ticket.capabilities.canWithdraw && <Button color="error" onClick={() => openAction('withdraw')}>Withdraw</Button>}
          {ticket.capabilities.canCreateBounty && <Button disabled={!catalog || catalogLoading} onClick={() => openAction('bounty')}>Make this a bounty</Button>}
          {ticket.capabilities.canManage && ticket.toolId && <Button onClick={() => openAction('outage')}>{ticket.outOfService ? 'Restore service' : 'Mark out of service'}</Button>}
          {ticket.capabilities.canReveal && <Button onClick={() => openAction('reveal')}>Reveal reporter</Button>}
          {ticket.capabilities.canReviewReward && <><Button disabled={busy} onClick={() => mutate(`${base}/${id}/reward`, { decision: 'approve' })}>Approve reporter point</Button><Button disabled={busy} onClick={() => mutate(`${base}/${id}/reward`, { decision: 'reject' })}>Reject reporter point</Button></>}
          {ticket.deliveryFailed && <Button disabled={busy} onClick={() => mutate(`${base}/${id}/retry_delivery`, {})}>Retry notifications</Button>}
        </Stack>
        {revealed && <Alert severity="warning" sx={{ mt: 2 }}>Reporter: {revealed}</Alert>}
      </Paper>
      {privacy}
      <Typography variant="h6" component="h2">History and notes</Typography>
      {ticket.events?.map(e => photoOnlyPendingOrFailed(e)
        ? <TicketAttachments key={e.id} ticketId={ticket.id} event={e} />
        : <Paper key={e.id} sx={{ p: 2 }}>
        <Typography variant="subtitle2">
          {e.actor}{e.kind === 'slack_photo' ? ` added ${e.photos?.length === 1 ? 'a photo' : 'photos'} from Slack` : ''} · {date(e.createdAt)}
          {e.kind !== 'slack_photo' && ` · ${fixLabel(e.kind)}`}
        </Typography>
        {e.note && <Typography sx={{ whiteSpace: 'pre-wrap' }}>{e.note}</Typography>}
        {e.kind !== 'created' && <TicketAttachments ticketId={ticket.id} event={e} />}
        {Object.entries(e.changes).map(([key, value]) => <Typography key={key} variant="body2">{fixLabel(key)}: {JSON.stringify(value)}</Typography>)}
      </Paper>)}
    </Stack>}
    <Dialog open={!!action && !!ticket} onClose={() => !busy && setAction('')} fullWidth maxWidth="sm">
      <DialogTitle>{action === 'notes' ? 'Add note' : action === 'status' ? 'Change status' : fixLabel(action)}</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }} inert={busy}>
        {needsNoteRole && <FormControl required><FormLabel id="note-role-label">Respond as:</FormLabel>
          <RadioGroup aria-labelledby="note-role-label" value={form.respond_as || ''} onChange={e => set('respond_as', e.target.value)}>
            <FormControlLabel value="assignee" control={<Radio />} label="Assignee" />
            <FormControlLabel value="reporter" control={<Radio />} label="Reporter" />
          </RadioGroup><Typography variant="caption">Assignee responses show your name. Reporter responses keep your identity hidden.</Typography>
        </FormControl>}
        {error && <Alert severity="error">{error}</Alert>}
        {action === 'notes' && <>{privacy}<TextField required={!hasPhotos} label="Note" multiline minRows={4} value={form.note || ''} helperText="Add a photo or write a note. Notes need at least 2 non-whitespace characters and at most 10,000 characters." onChange={e => set('note', e.target.value)} /></>}
        {action === 'status' && <>
          <SelectField label="Status" value={form.status || ''} options={opts(ticket && !activeStatuses.includes(ticket.status) ? ['open'] : statuses.filter(s => s !== 'withdrawn'))} onChange={v => set('status', v)} />
          <SelectField label="Confirmation" value={form.confirmation || ''} options={opts(confirmations)} onChange={v => set('confirmation', v)} />
          <TextField required={statusNoteRequired} multiline minRows={3} label="Note (required to close, reopen, or cannot confirm)" helperText={statusNoteRequired ? 'Enter a note before confirming this change.' : undefined} value={form.note || ''} onChange={e => set('note', e.target.value)} />
          {ticket?.capabilities.canNominateReward && form.status === 'resolved' && <FormControlLabel label="Nominate reporter for 1 volunteer point (separate approval)" control={<Checkbox checked={!!form.nominate_reward} onChange={e => set('nominate_reward', e.target.checked)} />} />}
        </>}
        {(action === 'notes' || action === 'status') &&
          <TicketPhotoPicker draft={attachments} disabled={busy} centralSlack={catalog?.centralSlackEnabled} />}
        {action === 'edit' && <>
          <TextField required label="Title" error={invalidFixName(form.title) || form.title?.length > 150} helperText={`${fixNameHint} Maximum 150 characters.`} value={form.title || ''} onChange={e => set('title', e.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} />
          <TextField required label="Description" multiline minRows={3} value={form.description || ''} onChange={e => set('description', e.target.value)} />
          <SelectField label="Category" value={form.category || ''} options={opts(categories)} onChange={v => set('category', v)} />
          <SelectField label="Shop" value={form.shop_id || ''} all="No shop" options={catalog?.shops || []} onChange={v => { set('shop_id', v); set('tool_id', ''); }} />
          <SelectField label="Tool" value={form.tool_id || ''} all="No catalog tool" options={catalog?.tools.filter(t => t.shopId === form.shop_id) || []} onChange={v => { set('tool_id', v); if (v) set('uncatalogued_tool', ''); }} />
          {!form.tool_id && <TextField label="Uncatalogued tool" error={invalidFixName(form.uncatalogued_tool)} helperText={fixNameHint} value={form.uncatalogued_tool || ''} onChange={e => set('uncatalogued_tool', e.target.value)} />}
          <Alert severity="info">Publishing exposes the full ticket, including notes and photos, to current members.</Alert>
          <FormControlLabel label="Public (read-only)" control={<Checkbox disabled={ticket?.capabilities.publicLocked} checked={!!form.public_read_only} onChange={e => set('public_read_only', e.target.checked)} />} />
          <FormControlLabel label="Announce to shop/tool Slack channel" control={<Checkbox checked={!!form.announce_to_slack} onChange={e => set('announce_to_slack', e.target.checked)} />} />
          <TextField label="Shop/tool Slack announcement note" multiline value={form.announcement_note || ''} onChange={e => set('announcement_note', e.target.value)} />
        </>}
        {action === 'assignments' && <Autocomplete multiple options={people} value={selectedPeople} getOptionLabel={p => p.name} isOptionEqualToValue={(a, b) => a.id === b.id}
          onChange={(_, v) => setSelectedPeople(v)} onInputChange={(_, v) => setPeopleSearch(v)} renderInput={p => <TextField {...p} label="Search active members" />} />}
        {action === 'bounty' && <><Alert severity="warning">Saving publishes this ticket, including notes and photos, to current members. Review the bounty text before publishing.</Alert>
          <TextField required label="Bounty title" value={form.title || ''} onChange={e => set('title', e.target.value)} />
          <TextField required label="Public bounty description" multiline minRows={4} value={form.description || ''} onChange={e => set('description', e.target.value)} />
          <AffectedToolsField tools={catalog?.tools || []} shopId={ticket?.shopId}
            value={form.affected_tool_ids || []} onChange={ids => set('affected_tool_ids', ids)} />
          <TextField required label="Volunteer points" type="number" slotProps={{ htmlInput: { min: 0.5, max: catalog?.bountyMaxCredit ?? 2, step: 0.5 } }} helperText={`0.5–${catalog?.bountyMaxCredit ?? 2} points, in increments of 0.5.`} value={form.credit_value ?? 1} onChange={e => set('credit_value', Number(e.target.value))} />
        </>}
        {action === 'reveal' && <Alert severity="warning">Reporter identity is private. Continue only for a legitimate administrative need. This access will be audited.</Alert>}
        {action === 'withdraw' && <Typography>Withdraw this ticket? Its history is retained and any unclaimed bounty is cancelled.</Typography>}
        {action === 'unassign' && <Typography>Remove yourself? You may lose access to this ticket.</Typography>}
        {action === 'outage' && <Typography>{ticket?.outOfService ? 'Restore this tool to service? Verify that all outstanding issues are addressed.' : 'Mark this tool out of service? Existing bookings remain and require staff review.'} The Hidden flag is unchanged.</Typography>}
      </Stack></DialogContent><DialogActions><Button variant="contained" disabled={busy || actionInvalid} onClick={submitAction}>{busy ? 'Saving…' : 'Confirm'}</Button><Button disabled={busy} onClick={() => setAction('')}>Cancel</Button></DialogActions>
    </Dialog>
    <NewTicket open={create} catalog={catalog} catalogLoading={catalogLoading}
      initialCategory={query.get('category') || ''}
      initialShop={query.get('shop_id') || query.get('shop') || ''}
      initialTool={query.get('tool_id') || query.get('tool') || ''}
      onClose={() => {
        setCreate(false);
        if (reportShortcut) navigate('/fix-tickets', { replace: true });
        else { const next = new URLSearchParams(query); next.delete('new'); setQuery(next, { replace: true }); }
      }}
      onSaved={warning => { setCreate(false); navigate('/fix-tickets', { replace: true, state: { ticketMessage: 'Report submitted.', photoWarning: warning } }); setRefresh(n => n + 1); }} />
  </Box>;
}

function NewTicket({ open, catalog, catalogLoading, initialCategory, initialShop, initialTool, onClose, onSaved }: { open: boolean; catalog?: FixCatalog; catalogLoading: boolean; initialCategory: string; initialShop: string; initialTool: string; onClose: () => void; onSaved: (warning: string) => void }) {
  const attachments = useTicketPhotos(open);
  const [form, setForm] = React.useState<Record<string, any>>({});
  const [error, setError] = React.useState(''); const [busy, setBusy] = React.useState(false);
  const [selectionWarning, setSelectionWarning] = React.useState('');
  const initialized = React.useRef(false);
  React.useEffect(() => {
    if (!open) { initialized.current = false; return; }
    if (!catalog || initialized.current) return;
    initialized.current = true;
    const validShop = !initialShop || initialShop === 'none' || catalog.shops.some(shop => shop.id === initialShop);
    const requestedTool = initialTool
      ? catalog.tools.find(t => t.id === initialTool && (!initialShop || initialShop === 'none' || t.shopId === initialShop))
      : undefined;
    const shopId = validShop && initialShop !== 'none' ? (initialShop || requestedTool?.shopId || '') : '';
    const tool = requestedTool && requestedTool.shopId === shopId ? requestedTool : undefined;
    setSelectionWarning(initialTool && !shopId
      ? 'The tool in this link is unavailable. Choose a tool below.'
      : initialShop && !validShop
        ? 'The shop in this link is unavailable. Choose a shop below.'
        : initialTool && !tool
          ? 'The tool in this link does not belong to the selected shop or is unavailable. Choose a tool below.'
          : '');
    const requestedCategory = initialCategory.trim().toLowerCase().replace(/[\s-]+/g, '_');
    const categoryAlias = requestedCategory === 'donation' ? 'donation_offer' : requestedCategory;
    const category = categories.find(value => value.toLowerCase() === categoryAlias) || 'broken';
    setForm({ title: '', description: '', category, shop_id: shopId, tool_id: tool?.id || '', uncatalogued_tool: '', priority: '', show_identity: category === 'donation_offer', i_broke_it: false, i_can_fix_it: false, public_read_only: false, submission_key: generateUUID() });
    setError('');
  }, [open, catalog, initialCategory, initialShop, initialTool]);
  const set = (key: string, value: any) => setForm(f => ({ ...f, [key]: value }));
  const submit = async () => {
    if (!catalog?.canCreate || busy) return;
    setBusy(true); setError('');
    try {
      const { ids, warning } = await attachments.upload();
      await fixRequest(base, { ...form, priority: form.priority ? Number(form.priority) : null, ...(ids.length && { photo_ids: ids }) });
      onSaved(warning);
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };
  if (open && !catalog?.canCreate) return <Dialog open onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>Reporting unavailable</DialogTitle><DialogContent>
      {catalogLoading ? <CircularProgress aria-label="Checking reporting eligibility" /> : <Alert severity="info">{catalog?.creationUnavailableReason || 'Reporting eligibility could not be confirmed. Close this dialog and refresh the page.'}</Alert>}
    </DialogContent><DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
  </Dialog>;
  return <Dialog open={open} onClose={() => !busy && onClose()} fullWidth maxWidth="sm"><DialogTitle>Report a problem</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }} inert={busy}>
    {error && <Alert severity="error">{error}</Alert>}
    {selectionWarning && <Alert severity="info">{selectionWarning}</Alert>}
    <Alert severity="info">{form.show_identity ? 'Your identity will be shown to people who can read this ticket and its notifications.' : 'Your identity is hidden except from admins after a privacy acknowledgment.'} Text you write may identify you.{catalog?.centralSlackEnabled && ' Full notes go to the central tickets Slack channel. The Open Tickets canvas can show your description even on a private ticket.'}</Alert>
    <TextField required label="Title" error={invalidFixName(form.title)} helperText={fixNameHint} value={form.title || ''} onChange={e => set('title', e.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} />
    <TextField required label="Description" multiline minRows={4} value={form.description || ''} onChange={e => set('description', e.target.value)} />
    <TicketPhotoPicker draft={attachments} disabled={busy} centralSlack={catalog?.centralSlackEnabled} />
    <FormControl><FormLabel id="report-issue-type">Issue type</FormLabel><RadioGroup aria-labelledby="report-issue-type" row value={form.category || 'broken'} onChange={e => setForm(f => ({ ...f, category: e.target.value, show_identity: e.target.value === 'donation_offer' }))}>{categories.map(c => <FormControlLabel key={c} value={c} control={<Radio />} label={fixLabel(c)} />)}</RadioGroup></FormControl>
    <FormControlLabel label="Show my identity" control={<Checkbox checked={!!form.show_identity} onChange={e => set('show_identity', e.target.checked)} />} />
    <SelectField label="Shop (optional)" value={form.shop_id || ''} all="No shop" options={catalog?.shops || []} onChange={v => { setSelectionWarning(''); set('shop_id', v); set('tool_id', ''); }} />
    <SelectField label="Tool (optional)" value={form.tool_id || ''} all="No catalog tool" options={catalog?.tools.filter(t => t.shopId === form.shop_id) || []} onChange={v => { setSelectionWarning(''); set('tool_id', v); if (v) set('uncatalogued_tool', ''); }} />
    {!form.tool_id && <TextField label="Uncatalogued tool name (optional)" error={invalidFixName(form.uncatalogued_tool)} helperText={fixNameHint} value={form.uncatalogued_tool || ''} onChange={e => set('uncatalogued_tool', e.target.value)} />}
    <SelectField label="Priority (1 highest, 10 lowest)" value={String(form.priority || '')} all="Unprioritized" options={Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1), name: String(i + 1) }))} onChange={v => set('priority', v)} />
    <Typography variant="caption">Cannot be manually changed later. Existing tickets at this priority shift down; beyond 10 becomes unprioritized.</Typography>
    {(['i_broke_it', 'i_can_fix_it', 'public_read_only'] as const).map((key, i) => <FormControlLabel key={key} label={['I broke it', 'I can fix it!', 'Public (read-only): current members can read the full ticket, including notes and photos'][i]} control={<Checkbox checked={!!form[key]} onChange={e => set(key, e.target.checked)} />} />)}
  </Stack></DialogContent><DialogActions><Button variant="contained" disabled={busy || !catalog?.canCreate || !form.title?.trim() || !form.description?.trim() || invalidFixName(form.title) || invalidFixName(form.uncatalogued_tool)} onClick={submit}>{busy ? 'Submitting…' : 'Submit report'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></DialogActions></Dialog>;
}
