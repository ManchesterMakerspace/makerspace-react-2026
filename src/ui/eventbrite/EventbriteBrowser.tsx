import * as React from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogTitle, DialogContent, DialogActions, MenuItem, Paper, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import { Checkbox, FormControlLabel } from '@mui/material';
import CalendarEventEditor from './CalendarEventEditor';
import moment from 'ui/utils/moment';
import { listStaffEvents, staffEventDetail } from 'api/eventbrite';
import { Link } from 'react-router-dom';
import { EventbriteRecord, listEventbrite, getEventbrite, staffEventLabel, defaultEventbriteDates } from 'api/eventbrite';
import { useCapabilities } from 'app/permissions';
import { buildProfileRouting } from 'ui/member/utils';

const RecordSummary: React.FC<{ record: EventbriteRecord }> = ({ record }) => <Stack spacing={1}>
  <Typography variant="h6" sx={{ overflowWrap: 'anywhere' }}>{record.dateStart ? record.name : staffEventLabel({ ...record, name: record.name || record.eventbriteId })}</Typography>
  {record.dateStart && <Typography>{[...new Set([record.dateStart, moment.utc(record.dateEnd).subtract(1, 'day').format('YYYY-MM-DD')])].join(' – ')} · All day</Typography>}
  {record.source && !record.dateStart && record.startsAt && <Typography>{[record.startsAt, record.endsAt].filter(Boolean).map(t => moment(t).tz('America/New_York').format('MMM D, h:mm A z')).join(' – ')}</Typography>}
  {record.venueLabel && <Typography>{record.venueLabel}</Typography>}
  {record.creatorId && <Typography>Created by {record.creatorName || record.creatorId}</Typography>}
  {record.email && <Typography sx={{ overflowWrap: 'anywhere' }}>{record.email}</Typography>}
  {record.event && <Typography>{staffEventLabel(record.event)}</Typography>}
  <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
    {record.sources?.map(source => <Chip key={source} label={source} size="small" />)}
    {record.visibility && <Chip label={record.visibility} size="small" />}
    {record.status && <Chip label={record.status} size="small" />}
    {(record.refundedAt || record.refunded) && <Chip label="Refunded" color="warning" size="small" />}
    {record.invalidatedAt && <Chip label={`Invalid: ${record.invalidationReason || 'unavailable'}`} size="small" />}
    {record.linkConflict && <Chip label="Email link mismatch" color="warning" size="small" />}
  </Stack>
  {record.ticketClassId && <Typography variant="body2">Ticket: {record.ticketClassName || record.ticketClassId}</Typography>}
  {record.organizationId && <Typography variant="caption">Organization {record.organizationId} · Eventbrite ID {record.eventbriteId}</Typography>}
  {[...new Set([record.memberId, ...(record.memberIds || [])].filter(Boolean))].map(id => <Link key={id} to={buildProfileRouting(id)}>View linked member profile</Link>)}
</Stack>;

export default function EventbriteBrowser({ memberId }: { memberId?: string }) {
  const { canViewEventbriteHistory } = useCapabilities();
  const kinds = memberId ? ['orders', 'attendees'] : ['events', 'orders', 'attendees', 'create'];
  const [sources, setSources] = React.useState({ Google: true, Eventbrite: true });
  const [detailSource, setDetailSource] = React.useState('Eventbrite');
  const [editing, setEditing] = React.useState<EventbriteRecord>();
  const [notice, setNotice] = React.useState('');
  const [kind, setKind] = React.useState(kinds[0]);
  const [dates, setDates] = React.useState(() => defaultEventbriteDates());
  const [hideOpenHouse, setHideOpenHouse] = React.useState(true);
  const reversedDates = !memberId && !!dates.to_date && dates.from_date > dates.to_date;
  const [filters, setFilters] = React.useState({ search: '', organization_id: '', event_id: '', status: '', linked: '' });
  const [page, setPage] = React.useState(0);
  const [revision, refresh] = React.useReducer(n => n + 1, 0);
  const [data, setData] = React.useState<{ records: EventbriteRecord[]; total: number }>({ records: [], total: 0 });
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [detail, setDetail] = React.useState<EventbriteRecord>();
  const [detailId, setDetailId] = React.useState<string>();
  const [detailError, setDetailError] = React.useState(false);
  const [detailRevision, retryDetail] = React.useReducer(n => n + 1, 0);
  React.useEffect(() => {
    if (!canViewEventbriteHistory || kind === 'create') return;
    setError(''); setData({ records: [], total: 0 });
    if (reversedDates) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    const params: Record<string, string | number> = { ...filters, pageNum: page };
    if (!memberId) {
      if (dates.from_date) params.from_date = dates.from_date;
      if (dates.to_date) params.to_date = dates.to_date;
      if (hideOpenHouse) params.exclude_open_house = 'true';
    }
    const request = kind === 'events' ? listStaffEvents({ ...params, google: String(sources.Google), eventbrite: String(sources.Eventbrite) }) : listEventbrite(kind, params, memberId);
    request.then(result => { if (active) setData(result); })
      .catch(() => { if (active) setError('Could not load records.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [kind, filters, dates, hideOpenHouse, reversedDates, page, memberId, revision, canViewEventbriteHistory, sources]);
  React.useEffect(() => {
    if (!detailId || !canViewEventbriteHistory) return;
    let active = true; setDetail(undefined); setDetailError(false);
    const request = kind === 'events' ? staffEventDetail(detailSource, detailId, sources.Google && sources.Eventbrite) : getEventbrite(kind, detailId);
    request.then(record => { if (active) setDetail(record); }).catch(() => { if (active) setDetailError(true); });
    return () => { active = false; };
  }, [detailId, detailSource, sources, kind, detailRevision, canViewEventbriteHistory]);
  if (!canViewEventbriteHistory) return null;
  return <Box sx={{ maxWidth: 1000, mx: 'auto', p: 1 }}>
    <Typography variant="h4" component="h1">{memberId ? 'Eventbrite' : 'Events'}</Typography>
    {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}
    <Tabs value={kind} onChange={(_, value) => { setKind(value); setEditing(undefined); setPage(0); }} variant="scrollable" aria-label="Event records">
      {kinds.map(value => <Tab key={value} value={value} label={value === 'create' ? (editing ? 'Edit event' : 'Create New') : value[0].toUpperCase() + value.slice(1)} />)}
    </Tabs>
    {kind === 'create' ? <CalendarEventEditor editing={editing} done={msg => { setNotice(msg); setEditing(undefined); setKind('events'); refresh(); }} /> : <Stack spacing={2} sx={{ my: 2 }}>
      {kind === 'events' && <Stack direction="row">{(['Google', 'Eventbrite'] as const).map(source =>
        <FormControlLabel key={source} label={source} control={<Checkbox checked={sources[source]} onChange={e => {
          setSources({ ...sources, [source]: e.target.checked }); setPage(0);
        }} />} />)}</Stack>}
      {!memberId && <>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          {(['from_date', 'to_date'] as const).map(key => <TextField key={key} fullWidth size="small" type="date"
            label={key === 'from_date' ? 'From' : 'To'} value={dates[key]} slotProps={{ inputLabel: { shrink: true } }}
            error={key === 'to_date' && reversedDates} helperText={key === 'to_date' && reversedDates ? 'From must be on or before To.' : undefined}
            onChange={e => { setDates({ ...dates, [key]: e.target.value }); setPage(0); }} />)}
        </Stack>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Button onClick={() => { setDates({ from_date: '', to_date: '' }); setPage(0); }}>Show all dates</Button>
          <Button onClick={() => { setHideOpenHouse(!hideOpenHouse); setPage(0); }}>{hideOpenHouse ? 'Show Open House' : 'Hide Open House'}</Button>
        </Stack>
      </>}
      {Object.entries(filters).filter(([key]) => kind !== 'events' || !['event_id', 'linked'].includes(key)).map(([key, value]) =>
        <TextField key={key} size="small" fullWidth label={{ search: 'Name or email', organization_id: 'Organization ID', event_id: 'Event ID', status: 'Provider status', linked: 'Member link' }[key]}
          select={key === 'linked'} value={value} onChange={e => { setFilters({ ...filters, [key]: e.target.value }); setPage(0); }}>
          {key === 'linked' && ['', 'linked', 'unlinked', 'conflict'].map(option => <MenuItem key={option} value={option}>{option || 'All'}</MenuItem>)}
        </TextField>)}
      {loading && <Typography role="status">Loading records…</Typography>}
      {error && <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>{error}</Alert>}
      {!loading && !error && !reversedDates && data.records.length === 0 && <Typography>No matching records.</Typography>}
      {data.records.map(record => <Paper key={(record.source || '') + record.id} sx={{ p: 2 }}><RecordSummary record={record} /><Button onClick={() => { setDetailSource(record.source || 'Eventbrite'); setDetailId(record.id); }}>View details</Button></Paper>)}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Button disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</Button>
        <Typography variant="body2">Page {page + 1} · {data.total} records</Typography>
        <Button disabled={(page + 1) * 50 >= data.total || loading} onClick={() => setPage(page + 1)}>Next</Button>
      </Stack>
    </Stack>}
    <Dialog open={!!detailId} onClose={() => setDetailId(undefined)} fullWidth maxWidth="sm" aria-labelledby="eventbrite-detail-title">
      <DialogTitle id="eventbrite-detail-title">{kind === 'events' ? detailSource : 'Eventbrite'} details</DialogTitle>
      <DialogContent><Stack spacing={2}>
        {!detail && !detailError && <Typography role="status">Loading details…</Typography>}
        {detailError && <Alert severity="error" action={<Button onClick={retryDetail}>Retry</Button>}>Could not load details.</Alert>}
        {detail && <><RecordSummary record={detail} />
          {detail.summary && <Typography sx={{ whiteSpace: 'pre-line' }}>{detail.summary}</Typography>}
          {/^https?:\/\//i.test(detail.publicUrl || '') && <Button href={detail.publicUrl} target="_blank" rel="noopener noreferrer">View on {detail.source}</Button>}
          {detail.editId && <Button onClick={async () => {
            try {
              const row = detail.source === 'Google' ? detail : await staffEventDetail('Google', detail.editId);
              setEditing(row); setDetailId(undefined); setKind('create'); setNotice('');
            } catch { setDetailError(true); }
          }}>Edit</Button>}
          {[...(detail.ticketClasses || []), ...(detail.attendees || [])].map(record => <Paper variant="outlined" sx={{ p: 2 }} key={record.id}><RecordSummary record={record} /></Paper>)}</>}
      </Stack></DialogContent>
      <DialogActions><Button onClick={() => setDetailId(undefined)}>Close</Button></DialogActions>
    </Dialog>
  </Box>;
}
