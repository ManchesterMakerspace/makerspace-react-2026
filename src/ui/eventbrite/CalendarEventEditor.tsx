import * as React from 'react';
import { Alert, Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import moment from 'ui/utils/moment';
import { Advisory, changeCalendarEvent, EventbriteRecord, staffDrafts } from 'api/eventbrite';

const zone = 'America/New_York';
const format = 'YYYY-MM-DDTHH:mm';
export function easternOptions(value: string) {
  const wall = moment.utc(value, format, true);
  if (!wall.isValid()) return [];
  return [-4, -5].map(hours => wall.clone().subtract(hours, 'hours').tz(zone))
    .filter(time => time.format(format) === value);
}
const blank = { localStart: '', duration: '1', utcOffset: '', name: '', summary: '', venueLabel: '', shopId: '', visibility: 'public' };
const formFor = (event: EventbriteRecord) => {
  const start = moment(event.startsAt).tz(zone);
  return { localStart: start.format(format), duration: String(moment(event.endsAt).diff(start, 'hours', true)),
    utcOffset: String(start.utcOffset() * 60), name: event.name || '', summary: event.summary || '',
    venueLabel: event.venueLabel || '', shopId: event.shopId || '', visibility: event.visibility || 'public' };
};
const message = (error: any) => error.response?.data?.error || error.message || 'The request failed. Retry to continue.';
const display = (value: string) => moment(value).tz(zone).format('MMM D, YYYY h:mm A z');

export default function CalendarEventEditor({ editing, done }: { editing?: EventbriteRecord; done: (message: string) => void }) {
  const [options, setOptions] = React.useState<Awaited<ReturnType<typeof staffDrafts>>>();
  const [event, setEvent] = React.useState(editing);
  const [form, setForm] = React.useState(editing ? formFor(editing) : blank);
  const [error, setError] = React.useState('');
  const [pending, setPending] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [conflicts, setConflicts] = React.useState<Advisory[]>([]);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [revision, retry] = React.useReducer(n => n + 1, 0);
  const [requestId] = React.useState(() => crypto.randomUUID());
  const [accepted, setAccepted] = React.useState('');
  const optionsForStart = easternOptions(form.localStart);
  const start = optionsForStart.length === 1 ? optionsForStart[0] : optionsForStart.find(t => String(t.utcOffset() * 60) === form.utcOffset);
  const hours = Number(form.duration);
  const valid = !!start && Number.isInteger(hours) && hours >= 1 && hours <= 24;
  const draftVersion = JSON.stringify(form);
  const busy = React.useRef(false);
  const select = (row: EventbriteRecord) => { setConflicts([]); setEvent(row); setForm(formFor(row)); setAccepted(''); setError(''); };
  React.useEffect(() => {
    let active = true;
    setLoading(true);
    staffDrafts().then(result => {
      if (!active) return;
      setOptions(result); setError('');
      if (!editing && result.drafts.length === 1) select(result.drafts[0]);
    }).catch(e => active && setError(message(e))).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [revision, editing]);

  const submit = async (operation: string) => {
    if (busy.current) return;
    busy.current = true; setPending(operation); setError('');
    if (operation === 'hold') setAccepted('');
    try {
      const data = await changeCalendarEvent(operation, { ...form, requestId, etag: event?.etag }, event?.id);
      if (operation === 'hold' || operation === 'create') {
        setEvent(data.event); setConflicts(data.conflicts); setAccepted(draftVersion);
      } else {
        done(({ publish: 'Event published.', edit: 'Event updated.', cancel: 'Draft cancelled.', delete: 'Event deleted.' })[operation]);
      }
    } catch (e) { setError(message(e)); }
    finally { busy.current = false; setPending(null); }
  };
  React.useEffect(() => {
    if (!event || editing || !valid || accepted === draftVersion || pending || error || !['draft', 'creating'].includes(event.portalState)) return;
    const timer = setTimeout(() => { void submit('hold'); }, 350);
    return () => clearTimeout(timer);
  }, [event, editing, valid, accepted, draftVersion, pending, error]);

  const field = (key: keyof typeof blank, value: string) => {
    setForm(prev => ({ ...prev, [key]: value, ...(key === 'localStart' ? { utcOffset: '' } : {}) }));
    setError('');
  };
  const disabled = loading || pending !== null;
  const detailsDisabled = disabled && pending !== 'hold';
  const currentHold = accepted === draftVersion;
  const awaitingHold = !!event && !editing && !currentHold;
  const missingDetails = !!event && !(form.name.trim() && form.summary.trim() && form.venueLabel.trim());
  if (loading) return <Typography role="status">Loading calendar…</Typography>;
  if (!options) return <Alert severity="error" action={<Button onClick={retry}>Retry</Button>}>{error}</Alert>;
  if (!options.enabled) return <Alert severity="info">Google Calendar is disabled. Contact a portal administrator.</Alert>;
  if (!editing && event?.portalState === 'publishing') return <Stack spacing={2} sx={{ my: 2 }}>
    <Typography>Publication started for {event.name} · {display(event.startsAt)}. Retry to finish.</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    <Button variant="contained" disabled={disabled} onClick={() => submit('publish')}>Retry publication</Button>
    <Button color="error" disabled={disabled} onClick={() => submit('cancel')}>Cancel draft</Button>
  </Stack>;
  return <Stack spacing={2} sx={{ my: 2 }}>
    {!editing && !event && options.drafts.map(row => <Button key={row.id} disabled={disabled} onClick={() => select(row)}>Resume draft · {display(row.startsAt)}</Button>)}
    <TextField type="datetime-local" label="Eastern start" value={form.localStart} disabled={disabled}
      slotProps={{ inputLabel: { shrink: true } }} error={!!form.localStart && !optionsForStart.length}
      helperText={form.localStart && !optionsForStart.length ? 'This Eastern time does not exist. Choose another time.' : undefined}
      onChange={e => field('localStart', e.target.value)} />
    {optionsForStart.length > 1 && <TextField select label="Eastern time occurrence" value={form.utcOffset} disabled={disabled} onChange={e => field('utcOffset', e.target.value)}>
      {optionsForStart.map((t, i) => <MenuItem key={t.unix()} value={String(t.utcOffset() * 60)}>{i ? 'Second' : 'First'} · {t.format('z (Z)')}</MenuItem>)}
    </TextField>}
    <TextField select label="Duration (hours)" value={form.duration} disabled={disabled} onChange={e => field('duration', e.target.value)}>
      {Array.from({ length: 24 }, (_, i) => <MenuItem key={i} value={String(i + 1)}>{i + 1}</MenuItem>)}
    </TextField>
    {valid && <Typography>Ends {display(start.clone().add(hours, 'hours').toISOString())}</Typography>}
    {event && <>
      <TextField select label="Shop" value={form.shopId} disabled={disabled} onChange={e => field('shopId', e.target.value)}>
        <MenuItem value="">All</MenuItem>{options.shops.map(s => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
      </TextField>
      {(['name', 'summary', 'venueLabel'] as const).map((key, i) => <TextField key={key} required label={['Summary (title)', 'Description', 'Location'][i]}
        multiline={key === 'summary'} value={form[key]} disabled={detailsDisabled} onChange={e => field(key, e.target.value)} />)}
      {editing && <TextField select label="Visibility" value={form.visibility} disabled={disabled} onChange={e => field('visibility', e.target.value)}>
        {['public', 'default', 'private', 'confidential'].map(v => <MenuItem key={v} value={v}>{v}</MenuItem>)}
      </TextField>}
      {!editing && currentHold && conflicts.length > 0 && <Alert severity="warning"><strong>Scheduling conflicts</strong>
        {conflicts.map((c, i) => <Typography key={i}>{c.source} · {c.name} · {display(c.startsAt)} – {display(c.endsAt)} {c.location}</Typography>)}
        You can still publish this event.
      </Alert>}
      {!editing && currentHold && !conflicts.length && <Typography>No scheduling conflicts.</Typography>}
    </>}
    {error && <Alert severity="error">{error}{event && !editing && <Button disabled={disabled || !valid} onClick={() => submit('hold')}>Retry hold</Button>}</Alert>}
    {pending && <Typography role="status">Saving calendar changes…</Typography>}
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <Button variant="contained" disabled={disabled || !valid || awaitingHold || missingDetails}
        onClick={() => submit(editing ? 'edit' : event ? 'publish' : 'create')}>{editing ? 'Save changes' : event ? 'Publish' : 'Next'}</Button>
      {event && <Button color="error" disabled={disabled} onClick={() => editing ? setConfirmDelete(true) : submit('cancel')}>{editing ? 'Delete event' : 'Cancel draft'}</Button>}
      {editing && <Button onClick={() => done('')} disabled={disabled}>Close editor</Button>}
    </Stack>
    {confirmDelete && <Alert severity="warning">Delete this calendar event?
      <Button color="error" disabled={disabled} onClick={() => submit('delete')}>Confirm delete</Button>
      <Button onClick={() => setConfirmDelete(false)}>Keep event</Button>
    </Alert>}
  </Stack>;
}
