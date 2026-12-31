// @ts-nocheck
import TicketLimitSetting from "ui/fixTickets/TicketLimitSetting";
import { giftReadiness } from 'api/giftCertificates';
import { useGiftRequest } from 'ui/gifts/hooks';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Switch,
  FormControlLabel,
  Button,
  CircularProgress,
  Divider,
  Tabs,
  Tab,
  TextField,
  IconButton,
  InputAdornment,
  Select,
  MenuItem,
  FormControl,
  Alert,
  Tooltip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';
import RefreshIcon from '@mui/icons-material/Refresh';
import RestoreIcon from '@mui/icons-material/Restore';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';

import { Routing } from 'app/constants';
import {
  getSystemConfigs,
  updateSystemFlag,
  updateSystemSetting,
  runSystemJob,
  getBraintreeDiscounts,
  SystemConfigData,
  JobStatus,
  BraintreeDiscount,
  getExternalTemplates,
  runExternalTemplateAction,
  ExternalTemplateStatus,
} from 'api/systemConfig';
import { useCapabilities } from 'app/permissions';
import WelcomePiStations from './WelcomePiStations';
import { softTone } from 'ui/common/statusColors';

type TabKey = 'slack' | 'volunteer' | 'reservations' | 'jobs' | 'security' | 'templates' | 'stations';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'slack',     label: 'Slack' },
  { key: 'volunteer', label: 'Volunteer' },
  { key: 'reservations', label: 'Reservations' },
  { key: 'jobs',      label: 'Jobs' },
  { key: 'security',  label: 'Security' },
  { key: 'stations', label: 'WelcomePi Stations' },
  { key: 'templates', label: 'Templates' },
];

const JOB_LABELS: Record<string, string> = {
  slack_sync:      'Slack User Sync',
  slack_profile_sync: 'Slack Profile Sync',
  slack_channel_cache: 'Slack Channel Cache',
  member_review:   'Member Review',
  invoice_review:  'Invoice Review',
  garbage_collect: 'Garbage Collector',
  db_backup:       'Database Backup',
  card_expiration_check: 'Card on File Expiration Check',
  reservation_canvas_rebuild: 'Reservation Canvas Rebuild',
  reservation_slack_announcements: 'Daily Reservation Announcements',
  member_provisioning_reconciliation: 'Member Provisioning Reconciliation',
  volunteer_event_reminder: 'Volunteer Event Reminders',
  checkout_request_reminder: 'Checkout Request Reminders',
  checkout_request_digest: 'Checkout Request Digest',
  google_events_sync: 'Sync Google Calendar',
  checkout_expiration_notice: 'Checkout Expiration Notices',
  member_reminders: 'Member Reminder Emails',
  rental_vacating_check: 'Rental Vacating Reminder',
  weekly_membership_report: 'Weekly Membership Report',
  weekly_usage_report: 'Weekly Usage Report',
};

const JOB_DESCRIPTIONS: Record<string, string> = {
  slack_sync:      'Bulk syncs Slack workspace users to member records by matching email. Use Run Now after onboarding a batch of new members.',
  slack_profile_sync: 'Updates the Slack profile status field for members whose memberships expired since the last sync.',
  slack_channel_cache: 'Clears and rebuilds the Redis cache of public Slack channel IDs, topics, and purposes. Runs monthly, on the configured day, via a daily scheduled check.',
  member_review:   'Reviews membership statuses and sends a weekly summary report to Slack.',
  invoice_review:  'Reviews invoice statuses, flags past due accounts, and reports to the treasurer channel.',
  garbage_collect: 'Cleans up old Redis invoicing cache keys from the previous month. Runs monthly, on the configured day, via a daily scheduled check.',
  db_backup:       'Backs up the MongoDB database to Google Drive.',
  card_expiration_check: 'Finds active members with payment cards expiring this month, caches the results, and sends Slack notifications. Runs monthly, on the configured day, via a daily scheduled check.',
  reservation_canvas_rebuild: "Refreshes reservation canvases and owner access, volunteer canvases and existing checkout canvases. Rebuilds Open Tickets last when the ticket channel is separate.",
  reservation_slack_announcements: 'Posts today’s shop and tool reservations from 7 AM Eastern, then updates the same channel summaries as bookings change. An external scheduler checks every ten minutes. Empty invitations follow each shop’s setting.',
  member_provisioning_reconciliation: 'Reconciles Slack/Google Drive provisioning state for all initialized members. Runs hourly.',
  volunteer_event_reminder: 'Sends reminder notifications for upcoming volunteer events. Runs daily.',
  checkout_request_reminder: 'Posts a still-waiting reminder in the Resource Managers channel for checkout requests open 5 or more days, repeating every 5 days until resolved. Runs daily.',
  google_events_sync: 'Refresh the Events browser and clean up private event holds older than 24 hours.',
  checkout_expiration_notice: 'Sends grouped Slack and email warnings for upcoming checkout expiration, plus final expired notices. Runs only when invoked here or from the CLI.',
  checkout_request_digest: 'Sends each resource manager and approver a daily DM listing the open checkout requests they can act on, grouped by requester with the age of each request. Runs daily.',
  rental_vacating_check: 'Posts one list to Members Relations of rentals still vacating after their end date and rentals a member says they have vacated, until staff verify the space is empty and release them. Never changes a rental. Runs daily.',
  member_reminders: 'Sends the two member reminder emails (and a Slack DM) that are switched on above: the key fob reminder for members who paid but have no fob, and the finish-joining reminder for new signups. Runs daily.',
  weekly_membership_report: 'Posts the renewal list to the Membership channel and the report to Members Relations. The schedule checks daily and posts only on Saturdays; Run Now posts on any day. Nothing is posted while the switch above is off.',
  weekly_usage_report: 'Posts the monthly active-member count to the Membership channel. The schedule checks daily and posts only on Wednesdays; Run Now posts on any day. Nothing is posted while the switch above is off.',
};

const formatDate = (dateStr: string | null): string => {
  if (!dateStr) return 'Never';
  return new Date(dateStr).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
};

// ── Editable Setting Row ──────────────────────────────────────────────────────

interface SettingRowProps {
  label: string;
  description?: string;
  settingKey: string;
  value: string;
  onSave: (key: string, value: string) => Promise<void>;
  saving: boolean;
  validate?: (value: string) => string;
}

export const validateTicketBountyLimit = (value: string) =>
  /^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim()) && Number.isFinite(Number(value)) && Number(value) >= 0.5
    ? '' : 'Enter a number of at least 0.5.';

// The server reads this with Ruby's Integer(), which parses a leading zero as octal ("030" would save
// 24 minutes), so only a plain positive whole number is accepted.
export const validateIdleTimeoutMinutes = (value: string) =>
  /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))
    ? '' : 'Enter a whole number of minutes, at least 1, with no leading zero.';

export const DEFAULT_IDLE_TIMEOUT_MINUTES = '30';

export const MAX_REMINDER_DAYS = 14;
export const DEFAULT_REMINDER_DAYS = '7';

// The PDF uses WinAnsi. Reject unsupported glyphs before saving.
export const validateGiftAuthorizer = (value: string) =>
  /^[\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]{0,80}$/.test(value)
    ? '' : 'Use one line of up to 80 printable Western European characters.';

export const validateOrientationUrl = (value: string) => {
  const url = value.trim();
  if (!url) return '';
  try {
    const parsed = new URL(url);
    if (/^https?:\/\/[^/]/i.test(url) && !/[\s<>|\\]/.test(url) && !parsed.username && !parsed.password) return '';
  } catch { /* Show the inline validation message below. */ }
  return 'Enter an HTTP or HTTPS URL without credentials, or clear the field.';
};

// Reminder days keep the second reminder inside the 30 day cutoff.
export const validateReminderDays = (value: string) =>
  /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_REMINDER_DAYS
    ? '' : `Enter a whole number from 1 to ${MAX_REMINDER_DAYS}.`;

export const SettingRow: React.FC<SettingRowProps> = ({ label, description, settingKey, value, onSave, saving, validate }) => {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft]     = React.useState(value);
  const [saveError, setSaveError] = React.useState('');
  const [pending, setPending] = React.useState(false);
  const savingRef = React.useRef(false);
  const validationError = validate?.(draft) || '';
  const busy = saving || pending;

  React.useEffect(() => { setDraft(value); }, [value]);

  const handleSave = async () => {
    if (saving || savingRef.current || validationError) return;
    savingRef.current = true; setPending(true); setSaveError('');
    try {
      await onSave(settingKey, draft);
      setEditing(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save. Please try again.');
    } finally {
      savingRef.current = false; setPending(false);
    }
  };

  const handleCancel = () => {
    setSaveError('');
    setDraft(value);
    setEditing(false);
  };

  return (
    <Grid container alignItems='center' spacing={1} style={{ marginBottom: 12 }}>
      <Grid size={{ xs: 12, sm: 4 }}>
        <Typography variant='body1'>{label}</Typography>
        {description && (
          <Typography variant='caption' color='textSecondary'>{description}</Typography>
        )}
      </Grid>
      <Grid size={{ xs: 12, sm: 8 }}>
        {editing ? (
          <TextField
            label={label}
            value={draft}
            onChange={e => { setDraft(e.target.value); setSaveError(''); }}
            error={!!(validationError || saveError)}
            helperText={validationError || saveError}
            size='small'
            variant='outlined'
            fullWidth
            disabled={busy}
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position='end'>
                    <IconButton aria-label={`Save ${label}`} title={`Save ${label}`} size='medium' onClick={handleSave} disabled={busy || !!validationError}>
                      {busy ? <CircularProgress size={16} /> : <SaveIcon />}
                    </IconButton>
                    <IconButton aria-label={`Cancel editing ${label}`} title={`Cancel editing ${label}`} size='medium' onClick={handleCancel} disabled={busy}>
                      <CancelIcon fontSize='small' />
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
        ) : (
          <Grid container alignItems='center' spacing={1}>
            <Grid>
              <Typography variant='body2' style={{ fontFamily: 'monospace' }}>
                {value || <span style={{ color: 'var(--color-text-secondary)' }}>not set</span>}
              </Typography>
            </Grid>
            <Grid>
              <IconButton aria-label={`Edit ${label}`} title={`Edit ${label}`} size='medium' onClick={() => { setSaveError(''); setEditing(true); }}>
                <EditIcon fontSize='small' />
              </IconButton>
            </Grid>
          </Grid>
        )}
      </Grid>
    </Grid>
  );
};

// ── Discount Select Row ───────────────────────────────────────────────────────
// Fetches available Braintree discounts and renders a dropdown.
// "No Credit" (empty string) is always the first option and the default.
// Selecting a discount saves the discount ID to SystemConfig and posts
// audit notifications to Slack (handled server-side).

interface DiscountSelectRowProps {
  label: string;
  description?: string;
  settingKey: string;
  currentId: string;
  onSave: (key: string, value: string) => Promise<void>;
  saving: boolean;
}

const DiscountSelectRow: React.FC<DiscountSelectRowProps> = ({
  label, description, settingKey, currentId, onSave, saving
}) => {
  const [discounts, setDiscounts]   = React.useState<BraintreeDiscount[]>([]);
  const [loadingDiscounts, setLoadingDiscounts] = React.useState(true);
  const [fetchError, setFetchError] = React.useState('');
  const [saveError, setSaveError] = React.useState('');

  React.useEffect(() => {
    getBraintreeDiscounts().then(result => {
      if ((result as any).error) {
        setFetchError('Failed to load discounts from Braintree.');
      } else {
        const data = (result as any).data;
        setDiscounts(Array.isArray(data) ? data : []);
      }
      setLoadingDiscounts(false);
    });
  }, []);

  const handleChange = async (newId: string) => {
    setSaveError('');
    try { await onSave(settingKey, newId); }
    catch (error) { setSaveError(error instanceof Error ? error.message : 'Unable to save. Please try again.'); }
  };

  const formatOption = (d: BraintreeDiscount): string => {
    const amount = d.amount ? ` — $${Number(d.amount).toFixed(2)}/mo` : '';
    return (d.description || d.name) + amount;
  };

  return (
    <Grid container alignItems='center' spacing={1} style={{ marginBottom: 12 }}>
      <Grid size={{ xs: 12, sm: 4 }}>
        <Typography variant='body1'>{label}</Typography>
        {description && (
          <Typography variant='caption' color='textSecondary'>{description}</Typography>
        )}
      </Grid>
      <Grid size={{ xs: 12, sm: 8 }}>
        {loadingDiscounts ? (
          <CircularProgress size={20} />
        ) : fetchError ? (
          <Typography variant='body2' color='error'>{fetchError}</Typography>
        ) : (
          <FormControl fullWidth size='small'>
            <Select
              inputProps={{ "aria-label": label }}
              value={currentId || ''}
              onChange={e => handleChange(e.target.value as string)}
              disabled={saving}
              displayEmpty
              variant='outlined'
            >
              <MenuItem value=''>
                <em>No Credit</em>
              </MenuItem>
              {discounts.map(d => (
                <MenuItem key={d.id} value={d.id}>
                  {formatOption(d)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
        {saving && (
          <CircularProgress size={14} style={{ marginLeft: 8, verticalAlign: 'middle' }} />
        )}
        {saveError && <Alert severity='error'>{saveError}</Alert>}
      </Grid>
    </Grid>
  );
};

// ── Slack Tab ─────────────────────────────────────────────────────────────────

interface SlackTabProps {
  config: SystemConfigData;
  onFlagToggle: (key: string, current: boolean) => void;
  onSettingSave: (key: string, value: string) => Promise<void>;
  togglingFlag: string | null;
  savingKey: string | null;
  onRunJob: (key: string) => void;
  runningJob: string | null;
  jobMessage: Record<string, string>;
  onNavigateToConflicts: () => void;
}

export const SlackTab: React.FC<SlackTabProps> = ({
  config, onFlagToggle, onSettingSave, togglingFlag, savingKey, onRunJob, runningJob, jobMessage,
  onNavigateToConflicts
}) => {
  const slackSyncJob = config.jobs.find(j => j.key === 'slack_sync');
  const slackCacheJob = config.jobs.find(j => j.key === 'slack_channel_cache');

  return (
    <Grid container spacing={3}>
      {/* Channel names */}
      <Grid size={{ xs: 12 }}>
        <Card>
          <CardHeader title='Slack Channels' subheader='Channel names (without #) used for notifications.' />
          <Divider />
          <CardContent>
            <SettingRow
              label='Treasurer Channel'
              description='Billing alerts, discount notifications'
              settingKey='slack_channel_treasurer'
              value={config.slack.slack_channel_treasurer}
              onSave={onSettingSave}
              saving={savingKey === 'slack_channel_treasurer'}
            />
            <Divider style={{ margin: '8px 0' }} />
            <SettingRow
              label='RM Channel'
              description='Resource manager notifications; default: resource_managers'
              settingKey='slack_channel_rm'
              value={config.slack.slack_channel_rm}
              onSave={onSettingSave}
              saving={savingKey === 'slack_channel_rm'}
            />
            <Divider style={{ margin: '8px 0' }} />
            <SettingRow
              label='Members Relations Channel'
              description='Membership and volunteer approval alerts; default: members_relations'
              settingKey='slack_channel_admin'
              value={config.slack.slack_channel_admin}
              onSave={onSettingSave}
              saving={savingKey === 'slack_channel_admin'}
            />
            <Divider style={{ margin: '8px 0' }} />
            <SettingRow
              label='Logs Channel'
              description='System logs, unlinked user alerts'
              settingKey='slack_channel_logs'
              value={config.slack.slack_channel_logs}
              onSave={onSettingSave}
              saving={savingKey === 'slack_channel_logs'}
            />
            <Divider style={{ margin: '8px 0' }} />
            <SettingRow
              label='Upcoming Events Channel'
              description='Eventbrite announcements and daily Google Calendar and Eventbrite reminders. Blank uses upcoming-events. Existing messages stay in their original channel.'
              settingKey='slack_channel_upcoming_events'
              value={config.slack.slack_channel_upcoming_events || 'upcoming-events'}
              onSave={onSettingSave}
              saving={savingKey === 'slack_channel_upcoming_events'}
            />
            <Divider style={{ margin: '8px 0' }} />
            <SettingRow
              label='New Members Channel'
              description='Welcome messages for new Slack members'
              settingKey='slack_channel_new_members'
              value={config.slack.slack_channel_new_members}
              onSave={onSettingSave}
              saving={savingKey === 'slack_channel_new_members'}
            />
            <Divider style={{ margin: '8px 0' }} />
            <SettingRow
              label='Membership Channel'
              description='Open channel for the weekly renewal list (names and dates only); blank uses membership'
              settingKey='slack_channel_membership'
              value={config.slack.slack_channel_membership || 'membership'}
              onSave={onSettingSave}
              saving={savingKey === 'slack_channel_membership'}
            />
            <Divider style={{ margin: '8px 0' }} />
            <SettingRow
              label='Fix Tickets Channel'
              description='Channel where new and updated /fix tickets are announced'
              settingKey='slack_channel_tickets'
              value={config.slack.slack_channel_tickets}
              onSave={onSettingSave}
              saving={savingKey === 'slack_channel_tickets'}
            />
            <Typography variant='caption' color='textSecondary'>
              Uses SLACK_TICKETS_CHANNEL until overridden. Save a blank value to disable announcements.
              If this is the RM Channel, each announcement appears once.
            </Typography>
            <Typography variant='body2' color='textSecondary' sx={{ mt: 1 }}>
              If the channels differ, everyone in the Fix Tickets Channel can read the Open Tickets canvas.
              It includes descriptions from private tickets and omits submitter names.
            </Typography>
            <Divider style={{ margin: '8px 0' }} />
            <SettingRow
              label='Volunteer Pending Channel'
              description='Notified when a task is awaiting verification'
              settingKey='volunteer_pending_slack_channel'
              value={config.slack.volunteer_pending_slack_channel}
              onSave={onSettingSave}
              saving={savingKey === 'volunteer_pending_slack_channel'}
            />
          </CardContent>
        </Card>
      </Grid>

      {/* Slack public-channel cache */}
      <Grid size={{ xs: 12 }}>
        <Card>
          <CardHeader
            title='Slack Channel Cache'
            subheader='Redis cache of public Slack channel IDs, topics, and purposes.'
          />
          <Divider />
          <CardContent>
            <Grid container alignItems='center' spacing={2}>
              <Grid size={{ xs: 12, sm: 3 }}>
                <Typography variant='caption' color='textSecondary'>Channels cached</Typography>
                <Typography variant='body1'>
                  {config.slack.channel_cache.available
                    ? config.slack.channel_cache.total_channels
                    : 'Unavailable'}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Typography variant='caption' color='textSecondary'>Last update</Typography>
                <Typography variant='body2'>
                  {formatDate(config.slack.channel_cache.last_updated_at)}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 5 }}>
                <Button
                  variant='outlined'
                  color='primary'
                  startIcon={runningJob === 'slack_channel_cache'
                    ? <CircularProgress size={14} />
                    : <PlayArrowIcon />}
                  disabled={!!runningJob}
                  onClick={() => onRunJob('slack_channel_cache')}
                >
                  Clear and Rebuild Cache
                </Button>
                {slackCacheJob?.last_run_status === 'failure' && (
                  <Chip
                    icon={<ErrorIcon />}
                    label='Last rebuild failed'
                    size='small'
                    sx={[softTone('error'), { ml: 1 }]}
                  />
                )}
                {jobMessage['slack_channel_cache'] && (
                  <Typography variant='caption' color='textSecondary' display='block' style={{ marginTop: 4 }}>
                    {jobMessage['slack_channel_cache']}
                  </Typography>
                )}
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      {/* Slack sync */}
      <Grid size={{ xs: 12 }}>
        <Card>
          <CardHeader title='Slack User Sync' subheader='Sync Slack workspace users to member records.' />
          <Divider />
          <CardContent>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={config.flags.slack_sync_enabled}
                    onChange={() => onFlagToggle('slack_sync_enabled', config.flags.slack_sync_enabled)}
                    disabled={togglingFlag === 'slack_sync_enabled'}
                    color='primary'
                  />
                }
                label={
                  <span>
                    <Typography variant='body1' component='span'>Enable Scheduled Sync</Typography>
                    <Typography variant='body2' color='textSecondary' component='p'>
                      When enabled, syncs run on demand. Use Run Now below for a full workspace sync.
                    </Typography>
                  </span>
                }
              />
              <Button variant='outlined' size='small' onClick={onNavigateToConflicts} style={{ marginTop: 8, whiteSpace: 'normal' }}>
                Resolve Slack Conflicts
              </Button>
            </div>
            <Divider style={{ margin: '12px 0' }} />
            <FormControlLabel
              control={
                <Switch
                  checked={config.flags.slack_profile_sync_enabled}
                  onChange={() => onFlagToggle('slack_profile_sync_enabled', config.flags.slack_profile_sync_enabled)}
                  disabled={togglingFlag === 'slack_profile_sync_enabled'}
                  color='primary'
                />
              }
              label={
                <span>
                  <Typography variant='body1' component='span'>Enable Scheduled Profile Sync</Typography>
                  <Typography variant='body2' color='textSecondary' component='p'>
                    When enabled, expired member Slack profile status updates run automatically at 7:00 AM.
                  </Typography>
                </span>
              }
            />
            {slackSyncJob && (
              <Grid container alignItems='center' spacing={2} style={{ marginTop: 12 }}>
                <Grid>
                  <Typography variant='caption' color='textSecondary'>
                    Last run: {formatDate(slackSyncJob.last_run_at)}
                  </Typography>
                </Grid>
                <Grid>
                  {slackSyncJob.last_run_status === 'success' && (
                    <Chip icon={<CheckCircleIcon />} label='Success' size='small' sx={softTone('success')} />
                  )}
                  {slackSyncJob.last_run_status === 'failure' && (
                    <Chip icon={<ErrorIcon />} label='Failed' size='small' sx={softTone('error')} />
                  )}
                </Grid>
                <Grid>
                  <Button
                    variant='outlined'
                    size='small'
                    color='primary'
                    startIcon={runningJob === 'slack_sync' ? <CircularProgress size={14} /> : <PlayArrowIcon />}
                    disabled={!!runningJob}
                    onClick={() => onRunJob('slack_sync')}
                  >
                    Run Now
                  </Button>
                  {jobMessage['slack_sync'] && (
                    <Typography variant='caption' color='textSecondary' display='block' style={{ marginTop: 4 }}>
                      {jobMessage['slack_sync']}
                    </Typography>
                  )}
                </Grid>
              </Grid>
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
};

// ── Volunteer Tab ─────────────────────────────────────────────────────────────

interface VolunteerTabProps {
  config: SystemConfigData;
  onFlagToggle: (key: string, current: boolean) => void;
  onSettingSave: (key: string, value: string) => Promise<void>;
  togglingFlag: string | null;
  savingKey: string | null;
}

const VolunteerTab: React.FC<VolunteerTabProps> = ({
  config, onFlagToggle, onSettingSave, togglingFlag, savingKey
}) => (
  <Grid container spacing={3}>
    <Grid size={{ xs: 12 }}>
      <Card>
        <CardHeader
          title='Credit Thresholds'
          subheader='Controls how credits translate into Braintree billing cycle discounts.'
        />
        <Divider />
        <CardContent>
          <SettingRow
            label='Credits Per Discount'
            description='Number of credits needed to earn one discount'
            settingKey='volunteer_credits_per_discount'
            value={config.volunteer.volunteer_credits_per_discount}
            onSave={onSettingSave}
            saving={savingKey === 'volunteer_credits_per_discount'}
          />
          <Divider style={{ margin: '8px 0' }} />
          <SettingRow
            label='Max Discounts Per Year'
            description='Maximum discounts a member can earn per calendar year'
            settingKey='volunteer_max_discounts_per_year'
            value={config.volunteer.volunteer_max_discounts_per_year}
            onSave={onSettingSave}
            saving={savingKey === 'volunteer_max_discounts_per_year'}
          />
          <Divider style={{ margin: '8px 0' }} />
          <DiscountSelectRow
            label='Volunteer Discount'
            description={
              'Braintree discount applied when a member reaches the credit threshold. ' +
              'Select "No Credit" to hold awards until the board decides. ' +
              'Changing this posts an audit notification to Slack.'
            }
            settingKey='volunteer_discount_id'
            currentId={config.volunteer.volunteer_discount_id}
            onSave={onSettingSave}
            saving={savingKey === 'volunteer_discount_id'}
          />
        </CardContent>
      </Card>
    </Grid>

<Grid size={{ xs: 12 }}>
      <Card>
        <CardHeader
          title='Credit Counters'
          subheader='Controls for the rolling and leaderboard credit displays.'
        />
        <Divider />
        <CardContent>
          <SettingRow
            label='Rolling Days Counter'
            description='Number of days used for the rolling credit window displayed on member profiles'
            settingKey='volunteer_rolling_days'
            value={config.volunteer.volunteer_rolling_days}
            onSave={onSettingSave}
            saving={savingKey === 'volunteer_rolling_days'}
          />
          <Divider style={{ margin: '8px 0' }} />
          <SettingRow
            label='Leaderboard Top N'
            description='Number of top earners shown on the public volunteer leaderboard'
            settingKey='volunteer_leaderboard_top'
            value={config.volunteer.volunteer_leaderboard_top}
            onSave={onSettingSave}
            saving={savingKey === 'volunteer_leaderboard_top'}
          />
        </CardContent>
      </Card>
    </Grid>
    
    <Grid size={{ xs: 12 }}>
      <Card>
        <CardHeader title='Bounty Tasks' />
        <Divider />
        <CardContent>
          <SettingRow
            label='Max Credit Per Task'
            description='Maximum credit value allowed when creating a bounty task'
            settingKey='volunteer_task_max_credit'
            value={config.volunteer.volunteer_task_max_credit}
            onSave={onSettingSave}
            saving={savingKey === 'volunteer_task_max_credit'}
          />
          <SettingRow
            label='Max Credits for Ticket Bounties'
            description='Maximum credits when converting a repair ticket to a bounty. At least 0.5 credits. Changes are recorded in the audit log.'
            settingKey='ticket_bounty_max_credit'
            validate={validateTicketBountyLimit}
            value={config.volunteer.ticket_bounty_max_credit}
            onSave={onSettingSave}
            saving={savingKey === 'ticket_bounty_max_credit'}
          />
        </CardContent>
      </Card>
    </Grid>

    <Grid size={{ xs: 12 }}>
      <Card>
        <CardHeader title='Public Bounty Board' subheader='Token protection for the public bounty display page.' />
        <Divider />
        <CardContent>
          <FormControlLabel
            control={
              <Switch
                checked={config.flags.volunteer_bounty_token_enabled}
                onChange={() => onFlagToggle('volunteer_bounty_token_enabled', config.flags.volunteer_bounty_token_enabled)}
                disabled={togglingFlag === 'volunteer_bounty_token_enabled'}
                color='primary'
              />
            }
            label={
              <span>
                <Typography variant='body1' component='span'>Require Token</Typography>
                <Typography variant='body2' color='textSecondary' component='p'>
                  When enabled, the public bounty page requires a token in the URL.
                </Typography>
              </span>
            }
          />
          <Divider style={{ margin: '12px 0' }} />
          <SettingRow
            label='Token Value'
            description="Token appended to the bounty URL: /volunteer/bounties?token=..."
            settingKey='volunteer_bounty_token'
            value={config.volunteer.volunteer_bounty_token}
            onSave={onSettingSave}
            saving={savingKey === 'volunteer_bounty_token'}
          />
        </CardContent>
      </Card>
    </Grid>
  </Grid>
);

const ReservationsTab: React.FC<{
  config: SystemConfigData;
  onSettingSave: (key: string, value: string) => Promise<void>;
  savingKey: string | null;
}> = ({ config, onSettingSave, savingKey }) => (
  <Grid container spacing={3}>
    <Grid size={{ xs: 12 }}>
      <Card>
        <CardHeader
          title='Public Reservation Agenda'
          subheader='Optional token protection for the public 24-hour shop and tool agenda.'
        />
        <Divider />
        <CardContent>
          <SettingRow
            label='Reservation Token'
            description='When nonblank, append this value as ?token=... to /reservations/agenda. Leave blank for public access.'
            settingKey='reservation_token'
            value={config.reservation.reservation_token}
            onSave={onSettingSave}
            saving={savingKey === 'reservation_token'}
          />
        </CardContent>
      </Card>
    </Grid>
  </Grid>
);

// ── Jobs Tab ──────────────────────────────────────────────────────────────────

interface JobsTabProps {
  config: SystemConfigData;
  onFlagToggle: (key: string, current: boolean) => Promise<void>;
  togglingFlag: string | null;
  onRunJob: (key: string) => void;
  runningJob: string | null;
  jobMessage: Record<string, string>;
  onSettingSave: (key: string, value: string) => Promise<void>;
  savingKey: string | null;
}

interface ReminderSettingProps {
  title: string;
  description: string;
  flagKey: 'fob_reminder_enabled' | 'signup_reminder_enabled';
  daysKey: 'fob_reminder_days' | 'signup_reminder_days';
  daysLabel: string;
}

const REMINDER_SETTINGS: ReminderSettingProps[] = [
  {
    title: 'Key fob reminder',
    description: 'Emails (and DMs on Slack) a member who has paid but has no key fob, asking them to come to an open house to pick it up. A second reminder follows 14 days later. Nothing is sent more than 30 days after the first payment.',
    flagKey: 'fob_reminder_enabled',
    daysKey: 'fob_reminder_days',
    daysLabel: 'Days after first payment',
  },
  {
    title: 'Finish-joining reminder',
    description: 'Emails (and DMs on Slack) a new signup who has not paid or been issued a fob, inviting them to finish joining. A second reminder follows 14 days later. Nothing is sent more than 30 days after signing up.',
    flagKey: 'signup_reminder_enabled',
    daysKey: 'signup_reminder_days',
    daysLabel: 'Days after signup',
  },
];

interface ReportSwitchProps {
  cardTitle: string;
  title: string;
  description: string;
  flagKey: 'weekly_membership_report_enabled' | 'weekly_usage_report_enabled';
}

const REPORT_SWITCHES: ReportSwitchProps[] = [
  {
    cardTitle: 'Weekly Membership Report',
    title: 'Saturday posts',
    description: 'Two Slack posts on Saturday morning. The Membership channel, which everyone can read, gets the names and dates of renewals due in the next 14 days. Members Relations gets memberships expired in the last 14 days, member totals and rentals past expiration. No member gets a message of their own.',
    flagKey: 'weekly_membership_report_enabled',
  },
  {
    cardTitle: 'Weekly Usage Report',
    title: 'Wednesday post',
    description: 'One line in the Membership channel on Wednesday morning: how many people used the makerspace three or more times in the past month, with a link to the analytics page (admins and board only). A count only, no names.',
    flagKey: 'weekly_usage_report_enabled',
  },
];

const JobsTab: React.FC<JobsTabProps> = ({ config, onFlagToggle, togglingFlag, onRunJob, runningJob, jobMessage, onSettingSave, savingKey }) => (
  <Grid container spacing={2}>
    <Grid size={{ xs: 12 }}>
      <Card variant='outlined'>
        <CardHeader
          title='Member Reminder Emails'
          subheader='Both are off until switched on here. The first email goes out the number of days below plus one (7 sends it on day 8). The Member Reminder Emails job below sends them daily.'
        />
        <Divider />
        <CardContent>
          {REMINDER_SETTINGS.map((reminder, index) => {
            const enabled = !!config.flags[reminder.flagKey];
            return (
              <React.Fragment key={reminder.flagKey}>
                {index > 0 && <Divider style={{ margin: '12px 0' }} />}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '4px 0' }}>
                  <div style={{ flex: 1, paddingRight: 16 }}>
                    <Typography variant='body1'><strong>{reminder.title}</strong></Typography>
                    <Typography variant='body2' color='textSecondary'>{reminder.description}</Typography>
                  </div>
                  <FormControlLabel
                    control={
                      <Switch
                        id={`${reminder.flagKey}-switch`}
                        checked={enabled}
                        onChange={() => onFlagToggle(reminder.flagKey, enabled)}
                        disabled={togglingFlag === reminder.flagKey}
                        color='primary'
                      />
                    }
                    label={enabled ? 'On' : 'Off'}
                    labelPlacement='start'
                  />
                </div>
                <SettingRow
                  label={reminder.daysLabel}
                  description={`Whole number from 1 to ${MAX_REMINDER_DAYS}.`}
                  settingKey={reminder.daysKey}
                  value={config.reminders?.[reminder.daysKey] ?? DEFAULT_REMINDER_DAYS}
                  onSave={onSettingSave}
                  saving={savingKey === reminder.daysKey}
                  validate={validateReminderDays}
                />
              </React.Fragment>
            );
          })}
        </CardContent>
      </Card>
    </Grid>
    {REPORT_SWITCHES.map(report => {
      const enabled = !!config.flags[report.flagKey];
      return (
        <Grid size={{ xs: 12 }} key={report.flagKey}>
          <Card variant='outlined'>
            <CardHeader title={report.cardTitle} subheader='Off until switched on here.' />
            <Divider />
            <CardContent>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '4px 0' }}>
                <div style={{ flex: 1, paddingRight: 16 }}>
                  <Typography variant='body1'><strong>{report.title}</strong></Typography>
                  <Typography variant='body2' color='textSecondary'>{report.description}</Typography>
                </div>
                <FormControlLabel
                  control={
                    <Switch
                      id={`${report.flagKey}-switch`}
                      slotProps={{ input: { 'aria-label': report.cardTitle } }}
                      checked={enabled}
                      onChange={() => onFlagToggle(report.flagKey, enabled)}
                      disabled={togglingFlag === report.flagKey}
                      color='primary'
                    />
                  }
                  label={enabled ? 'On' : 'Off'}
                  labelPlacement='start'
                />
              </div>
            </CardContent>
          </Card>
        </Grid>
      );
    })}
    {config.checkout?.can_manage && <Grid size={{ xs: 12 }}>
      <Card variant="outlined"><CardContent><SettingRow
        label="Checkout expiration advance notice (days)" description="Whole number of at least 4 days. Second warning is 3 days before expiration. No automatic schedule is configured."
        settingKey="checkout_expiration_notice_days" value={String(config.checkout.checkout_expiration_notice_days)}
        onSave={onSettingSave} saving={savingKey === 'checkout_expiration_notice_days'} />
      </CardContent></Card>
    </Grid>}
    <Grid size={{ xs: 12 }}>
      <Card variant='outlined'>
        <CardHeader
          title='Monthly Job Schedule'
          subheader="Heroku Scheduler has no monthly option, so these jobs run daily and only do real work on the day of month set here. Run Now always runs immediately regardless of this setting."
        />
        <Divider />
        <CardContent>
          <SettingRow
            label='Slack Channel Cache refresh day'
            description='Day of month (1-31)'
            settingKey='channel_cache_refresh_day'
            value={config.job_schedule.channel_cache_refresh_day}
            onSave={onSettingSave}
            saving={savingKey === 'channel_cache_refresh_day'}
          />
          <Divider style={{ margin: '8px 0' }} />
          <SettingRow
            label='Card Expiration Check day'
            description='Day of month (1-31)'
            settingKey='card_expiration_check_day'
            value={config.job_schedule.card_expiration_check_day}
            onSave={onSettingSave}
            saving={savingKey === 'card_expiration_check_day'}
          />
          <Divider style={{ margin: '8px 0' }} />
          <SettingRow
            label='Garbage Collector day'
            description='Day of month (1-31)'
            settingKey='garbage_collect_day'
            value={config.job_schedule.garbage_collect_day}
            onSave={onSettingSave}
            saving={savingKey === 'garbage_collect_day'}
          />
        </CardContent>
      </Card>
    </Grid>
    {config.jobs.filter(j => j.key !== 'slack_sync' && (j.key !== 'checkout_expiration_notice' || config.checkout?.can_manage)).map((job: JobStatus) => (
      <Grid size={{ xs: 12 }} key={job.key}>
        <Card variant='outlined'>
          <CardContent>
            <Grid container alignItems='center' spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Typography variant='body1'>{JOB_LABELS[job.key] || job.key}</Typography>
                <Typography variant='caption' color='textSecondary'>
                  {JOB_DESCRIPTIONS[job.key] || job.task}
                </Typography>
                {job.snapshot_at && <Typography variant="body2">Last complete snapshot {formatDate(job.snapshot_at)}</Typography>}
                {job.refresh_error && <Alert severity="error">{job.refresh_error}</Alert>}
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <Typography variant='caption' color='textSecondary'>Last run</Typography>
                <Typography variant='body2'>{formatDate(job.last_run_at)}</Typography>
              </Grid>
              <Grid size={{ xs: 6, sm: 2 }}>
                {job.last_run_status === 'success' && (
                  <Chip icon={<CheckCircleIcon />} label='Success' size='small' sx={softTone('success')} />
                )}
                {job.last_run_status === 'failure' && (
                  <Chip icon={<ErrorIcon />} label='Failed' size='small' sx={softTone('error')} />
                )}
                {!job.last_run_status && <Chip label='No data' size='small' />}
              </Grid>
              <Grid size={{ xs: 6, sm: 3 }}>
                <Button
                  variant='outlined'
                  size='small'
                  color='primary'
                  startIcon={runningJob === job.key ? <CircularProgress size={14} /> : <PlayArrowIcon />}
                  disabled={!!runningJob}
                  onClick={() => onRunJob(job.key)}
                >
                  Run Now
                </Button>
                {jobMessage[job.key] && (
                  <Typography variant='caption' color='textSecondary' display='block' style={{ marginTop: 4 }}>
                    {jobMessage[job.key]}
                  </Typography>
                )}
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>
    ))}
  </Grid>
);

// ── Security Tab ──────────────────────────────────────────────────────────────

interface SecurityToggleProps {
  label: string;
  description: string;
  flagKey: string;
  value: boolean;
  onToggle: (key: string, value: boolean) => Promise<void>;
  saving: boolean;
}

const TotpToggle: React.FC<SecurityToggleProps> = ({ label, description, flagKey, value, onToggle, saving }) => (
  <Grid size={{ xs: 12 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '12px 0' }}>
      <div style={{ flex: 1, paddingRight: 16 }}>
        <Typography variant='body1'><strong>{label}</strong></Typography>
        <Typography variant='body2' color='textSecondary'>{description}</Typography>
      </div>
      <FormControlLabel
        control={
          <Switch
            checked={value}
            onChange={e => onToggle(flagKey, e.target.checked)}
            disabled={saving}
            color='primary'
          />
        }
        label={value ? 'Required' : 'Optional'}
        labelPlacement='start'
      />
    </div>
  </Grid>
);

const MaintenanceToggle: React.FC<SecurityToggleProps & { lockout?: boolean; blockers?: string[]; checking?: boolean }> = ({
  label, description, flagKey, value, onToggle, saving, lockout, blockers = [], checking,
}) => (
  <Grid size={{ xs: 12 }}>
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'flex-start', gap: 1, py: 1.5 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant='body1'><strong>{label}</strong></Typography>
        <Typography variant='body2' color='textSecondary'>{description}</Typography>
        {!!blockers.length && <Typography id={flagKey + '-issues'} variant="body2" color="warning.dark" sx={{ overflowWrap: 'anywhere' }}>
          {blockers.join(' ')}
        </Typography>}
      </Box>
      <Tooltip title={blockers.join(' ')} describeChild arrow>
        <Box component="span" tabIndex={blockers.length && !value ? 0 : undefined}
          role={blockers.length && !value ? 'group' : undefined}
          aria-label={blockers.length && !value ? label + ' unavailable' : undefined}>
          <FormControlLabel
            sx={{ ml: 0, '&.Mui-disabled': { pointerEvents: 'none' } }}
            control={
              <Switch
                slotProps={{ input: { 'aria-label': label, 'aria-describedby': blockers.length ? flagKey + '-issues' : undefined } }}
                checked={value}
                onChange={e => onToggle(flagKey, e.target.checked)}
                disabled={saving || (!value && blockers.length > 0)}
                color={lockout ? 'warning' : 'primary'}
              />
            }
            label={lockout ? (value ? 'Locked' : 'Open') : (value ? (blockers.length && !checking ? 'On · Blocked' : 'On') : 'Off')}
            labelPlacement='start'
          />
        </Box>
      </Tooltip>
    </Box>
  </Grid>
);

const SecurityTab: React.FC = () => {
  const readiness = useGiftRequest(giftReadiness);
  const unknown = [readiness.failed ? 'Could not verify gift certificate configuration.' : 'Checking gift certificate configuration…'];
  const [loadState, setLoadState] = React.useState<'loading' | 'ready' | 'failed'>('loading');
  const [saving, setSaving]   = React.useState(false);
  const [error, setError]     = React.useState('');
  const [flags, setFlags]     = React.useState({
    require_totp_admin: false,
    require_totp_board: false,
    require_totp_rm:    false,
    signup_lockout_enabled: false,
    gift_certificate_purchase_enabled: false,
    gift_certificate_redemption_enabled: false,
  });
  const [idleTimeout, setIdleTimeout] = React.useState(DEFAULT_IDLE_TIMEOUT_MINUTES);
  const [savingTimeout, setSavingTimeout] = React.useState(false);

  React.useEffect(() => {
    if (loadState !== 'loading') return;
    getSystemConfigs()
      .then(result => {
        if (result.error || !result.data?.flags) throw new Error('Settings unavailable');
        const { totp, flags: systemFlags } = result.data;
        const timeout = result.data.security?.devise_timeout_minutes;
        if (timeout) setIdleTimeout(String(timeout));
        setFlags({
          require_totp_admin: !!totp?.require_totp_admin,
          require_totp_board: !!totp?.require_totp_board,
          require_totp_rm: !!totp?.require_totp_rm,
          signup_lockout_enabled: !!systemFlags.signup_lockout_enabled,
          gift_certificate_purchase_enabled: systemFlags.gift_certificate_purchase_enabled === true,
          gift_certificate_redemption_enabled: systemFlags.gift_certificate_redemption_enabled === true,
        });
        setLoadState('ready');
      })
      .catch(() => setLoadState('failed'));
  }, [loadState]);

  const handleTimeoutSave = async (key: string, value: string) => {
    setSavingTimeout(true);
    try {
      const { error: err } = await updateSystemSetting({ key, value });
      if (err) throw new Error(err.message || 'Unable to save. Please try again.');
      setIdleTimeout(value);
    } finally { setSavingTimeout(false); }
  };

  const handleToggle = async (key: string, value: boolean) => {
    setSaving(true);
    setError('');
    try {
      const result = await updateSystemFlag(key, value);
      if (result.error || !result.data) throw new Error('Flag update failed');
      setFlags(prev => ({ ...prev, [key]: value }));
    } catch {
      if (key.startsWith('gift_certificate_')) readiness.refresh();
      setError('Failed to save setting.');
    } finally {
      setSaving(false);
    }
  };

  if (loadState === 'loading') return <CircularProgress />;
  if (loadState === 'failed') return (
    <Box role="alert">
      <Typography color="error">Failed to load security settings.</Typography>
      <Button onClick={() => setLoadState('loading')}>Retry</Button>
    </Box>
  );

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12 }}>
        <Typography variant='h6' gutterBottom>Two-Factor Authentication Enforcement</Typography>
        <Typography variant='body2' color='textSecondary' style={{ marginBottom: 16 }}>
          When required, privileged members who have not enrolled in 2FA will be redirected
          to their Security settings immediately after login and cannot access the portal until enrolled.
          All members can optionally enable 2FA from their Account Settings → Security tab.
        </Typography>
      </Grid>
      {error && <Grid size={{ xs: 12 }}><Typography role='alert' color='error'>{error}</Typography></Grid>}
      <TotpToggle
        label='Require 2FA for Admins'
        description='Admin accounts must have two-factor authentication enabled.'
        flagKey='require_totp_admin'
        value={flags.require_totp_admin}
        onToggle={handleToggle}
        saving={saving}
      />
      <TotpToggle
        label='Require 2FA for Board Members'
        description='Board member accounts must have two-factor authentication enabled.'
        flagKey='require_totp_board'
        value={flags.require_totp_board}
        onToggle={handleToggle}
        saving={saving}
      />
      <TotpToggle
        label='Require 2FA for Resource Managers'
        description='Resource manager accounts must have two-factor authentication enabled.'
        flagKey='require_totp_rm'
        value={flags.require_totp_rm}
        onToggle={handleToggle}
        saving={saving}
      />

      <Grid size={{ xs: 12 }}><Divider style={{ margin: '16px 0' }} /></Grid>
      <Grid size={{ xs: 12 }}>
        <Typography variant='h6' gutterBottom>Sessions</Typography>
        <Typography variant='body2' color='textSecondary' style={{ marginBottom: 16 }}>
          A member who does nothing for this long is signed out and must sign in again.
          It applies to everyone at once, including people already signed in. Members on a phone who
          chose Stay logged in are not affected.
        </Typography>
        <SettingRow
          label='Idle Session Timeout (minutes)'
          description='Whole minutes of inactivity before sign-out. Default 30.'
          settingKey='devise_timeout_minutes'
          value={idleTimeout}
          onSave={handleTimeoutSave}
          saving={savingTimeout}
          validate={validateIdleTimeoutMinutes}
        />
      </Grid>

      <Grid size={{ xs: 12 }}><Divider style={{ margin: '16px 0' }} /></Grid>
      <Grid size={{ xs: 12 }}>
        <Typography variant='h6' gutterBottom>Maintenance</Typography>
      </Grid>
      <MaintenanceToggle
        lockout
        label="Lock Out New Signups"
        description="While enabled, new visitors see a maintenance page and the signup API rejects new registrations. Members who already created an account can finish signing up."
        flagKey="signup_lockout_enabled"
        value={flags.signup_lockout_enabled}
        onToggle={handleToggle}
        saving={saving}
      />
      <MaintenanceToggle
        label="Gift Certificate Purchase Enabled"
        description="Allow eligible members to buy gift certificates. When off, only eligible admins and Board members can buy them. Existing purchases stay available."
        flagKey="gift_certificate_purchase_enabled"
        checking={!readiness.data && !readiness.failed}
        blockers={readiness.data?.purchase.blockers ?? unknown}
        value={flags.gift_certificate_purchase_enabled}
        onToggle={handleToggle}
        saving={saving}
      />
      <MaintenanceToggle
        label="Gift Certificate Redemption Enabled"
        description="Allow members to redeem gift certificates at signup or on their profile. When off, admins and Board members can still redeem gifts for themselves or help another member."
        flagKey="gift_certificate_redemption_enabled"
        checking={!readiness.data && !readiness.failed}
        blockers={readiness.data?.redemption.blockers ?? unknown}
        value={flags.gift_certificate_redemption_enabled}
        onToggle={handleToggle}
        saving={saving}
      />
      {readiness.data?.plans.filter(plan => !plan.available).map(plan => (
        <Grid key={plan.variable} size={{ xs: 12 }}>
          <Typography variant="body2" color="warning.dark" sx={{ overflowWrap: 'anywhere' }}>
            {plan.variable} has no verified price. The {plan.months}-month gift is unavailable.
          </Typography>
        </Grid>
      ))}
      {(readiness.failed || readiness.data?.checkFailed || !!readiness.data?.purchase.blockers.length ||
        !!readiness.data?.redemption.blockers.length || readiness.data?.plans.some(plan => !plan.available)) &&
        <Grid size={{ xs: 12 }}><Button onClick={readiness.refresh}>
          {readiness.failed || readiness.data?.checkFailed ? 'Retry' : 'Recheck configuration'}
        </Button></Grid>}
    </Grid>
  );
};

// ── Templates Tab ──────────────────────────────────────────────────────────────

const templateStatusLabel = (template: ExternalTemplateStatus) => {
  if (template.status === 'ok') return 'Cached';
  if (template.status === 'empty') return 'Empty document';
  if (template.status === 'uncached') return 'Not cached';
  if (template.status === 'missing_env') return 'Using embedded template';
  if (template.status === 'permission_error') return 'Permission denied';
  if (template.status === 'invalid') return 'Invalid template';
  return 'Unavailable';
};

const TemplatesTab: React.FC = () => {
  const [templates, setTemplates] = React.useState<ExternalTemplateStatus[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [running, setRunning] = React.useState<string | null>(null);
  const [error, setError] = React.useState('');
  const [restoreTarget, setRestoreTarget] = React.useState<ExternalTemplateStatus | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await getExternalTemplates();
    if (result.error) {
      setError(typeof result.error === 'string' ? result.error : result.error.message || 'Unable to load templates.');
    } else {
      setTemplates(result.data?.templates || []);
    }
    setLoading(false);
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const runAction = async (template: ExternalTemplateStatus, action: 'refresh' | 'restore' | 'populate') => {
    setRunning(template.name);
    setError('');
    const result = await runExternalTemplateAction(template.name, action);
    if (result.error) {
      setError(typeof result.error === 'string' ? result.error : result.error.message || `Unable to ${action} template.`);
    } else if (result.data?.template) {
      setTemplates(current => current.map(item => item.name === template.name ? result.data.template : item));
    }
    setRunning(null);
    setRestoreTarget(null);
  };

  if (loading) return <CircularProgress />;

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12 }}>
        <Typography variant='h6'>Google document templates</Typography>
        <Typography variant='body2' color='textSecondary'>
          Valid exports are cached in Redis. A failed refresh continues to preserve the last valid content.
        </Typography>
      </Grid>
      {error && <Grid size={{ xs: 12 }}><Alert severity='error'>{error}</Alert></Grid>}
      {templates.map(template => {
        const healthy = template.status === 'ok' || template.status === 'empty' || template.status === 'uncached';
        const retryable = !!template.edit_url && template.status !== 'missing_env';
        const placeholderHelp = `Template placeholders: ${template.template_placeholders.join(', ') || '(none)'}. Common placeholders: ${template.common_placeholders.join(', ')}.`;
        const tooltip = healthy
          ? placeholderHelp
          : template.status === 'missing_env'
            ? `${template.error || templateStatusLabel(template)} Create the Google document, grant the service account access, and set ${template.env_key} to a valid document ID. ${placeholderHelp}`
            : `${template.error || templateStatusLabel(template)} Correct the Google document or its access, then select Refresh to retry. ${placeholderHelp}`;
        return (
          <Grid size={{ xs: 12 }} key={template.name}>
            <Tooltip title={tooltip} placement='top-start' arrow>
              <Card variant='outlined'>
                <CardContent>
                  <Grid container spacing={2} alignItems='center'>
                    <Grid size={{ xs: 12, md: 4 }}>
                      <Typography variant='body1'><strong>{template.name}</strong></Typography>
                      <Typography variant='caption' color='textSecondary'>{template.env_key}</Typography>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 4, md: 2 }}>
                      <Chip
                        size='small'
                        color={
                          template.status === 'ok'
                            ? 'success'
                            : template.status === 'empty'
                              ? 'warning'
                              : template.status === 'missing_env' || template.status === 'uncached'
                                ? 'info'
                                : 'error'
                        }
                        label={templateStatusLabel(template)}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 8, md: 2 }}>
                      <Typography variant='caption' color='textSecondary'>Cache fetched</Typography>
                      <Typography variant='body2'>
                        {template.status === 'missing_env' ? 'Environment variable missing' : formatDate(template.fetched_at)}
                      </Typography>
                    </Grid>
                    <Grid size={{ xs: 12, md: 4 }}>
                      {retryable && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <Button
                            size='small'
                            variant='outlined'
                            startIcon={running === template.name ? <CircularProgress size={14} /> : <RefreshIcon />}
                            disabled={!!running}
                            onClick={() => runAction(template, 'refresh')}
                          >Refresh</Button>
                          {template.status === 'empty' ? (
                            <Button size='small' variant='outlined' disabled={!!running} onClick={() => runAction(template, 'populate')}>
                              Populate
                            </Button>
                          ) : template.status === 'ok' ? (
                            <Button
                              size='small'
                              variant='outlined'
                              color='warning'
                              startIcon={<RestoreIcon />}
                              disabled={!!running}
                              onClick={() => setRestoreTarget(template)}
                            >Restore default</Button>
                          ) : null}
                          <Button
                            size='small'
                            variant='outlined'
                            startIcon={<OpenInNewIcon />}
                            onClick={() => window.open(template.edit_url!, `google-template-${template.name}`, 'noopener,noreferrer')}
                          >Edit</Button>
                        </div>
                      )}
                    </Grid>
                  </Grid>
                </CardContent>
              </Card>
            </Tooltip>
          </Grid>
        );
      })}
      <Dialog open={!!restoreTarget} onClose={() => !running && setRestoreTarget(null)}>
        <DialogTitle>Restore compiled-in default?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This will wipe out all changes in {restoreTarget?.env_key} and replace the Google document with the compiled-in default content.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button disabled={!!running} onClick={() => setRestoreTarget(null)}>Cancel</Button>
          <Button
            color='warning'
            variant='contained'
            disabled={!!running}
            startIcon={running === restoreTarget?.name ? <CircularProgress size={14} /> : <RestoreIcon />}
            onClick={() => restoreTarget && runAction(restoreTarget, 'restore')}
          >
            Restore default
          </Button>
        </DialogActions>
      </Dialog>
    </Grid>
  );
};

// ── Main Page ─────────────────────────────────────────────────────────────────

const MemberPortalSettings: React.FC = () => {
  const { canViewPortalSettings } = useCapabilities();
  const navigate = useNavigate();
  const [activeTab, setActiveTab]       = React.useState<TabKey>('slack');
  const [config, setConfig]             = React.useState<SystemConfigData | null>(null);
  const [loading, setLoading]           = React.useState(true);
  const [error, setError]               = React.useState<string | null>(null);
  const [togglingFlag, setTogglingFlag] = React.useState<string | null>(null);
  const [savingKey, setSavingKey]       = React.useState<string | null>(null);
  const [runningJob, setRunningJob]     = React.useState<string | null>(null);
  const [jobMessage, setJobMessage]     = React.useState<Record<string, string>>({});

  const loadConfig = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await getSystemConfigs();
    if (err) {
      setError('Failed to load settings.');
    } else {
      setConfig(data);
    }
    setLoading(false);
  }, []);

  React.useEffect(() => { loadConfig(); }, [loadConfig]);

  const handleFlagToggle = React.useCallback(async (key: string, current: boolean) => {
    setTogglingFlag(key);
    const { error: err } = await updateSystemFlag(key, !current);
    if (!err && config) {
      setConfig({
        ...config,
        flags: { ...config.flags, [key]: !current },
      });
    }
    setTogglingFlag(null);
  }, [config]);

  const handleSettingSave = React.useCallback(async (key: string, value: string) => {
    setSavingKey(key);
    try {
      const { data, error: err } = await updateSystemSetting({ key, value });
      if (err) throw new Error(err.message || 'Unable to save. Please try again.');
      if (config) {
        if (key === 'member_orientation_url') {
          setConfig({ ...config, member_orientation_url: data.value || null });
        } else if (key === 'gift_certificate_authorized_by') {
          setConfig({ ...config, gift_certificate_authorized_by: data.value });
        } else if (key.startsWith('slack_channel') || key === 'volunteer_pending_slack_channel') {
          setConfig({ ...config, slack: { ...config.slack, [key]: value } });
        } else if (key.startsWith('volunteer_') || key === 'ticket_bounty_max_credit') {
          setConfig({ ...config, volunteer: { ...config.volunteer, [key]: value } });
        } else if (key === 'reservation_token') {
          setConfig({ ...config, reservation: { ...config.reservation, [key]: value } });
        } else if (key === 'checkout_expiration_notice_days') {
          setConfig({ ...config, checkout: { ...config.checkout, checkout_expiration_notice_days: Number(value) } });
        } else if (key === 'fob_reminder_days' || key === 'signup_reminder_days') {
          setConfig({
            ...config,
            reminders: {
              fob_reminder_days: DEFAULT_REMINDER_DAYS,
              signup_reminder_days: DEFAULT_REMINDER_DAYS,
              ...config.reminders,
              [key]: value,
            },
          });
        } else if (key.endsWith('_day')) {
          setConfig({ ...config, job_schedule: { ...config.job_schedule, [key]: value } });
        }
      }
    } finally { setSavingKey(null); }
  }, [config]);

  const handleRunJob = React.useCallback(async (jobKey: string) => {
    setRunningJob(jobKey);
    setJobMessage(prev => ({ ...prev, [jobKey]: '' }));
    const { data, error: err } = await runSystemJob({ key: jobKey });
    if (err) {
      setJobMessage(prev => ({ ...prev, [jobKey]: 'Failed to enqueue job.' }));
    } else {
      setJobMessage(prev => ({ ...prev, [jobKey]: data?.message || 'Job enqueued.' }));
    }
    setRunningJob(null);
  }, []);

  if (loading) {
    return (
      <Grid container justifyContent='center' style={{ padding: 48 }}>
        <CircularProgress />
      </Grid>
    );
  }

  if (error || !config) {
    return (
      <Grid container justifyContent='center' style={{ padding: 48 }}>
        <Typography color='error'>{error || 'Unable to load settings.'}</Typography>
      </Grid>
    );
  }

  return (
    <Grid container spacing={3} style={{ paddingBlock: 24, maxWidth: 900, margin: '0 auto' }}>
      <Grid size={{ xs: 12 }}>
        <Typography component="h1" variant='h5' gutterBottom>Member Portal Settings</Typography>
        <Typography variant='body2' color='textSecondary'>
          Manage portal configuration. Changes take effect immediately.
        </Typography>
      </Grid>

      <Grid size={{ xs: 12 }}>
        <Tabs aria-label="Portal settings"
          value={activeTab}
          onChange={(_, val) => setActiveTab(val as TabKey)}
          indicatorColor='primary'
          textColor='primary'
          variant='scrollable'
          scrollButtons='auto'
        >
          {TABS.filter(t => t.key !== 'templates' || canViewPortalSettings).map(t => (
            <Tab key={t.key} id={`settings-tab-${t.key}`} value={t.key} label={t.label} />
          ))}
        </Tabs>
      </Grid>

      <Grid size={{ xs: 12 }} role="tabpanel" aria-labelledby={"settings-tab-" + activeTab}>
        {activeTab === 'slack' && (
          <SlackTab
            config={config}
            onFlagToggle={handleFlagToggle}
            onSettingSave={handleSettingSave}
            togglingFlag={togglingFlag}
            savingKey={savingKey}
            onRunJob={handleRunJob}
            runningJob={runningJob}
            jobMessage={jobMessage}
            onNavigateToConflicts={() => navigate(Routing.SlackIdentityConflicts)}
          />
        )}
        {activeTab === 'volunteer' && (
          <VolunteerTab
            config={config}
            onFlagToggle={handleFlagToggle}
            onSettingSave={handleSettingSave}
            togglingFlag={togglingFlag}
            savingKey={savingKey}
          />
        )}
        {activeTab === 'reservations' && (
          <ReservationsTab
            config={config}
            onSettingSave={handleSettingSave}
            savingKey={savingKey}
          />
        )}
        {activeTab === 'security' && <><TicketLimitSetting /><SecurityTab /></>}
        {activeTab === 'stations' && canViewPortalSettings && <WelcomePiStations />}
        {activeTab === 'templates' && canViewPortalSettings && <>
          <Box sx={{ overflowWrap: 'anywhere' }}>
            <SettingRow label="Member Orientation" settingKey="member_orientation_url"
              description="URL for signup, Home and orientation messages. Clear to restore the environment default."
              value={config.member_orientation_url || ''} validate={validateOrientationUrl}
              onSave={handleSettingSave} saving={savingKey === 'member_orientation_url'} />
            <SettingRow label="Gift certificate — Authorized By" settingKey="gift_certificate_authorized_by"
              description="Printed on new certificates. Use one line of up to 80 characters. Clear to restore Manchester Makerspace. Reprints keep the original name."
              value={config.gift_certificate_authorized_by || 'Manchester Makerspace'} validate={validateGiftAuthorizer}
              onSave={handleSettingSave} saving={savingKey === 'gift_certificate_authorized_by'} />
          </Box>
          <TemplatesTab />
        </>}
        {activeTab === 'jobs' && (
          <JobsTab
            config={config}
            onFlagToggle={handleFlagToggle}
            togglingFlag={togglingFlag}
            onRunJob={handleRunJob}
            runningJob={runningJob}
            jobMessage={jobMessage}
            onSettingSave={handleSettingSave}
            savingKey={savingKey}
          />
        )}
      </Grid>
    </Grid>
  );
};

export default MemberPortalSettings;
