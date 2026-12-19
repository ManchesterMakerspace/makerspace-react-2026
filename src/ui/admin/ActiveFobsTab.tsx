import * as React from 'react';
import { Box, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useTheme } from '@mui/material';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link, useNavigate } from 'react-router-dom';
import { FobDay, getActiveFobs } from 'api/analytics';
import { fobReasonLabel } from 'ui/member/renewalReasons';
import { useAnalyticsData } from './AnalyticsChart';

const path = (date: string) => '/members?fobExpiresOn=' + date;
const format = (date: string) => date.startsWith('gap') ? '//' :
  new Date(date).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });

type Point = FobDay & { total: number | null; skipped?: number };

export function expirationPoints(days: FobDay[]): Point[] {
  const points: Point[] = [];
  // These are calendar labels. UTC arithmetic keeps adjacent dates one day apart even across DST.
  const day = 86400000;
  days.forEach((row, index) => {
    if (index) {
      const previous = Date.parse(days[index - 1].date);
      const empty = (Date.parse(row.date) - previous) / day - 1;
      if (empty >= 30) {
        points.push({ date: 'gap-' + index, total: null, activeMember: 0, nonMember: 0, skipped: empty });
      } else {
        for (let i = 1; i <= empty; i++) {
          const date = new Date(previous + day * i).toISOString().slice(0, 10);
          points.push({ date, activeMember: 0, nonMember: 0, total: 0 });
        }
      }
    }
    points.push({ ...row, total: row.activeMember + row.nonMember });
  });
  return points;
}

function ExpirationChart({ days }: { days: FobDay[] }) {
  const navigate = useNavigate();
  const { palette } = useTheme();
  const points = React.useMemo(() => expirationPoints(days), [days]);
  const breaks = points.filter(point => point.skipped);
  const axis = { stroke: palette.text.secondary, tick: { fontSize: 12 } };
  return <>
    <Typography variant="h6" component="h2">Active fobs by expiration date</Typography>
    <Typography variant="body2" color="text.secondary">
      Select a date to view members. Dates use Manchester local time.
      {breaks.length > 0 && ' A dashed break skips 30 or more days without expirations.'}
    </Typography>
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={points} onClick={state => {
        const point: Point | undefined = state?.activePayload?.[0]?.payload;
        if (point && !point.skipped) navigate(path(point.date));
      }} margin={{ top: 16, right: 22, bottom: 8 }}>
        <CartesianGrid stroke={palette.divider} strokeDasharray="3 3" />
        <XAxis {...axis} padding={{ left: 6, right: 6 }} dataKey="date" tickFormatter={format} interval="preserveStartEnd" minTickGap={16} />
        <YAxis {...axis} allowDecimals={false} width={36} />
        {breaks.map(p => <ReferenceLine key={p.date} x={p.date} stroke={palette.text.secondary} strokeDasharray="5 4" />)}
        <Tooltip isAnimationActive={false} filterNull={false} content={({ payload }) => {
          const point: Point = payload?.[0]?.payload;
          if (!point) return null;
          return <Paper elevation={3} sx={{ p: 1.5 }}>
            {point.skipped ? <>{point.skipped} empty days skipped</> : <>
              <strong>{format(point.date)}</strong>
              <div>ActiveMember: {point.activeMember}</div>
              <div>nonMember: {point.nonMember}</div>
            </>}
          </Paper>;
        }} />
        <Line type="monotone" dataKey="total" name="Expiring fobs" stroke={palette.primary.main}
          strokeWidth={2} isAnimationActive={false} dot={{ r: 3, fill: palette.primary.main }}
          activeDot={(props: any) => props.payload.skipped ? null :
            <circle cx={props.cx} cy={props.cy} r={5} fill={palette.primary.main} cursor="pointer"
              stroke="transparent" strokeWidth={16} />} />
      </LineChart>
    </ResponsiveContainer>
    <Box component="details">
      <Typography component="summary" color="primary" sx={{ cursor: 'pointer', py: 1 }}>View expiration data</Typography>
      <TableContainer sx={{ maxHeight: 360 }}>
        <Table size="small" stickyHeader aria-label="Fob expirations">
          <TableHead><TableRow>
            {['Expiration', 'ActiveMember', 'nonMember', 'Total'].map(label => <TableCell key={label}>{label}</TableCell>)}
          </TableRow></TableHead>
          <TableBody>{days.map(row => <TableRow key={row.date}>
            <TableCell component="th" scope="row"><Link to={path(row.date)}>{format(row.date)}</Link></TableCell>
            <TableCell>{row.activeMember}</TableCell><TableCell>{row.nonMember}</TableCell>
            <TableCell>{row.activeMember + row.nonMember}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </TableContainer>
    </Box>
  </>;
}

export default function ActiveFobsTab() {
  const { data, status } = useAnalyticsData(getActiveFobs, 'active fobs');
  if (!data) return status;
  if (!data.total) return <Typography>No active fobs.</Typography>;
  const peak = Math.max(...data.reasons.map(row => row.count));
  return <Stack spacing={2}>
    <Box>
      <Typography variant="h6" component="h2">Active fobs by reason</Typography>
      <Typography color="text.secondary" variant="body2">
        {data.total} active fobs as of {new Date(data.asOf).toLocaleString('en-US', { timeZone: 'America/New_York' })} ET.
        Each bar shows what set the current expiration. Counts include estimates from older records. Select a bar to view matching members.
      </Typography>
    </Box>
    <Stack spacing={1.5} sx={{
      '& > a': { display: 'block', color: 'inherit', textDecoration: 'none', borderRadius: 1, py: 0.5 },
      '& > a:hover, & > a:focus-visible': { bgcolor: 'action.hover', textDecoration: 'underline' },
      '& > a:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 3 },
    }}>
      {data.reasons.map(row => <Link key={row.reason} to={'/members?fobReason=' + encodeURIComponent(row.reason)}>
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'space-between' }}>
          <Typography variant="body2">{fobReasonLabel(row.reason)}</Typography>
          <Typography variant="body2" sx={{ textAlign: 'right' }}><strong>{row.count}</strong>
            {row.estimated > 0 && <> ({row.estimated} estimated)</>}
          </Typography>
        </Box>
        <Box sx={{ mt: 0.5, height: 12, bgcolor: 'action.hover', borderRadius: 1 }}>
          <Box sx={{ width: (100 * row.count / peak) + '%', height: '100%', bgcolor: 'primary.main', borderRadius: 1 }} />
        </Box>
      </Link>)}
    </Stack>
    <Box sx={{ pt: 2 }}><ExpirationChart days={data.dates} /></Box>
  </Stack>;
}
