import * as React from 'react';
import { Alert, Box, Button, CircularProgress, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type Response<T> = { data?: T; error?: string };

// Keep each request local to its filter. Do not show the previous year's
// numbers or an empty chart when a read fails.
export function useAnalyticsData<T>(load: () => Promise<Response<T>>, label: string) {
  const [attempt, retry] = React.useReducer(n => n + 1, 0);
  const [result, setResult] = React.useState<Response<T>>();
  React.useEffect(() => {
    let active = true;
    setResult(undefined);
    load().then(response => {
      if (active) setResult(response);
    }).catch(() => {
      if (active) setResult({});
    });
    return () => { active = false; };
  }, [load, attempt]);

  const status = !result ? <CircularProgress aria-label={`Loading ${label}`} size={24} />
    : result.error || !result.data ? <Alert severity="error" action={<Button color="inherit" onClick={retry}>Retry</Button>}>
        Could not load {label}.
      </Alert> : null;
  return { data: result?.data, status };
}

export function formatMonth(value: string) {
  const [year, month] = value.split('-');
  return new Date(Number(year), Number(month) - 1).toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

interface Props<T> {
  title: string;
  data: T[];
  category: keyof T & string;
  categoryLabel: string;
  series: { key: keyof T & string; name: string; tone: 'primary' | 'secondary' | 'success' | 'error' }[];
  kind?: 'bars' | 'horizontal' | 'line' | 'area';
  format?: (value: string) => string;
}

export function AnalyticsChart<T>({ title, data, category, categoryLabel, series, kind = 'bars', format }: Props<T>) {
  const { palette, typography, shadows, shape } = useTheme();
  const horizontal = kind === 'horizontal';
  const id = React.useId();
  const Chart = kind === 'line' ? LineChart : kind === 'area' ? AreaChart : BarChart;
  const axis = { stroke: palette.text.secondary, tick: { fontSize: typography.caption.fontSize, fill: palette.text.secondary } };
  const valueColor = palette[series[0].tone].main;

  return <>
    <ResponsiveContainer width="100%" height={horizontal ? Math.max(260, data.length * 38) : 300}>
      <Chart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
        <CartesianGrid stroke={palette.divider} strokeDasharray="3 3" />
        {horizontal
          ? <XAxis {...axis} type="number" />
          : <XAxis {...axis} dataKey={category} tickFormatter={format} minTickGap={16} interval="preserveStartEnd" />}
        {horizontal
          ? <YAxis {...axis} type="category" dataKey={category} width={104} interval={0}
              tickFormatter={value => value.length > 13 ? value.slice(0, 12) + '…' : value} />
          : <YAxis {...axis} allowDecimals={false} width={44} />}
        <Tooltip labelFormatter={format ? value => format(String(value)) : undefined} isAnimationActive={false}
          cursor={{ fill: palette.action.hover, stroke: palette.text.secondary }}
          contentStyle={{ backgroundColor: palette.background.paper, color: palette.text.primary, borderColor: palette.divider,
            borderRadius: shape.borderRadius, boxShadow: shadows[2], whiteSpace: 'normal', maxWidth: '70vw', overflowWrap: 'anywhere' }}
          itemStyle={{ color: palette.text.primary }} />
        {series.length > 1 && <Legend formatter={name => <span style={{ color: palette.text.primary }}>{name}</span>} />}
        {kind === 'area' ? <Area type="monotone" dataKey={series[0].key} name={series[0].name} stroke={valueColor}
          fill={valueColor} fillOpacity={0.18} strokeWidth={2} isAnimationActive={false} /> :
          kind === 'line' ? <Line type="monotone" dataKey={series[0].key} name={series[0].name} stroke={valueColor}
            dot={{ r: 3, fill: valueColor }} strokeWidth={2} isAnimationActive={false} /> :
          series.map(({ key, name, tone }) => <Bar key={key} dataKey={key} name={name} fill={palette[tone].main}
            radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} isAnimationActive={false} />)}
      </Chart>
    </ResponsiveContainer>
    <Box component="details" sx={{ mt: 1 }}>
      <Typography component="summary" variant="body2" id={id}
        sx={{ cursor: 'pointer', color: 'primary.main', py: 1, display: 'list-item' }}>View data for {title}</Typography>
      <TableContainer tabIndex={0} role="region" aria-labelledby={id} sx={{ maxHeight: 360 }}>
        <Table size="small" stickyHeader aria-label={title}>
          <TableHead><TableRow>
            <TableCell>{categoryLabel}</TableCell>
            {series.map(s => <TableCell key={s.key} align="right">{s.name}</TableCell>)}
          </TableRow></TableHead>
          <TableBody>{data.map((row, i) => <TableRow key={i}>
            <TableCell component="th" scope="row">{String(row[category])}</TableCell>
            {series.map(s => <TableCell key={s.key} align="right">{String(row[s.key])}</TableCell>)}
          </TableRow>)}</TableBody>
        </Table>
      </TableContainer>
    </Box>
  </>;
}
