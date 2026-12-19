import * as React from 'react';
import { Card, CardContent, Grid, MenuItem, Paper, Tab, Tabs, TextField, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import ActiveFobsTab from './ActiveFobsTab';
import SpaceUsageTab from './SpaceUsageTab';
import { AnalyticsChart, formatMonth, useAnalyticsData } from './AnalyticsChart';
import {
  getAnalyticsSummary, getMemberGrowth, getMemberLosses, getActiveMembers, getVolunteerSummaryAnalytics,
  MemberGrowthPoint, MemberLossPoint,
} from 'api/analytics';

const currentYear = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: currentYear - 2015 }, (_, i) => currentYear - i);

// Combines separate new/lost-by-month series (which may not share the same
// set of months) into one row per month for a grouped bar chart.
const mergeGrowthAndLoss = (growth: MemberGrowthPoint[], losses: MemberLossPoint[]) => {
  const byMonth = new Map<string, { month: string; newCount: number; lostCount: number }>();
  growth.forEach(({ month, count }) => {
    byMonth.set(month, { month, newCount: count, lostCount: byMonth.get(month)?.lostCount ?? 0 });
  });
  losses.forEach(({ month, count }) => {
    const existing = byMonth.get(month);
    if (existing) {
      existing.lostCount = count;
    } else {
      byMonth.set(month, { month, newCount: 0, lostCount: count });
    }
  });
  return Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
};

const StatCard: React.FC<{ label: string; value: number | string; color?: string }> = ({ label, value, color = 'primary.main' }) => (
  <Card variant="outlined" sx={{ height: '100%' }}>
    <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
      <Typography component="div" variant="h4" sx={{ color, fontWeight: 700, fontSize: { xs: '1.5rem', sm: '2rem' } }}>{value}</Typography>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
    </CardContent>
  </Card>
);

function YearFilter({ year, setYear }: { year: number | ''; setYear: (year: number | '') => void }) {
  return <Grid size={{ xs: 12, sm: 4 }}>
    <TextField select fullWidth size="small" label="Year" slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
      value={year} onChange={event => setYear(event.target.value === '' ? '' : Number(event.target.value))}>
      <MenuItem value="">All time</MenuItem>
      {YEAR_OPTIONS.map(y => <MenuItem key={y} value={y}>{y}</MenuItem>)}
    </TextField>
  </Grid>;
}

function MemberGrowthTab() {
  const [year, setYear] = React.useState<number | ''>('');
  const load = React.useCallback(async () => {
    const params = year ? { year } : {};
    const [growth, losses, active] = await Promise.all([
      getMemberGrowth(params), getMemberLosses(params), getActiveMembers({ ...params, granularity: 'month' }),
    ]);
    if (!growth.data || !losses.data || !active.data) return {};
    return { data: { changes: mergeGrowthAndLoss(growth.data, losses.data), active: active.data } };
  }, [year]);
  const { data, status } = useAnalyticsData(load, 'membership activity');
  return <Grid container spacing={3}>
    <YearFilter year={year} setYear={setYear} />
    {status && <Grid size={12}>{status}</Grid>}
    {data && <>
      <Grid size={12}>
        <Typography component="h2" variant="h6" gutterBottom>New vs. Lost Members per Month</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Lost members are counted after their memberships expire without renewal.
        </Typography>
        {data.changes.length ? <AnalyticsChart title="membership changes" category="month" categoryLabel="Month"
          data={data.changes} format={formatMonth} series={[
            { key: 'newCount', name: 'New Members', tone: 'primary' },
            { key: 'lostCount', name: 'Lost Members', tone: 'secondary' },
          ]} /> : <Typography color="text.secondary">No membership changes for this period.</Typography>}
      </Grid>
      <Grid size={12}>
        <Typography component="h2" variant="h6">Activated Member Count Over Time</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Members with an unexpired membership and activated fob, tracked monthly.
        </Typography>
        {data.active.length ? <AnalyticsChart title="activated members" kind="line" category="date" categoryLabel="Month"
          data={data.active} format={formatMonth} series={[{ key: 'count', name: 'Activated Members', tone: 'primary' }]} />
          : <Typography color="text.secondary">No snapshot data available for this range. The daily snapshot job must have run to populate this chart.</Typography>}
      </Grid>
    </>}
  </Grid>;
}

function VolunteerAnalyticsTab() {
  const [year, setYear] = React.useState<number | ''>('');
  const load = React.useCallback(() => getVolunteerSummaryAnalytics(year ? { year } : {}), [year]);
  const { data, status } = useAnalyticsData(load, 'volunteer activity');
  return <Grid container spacing={3}>
    <YearFilter year={year} setYear={setYear} />
    {status && <Grid size={12}>{status}</Grid>}
    {data && <>
      {data.total_credits === 0 && <Grid size={12}><Typography color="text.secondary">
        {year ? `No volunteer credits found for ${year}. Try selecting a different year or "All time".` : 'No volunteer credits recorded yet.'}
      </Typography></Grid>}
      <Grid container size={12} spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}><StatCard label="Credits Issued" value={data.total_credits} /></Grid>
        <Grid size={{ xs: 12, sm: 4 }}><StatCard label="Total Credit Value" value={data.total_credit_value.toFixed(1)} /></Grid>
        <Grid size={{ xs: 12, sm: 4 }}><StatCard label="Pending Credits" value={data.pending_credits} color="warning.main" /></Grid>
      </Grid>
      <Grid size={12}>
        <Typography component="h2" variant="h6" gutterBottom>Credits Issued per Month</Typography>
        {data.credits_by_month.length ? <AnalyticsChart title="issued credits" category="month" categoryLabel="Month"
          data={data.credits_by_month} format={formatMonth} series={[
            { key: 'count', name: 'Credits', tone: 'primary' }, { key: 'total_value', name: 'Credit Value', tone: 'success' },
          ]} /> : <Typography color="text.secondary">No credit data for this period.</Typography>}
      </Grid>
      <Grid size={12}>
        <Typography component="h2" variant="h6" gutterBottom>Tasks Completed per Month</Typography>
        {data.tasks_by_month.length ? <AnalyticsChart title="completed tasks" category="month" categoryLabel="Month"
          data={data.tasks_by_month} format={formatMonth} series={[{ key: 'count', name: 'Tasks Completed', tone: 'primary' }]} />
          : <Typography color="text.secondary">No completed tasks for this period.</Typography>}
      </Grid>
      <Grid size={12}>
        <Typography component="h2" variant="h6" gutterBottom>Top Volunteers</Typography>
        {data.top_volunteers.length ? <AnalyticsChart title="top volunteers" kind="horizontal" category="name" categoryLabel="Volunteer"
          data={data.top_volunteers} series={[{ key: 'value', name: 'Credit Value', tone: 'primary' }]} />
          : <Typography color="text.secondary">No volunteer data for this period.</Typography>}
      </Grid>
    </>}
  </Grid>;
}

const tabs = { members: 'Membership', volunteer: 'Volunteer', space: 'Space Usage', fobs: 'Active Fobs' };

export default function AdminAnalyticsPage() {
  const [query, setQuery] = useSearchParams();
  const selected = query.get('tab');
  const tab = Object.keys(tabs).includes(selected) ? selected : 'members';
  const { data: summary, status } = useAnalyticsData(getAnalyticsSummary, 'analytics summary');

  return (
    <Grid container spacing={3} justifyContent="center">
      <Grid size={{ xs: 12, md: 10 }}>
        <Typography component="h1" variant="h5" gutterBottom>Analytics</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {tab === 'fobs' ? 'Current fob access and upcoming expirations.' : 'Membership and volunteer activity over a rolling 30 day window.'}
        </Typography>
        {status}
        {/* Summary stat cards */}
        {summary && (
          <Grid container spacing={2} style={{ marginBottom: 24 }}>
            <Grid size={{ xs: 6, sm: 4, lg: 2 }}>
              <StatCard label='Active Members' value={summary.totalMembers} />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, lg: 2 }}>
              <StatCard label='New This Month' value={summary.newMembers} />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, lg: 2 }}>
              <StatCard label='Lost This Month' value={summary.lostMembers} color={summary.lostMembers > 0 ? 'error.main' : 'success.main'} />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, lg: 2 }}>
              <StatCard label='Subscribed' value={summary.subscribedMembers} />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, lg: 2 }}>
              <StatCard label='Past Due' value={summary.pastDueInvoices} color={summary.pastDueInvoices > 0 ? 'error.main' : 'success.main'} />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, lg: 2 }}>
              <StatCard label='Refunds Pending' value={summary.refundsPending} color={summary.refundsPending > 0 ? 'warning.main' : 'success.main'} />
            </Grid>
          </Grid>
        )}

        <Tabs value={tab} onChange={(_, value) => {
          if (value === 'members') query.delete('tab');
          else query.set('tab', value);
          setQuery(query, { replace: true });
        }} aria-label="Analytics sections"
          variant="scrollable" scrollButtons="auto" sx={{ mb: 2 }}>
          {Object.entries(tabs).map(([key, label]) => <Tab key={key} id={`analytics-tab-${key}`}
            value={key} label={label} aria-controls="analytics-panel" />)}
        </Tabs>
        <Paper role="tabpanel" id="analytics-panel" aria-labelledby={`analytics-tab-${tab}`} sx={{ p: { xs: 1.5, sm: 3 } }}>
          {tab === 'members' && <MemberGrowthTab />}
          {tab === 'volunteer' && <VolunteerAnalyticsTab />}
          {tab === 'fobs' && <ActiveFobsTab />}
          {tab === 'space' && <SpaceUsageTab />}
        </Paper>
      </Grid>
    </Grid>
  );
}
