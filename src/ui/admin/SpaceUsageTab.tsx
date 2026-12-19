import * as React from 'react';
import { FormControl, Grid, InputLabel, MenuItem, Select, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { getSpaceUsage, getSpaceUsageDateRange } from 'api/spaceUsage';
import { AnalyticsChart, formatMonth, useAnalyticsData } from './AnalyticsChart';

const formatDayLabel = (date: string) =>
  new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

type GranularityMode = 'month' | 'day' | 'rolling30';

export default function SpaceUsageTab() {
  const [mode, setMode] = React.useState<GranularityMode>('month');
  const [selectedYear, setYear] = React.useState<number>();
  const [month, setMonth] = React.useState<number | ''>('');
  const { data: range, status: rangeStatus } = useAnalyticsData(getSpaceUsageDateRange, 'available years');
  const year = selectedYear ?? range?.latest_year ?? new Date().getFullYear();
  const yearOptions = range ? Array.from({ length: range.latest_year - range.earliest_year + 1 },
    (_, i) => range.latest_year - i) : [year];

  const load = React.useCallback(() => {
    if (mode === 'rolling30') return getSpaceUsage({ granularity: 'day', rolling: '30' });
    if (mode === 'day') return getSpaceUsage({ granularity: 'day', year, month: month || undefined });
    return getSpaceUsage({ granularity: 'month', year });
  }, [mode, year, month]);
  const { data, status } = useAnalyticsData(load, 'space usage');
  const isDay = mode !== 'month';

  return (
    <Grid container spacing={3}>
      {/* Mode toggle */}
      <Grid size={{ xs: 12 }}>
        <Grid container spacing={2} alignItems='center'>
          <Grid>
            <ToggleButtonGroup aria-label="Usage interval" sx={{ maxWidth: "100%", flexWrap: "wrap" }} value={mode} exclusive size='small' onChange={(_, v) => v && setMode(v)}>
              <ToggleButton value='month'>Monthly</ToggleButton>
              <ToggleButton value='day'>Daily</ToggleButton>
              <ToggleButton value='rolling30'>Rolling 30 Days</ToggleButton>
            </ToggleButtonGroup>
          </Grid>

          {/* Year selector — hidden for rolling30 */}
          {mode !== 'rolling30' && (
            <Grid size={{ xs: 12, sm: 4, md: 3 }}>
              <FormControl fullWidth size='small'>
                <InputLabel id="usage-year-label">Year</InputLabel>
                <Select labelId="usage-year-label" value={year} label='Year' onChange={e => { setYear(e.target.value as number); setMonth(''); }}>
                  {yearOptions.map(y => <MenuItem key={y} value={y}>{y}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
          )}

          {/* Month selector — only for daily view */}
          {mode === 'day' && (
            <Grid size={{ xs: 12, sm: 4, md: 3 }}>
              <FormControl fullWidth size='small'>
                <InputLabel id="usage-month-label" shrink>Month</InputLabel>
                <Select labelId="usage-month-label" displayEmpty value={month} label='Month' onChange={e => setMonth(e.target.value as number | '')}>
                  <MenuItem value=''>All months</MenuItem>
                  {Array.from({ length: 12 }, (_, i) => (
                    <MenuItem key={i + 1} value={i + 1}>
                      {new Date(2000, i).toLocaleDateString('en-US', { month: 'long' })}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

        </Grid>
      </Grid>
      {mode !== 'rolling30' && rangeStatus && <Grid size={12}>{rangeStatus}</Grid>}
      {status && <Grid size={12}>{status}</Grid>}
      {data && <Grid size={12}>
        <Typography variant="h6" component="h2" gutterBottom>
          Unique Member Door Checkins
          {mode === 'rolling30' ? ' — Last 30 Days' : mode === 'day' ? ' — Daily' : ' — Monthly'}
        </Typography>
        {data.length ? <>
          <Typography variant="body2" color="text.secondary">
            Peak unique members in a single {isDay ? 'day' : 'month'}: <strong>{Math.max(...data.map(d => d.unique_members))}</strong>
          </Typography>
          <AnalyticsChart title="unique member checkins" kind="area" category="date" categoryLabel={isDay ? 'Day' : 'Month'}
            format={isDay ? formatDayLabel : formatMonth} data={data}
            series={[{ key: 'unique_members', name: 'Unique Members', tone: 'primary' }]} />
        </> : <Typography variant="body2" color="text.secondary">
          No checkin data found for this range.{range && ` Checkin data goes back to ${range.earliest_year}.`}
        </Typography>}
      </Grid>}
      <Grid size={12}>
        <Typography variant="caption" color="text.secondary">
          Counts unique members per {isDay ? 'day' : 'month'} based on door access card scans.
          One entry per member per day regardless of how many times they entered.
        </Typography>
      </Grid>
    </Grid>
  );
}
