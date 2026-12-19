import React from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Checkbox, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { stationApi, StationGrant, WelcomePiStation } from 'api/systemConfig';
import { listManagedShops, listTools } from 'api/toolCheckouts';
import { Shop, Tool } from 'app/entities/toolCheckout';

function TokenField({ token, setToken }: { token: string; setToken: (s: string) => void }) {
  const generate = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    setToken(Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''));
  };
  return <>
    <TextField fullWidth label="Station token" value={token} autoComplete="off" spellCheck={false}
      error={!!token && !/^[0-9a-f]{64}$/i.test(token)} helperText="Enter 64 hexadecimal characters."
      onChange={e => setToken(e.target.value)} />
    <Button onClick={generate}>Generate</Button>
    <Alert severity="warning">Copy this token now. You won’t be able to view it again after saving.</Alert>
  </>;
}

function GrantPicker({ shops, tools, grants, change }: {
  shops: Shop[]; tools: Tool[]; grants: StationGrant[]; change: (g: StationGrant[]) => void;
}) {
  const [shopId, setShopId] = React.useState('');
  const [whole, setWhole] = React.useState(false);
  const [selected, setSelected] = React.useState<string[]>([]);
  const add = () => {
    const old = grants.find(g => g.shop_id === shopId);
    const others = grants.filter(g => g.shop_id !== shopId);
    const entireShop = whole || old?.whole_shop === true;
    change([...others, { shop_id: shopId, whole_shop: entireShop,
      tool_ids: entireShop ? [] : [...new Set([...(old?.tool_ids || []), ...selected])] }]);
    setShopId(''); setWhole(false); setSelected([]);
  };
  const remove = (grant: StationGrant, tool?: string) => {
    const others = grants.filter(g => g !== grant);
    const left = grant.tool_ids.filter(t => t !== tool);
    change(tool && left.length ? [...others, { ...grant, tool_ids: left }] : others);
  };
  return <Stack spacing={1}>
    <Typography component="h3" variant="subtitle1">Reservation grants</Typography>
    <Box>{grants.flatMap(g => {
      const shop = shops.find(s => s.id === g.shop_id)?.name || g.shop_id;
      return (g.whole_shop ? [undefined] : g.tool_ids).map(id => <Chip key={g.shop_id + (id || '')}
        sx={{ m: 0.25, maxWidth: '100%' }} label={id ? shop + ' · ' + (tools.find(t => t.id === id)?.name || id) : shop + ' · Entire shop'}
        onDelete={() => remove(g, id)} />);
    })}</Box>
    <TextField select fullWidth label="Shop" value={shopId} onChange={e => { setShopId(e.target.value); setSelected([]); setWhole(false); }}>
      {shops.filter(s => !s.disabled).map(s => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
    </TextField>
    {shopId && <>
      <FormControlLabel control={<Checkbox checked={whole} onChange={e => setWhole(e.target.checked)} />} label="Entire shop" />
      {!whole && tools.filter(t => t.shopId === shopId && !t.disabled).map(t => <FormControlLabel key={t.id} label={t.name}
        control={<Checkbox checked={selected.includes(t.id)} onChange={e => setSelected(e.target.checked ? [...selected, t.id] : selected.filter(id => id !== t.id))} />} />)}
      <Button disabled={!whole && !selected.length} onClick={add}>Add grant</Button>
    </>}
  </Stack>;
}

type Action = 'create' | 'edit' | 'rotate' | 'delete';
export default function WelcomePiStations() {
  const [stations, setStations] = React.useState<WelcomePiStation[]>([]);
  const [shops, setShops] = React.useState<Shop[]>([]);
  const [tools, setTools] = React.useState<Tool[]>([]);
  const [action, setAction] = React.useState<Action | null>(null);
  const [station, setStation] = React.useState<WelcomePiStation>();
  const [name, setName] = React.useState('');
  const [token, setToken] = React.useState('');
  const [grants, setGrants] = React.useState<StationGrant[]>([]);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  const load = async () => {
    setLoading(true); setError('');
    try {
      const [rows, catalog, equipment] = await Promise.all([stationApi.list(), listManagedShops(), listTools()]);
      if (!catalog.data || !equipment.data) throw new Error();
      setStations(rows); setShops(catalog.data); setTools(equipment.data);
    } catch { setError('Could not load stations and grants.'); }
    finally { setLoading(false); }
  };
  React.useEffect(() => { void load(); }, []);
  const open = (act: Action, row?: WelcomePiStation) => {
    setAction(act); setStation(row); setName(row?.name || ''); setGrants(row?.grants || []);
    setToken(''); setError(''); setNotice('');
  };
  const close = () => { setAction(null); setToken(''); setError(''); };
  const save = async () => {
    setBusy(true); setError('');
    try {
      if (action === 'create') await stationApi.create(name.trim(), token, grants);
      if (action === 'edit') await stationApi.update(station, name.trim(), grants);
      if (action === 'delete') await stationApi.remove(station);
      if (action === 'rotate') await stationApi.rotate(station, token);
      close(); setNotice(action === 'delete' ? 'Station deleted.' : 'Station saved.'); await load();
    } catch (e) {
      const detail = e.response?.data?.error;
      setError(e.response?.status === 409 ? 'Station changed. Close and reload the list before saving.' :
        (typeof detail === 'string' ? detail : detail?.message || 'Could not save the station.'));
    } finally { setBusy(false); }
  };
  const edit = action === 'create' || action === 'edit';
  const needsToken = action === 'create' || action === 'rotate';
  return <Stack spacing={2}>
    <Typography variant="h6">WelcomePi Stations</Typography>
    {notice && <Alert severity="success">{notice}</Alert>}
    {!action && error && <Alert severity="error">{error}</Alert>}
    <Stack direction="row"><Button variant="contained" disabled={loading || !!error} onClick={() => open('create')}>Add station</Button>
      <Button disabled={loading} onClick={load}>Reload</Button></Stack>
    {loading ? <Typography role="status">Loading stations…</Typography> : !stations.length && !error && <Typography>No stations configured.</Typography>}
    {stations.map(row => <Box key={row.id}><Typography variant="subtitle1">{row.name}</Typography>
      <Button onClick={() => open('edit', row)}>Edit station</Button>
      <Button onClick={() => open('rotate', row)}>Replace token</Button>
      <Button color="error" onClick={() => open('delete', row)}>Delete station</Button>
    </Box>)}
    <Dialog open={!!action} fullWidth maxWidth="sm" aria-labelledby="station-dialog-title" onClose={() => !busy && close()}>
      <DialogTitle id="station-dialog-title">{action === 'create' ? 'Add WelcomePi station' :
        (action === 'rotate' ? 'Replace token for ' : action === 'delete' ? 'Delete ' : 'Edit ') + (station?.name || '')}</DialogTitle>
      <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {edit && <TextField autoFocus fullWidth label="Station name" value={name} onChange={e => setName(e.target.value)} />}
        {needsToken && <TokenField token={token} setToken={setToken} />}
        {edit && <GrantPicker grants={grants} shops={shops} tools={tools} change={setGrants} />}
        {action === 'delete' && <Alert severity="warning">Deleting {station?.name} permanently revokes its token and removes its grants. This is irreversible.</Alert>}
      </Stack></DialogContent>
      <DialogActions><Button disabled={busy} onClick={close}>Cancel</Button>
        <Button variant="contained" color={action === 'delete' ? 'error' : 'primary'} onClick={save}
          disabled={busy || (edit && !name.trim()) || (needsToken && !/^[0-9a-f]{64}$/i.test(token))}>
          {action === 'delete' ? 'Delete station' : 'Save'}
        </Button></DialogActions>
    </Dialog>
  </Stack>;
}
