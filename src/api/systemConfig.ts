import axios from 'axios';
import { attachGlobalAuthInterceptor } from 'ui/common/globalAuthInterceptor';

const getCsrfToken = () => {
  const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
};

const api = attachGlobalAuthInterceptor(axios.create({ withCredentials: true }));
api.interceptors.request.use(config => {
  config.headers.set('X-XSRF-TOKEN', getCsrfToken());
  config.headers.set('Content-Type', 'application/json');
  return config;
});

const wrapHeaders = (axiosHeaders: any) => ({
  get: (key: string) => axiosHeaders[key.toLowerCase()] ?? null,
  has: (key: string) => key.toLowerCase() in axiosHeaders,
});

const buildResponse = async <T>(request: Promise<any>) => {
  try {
    const res = await request;
    return { data: res.data, response: { ...res, headers: wrapHeaders(res.headers) } };
  } catch (err) {
    const error = err.response?.data?.error || { message: err.message };
    return { error, response: err.response };
  }
};

export interface JobStatus {
  snapshot_at?: string;
  refresh_error?: string;
  key: string;
  task: string;
  last_run_at: string | null;
  last_run_status: 'success' | 'failure' | null;
}

export interface SlackSettings {
  slack_channel_upcoming_events?: string;
  slack_channel_treasurer: string;
  slack_channel_rm: string;
  slack_channel_admin: string;
  slack_channel_logs: string;
  slack_channel_tickets: string;
  slack_channel_new_members: string;
  slack_channel_membership?: string;
  volunteer_pending_slack_channel: string;
  channel_cache: {
    available: boolean;
    total_channels: number | null;
    last_updated_at: string | null;
  };
}

export interface VolunteerSettings {
  volunteer_credits_per_discount: string;
  volunteer_max_discounts_per_year: string;
  /** Braintree discount ID for volunteer awards. Empty string = no credit active.
   *  The discount ID must contain 'volunteer' (e.g. volunteer_discount_10). */
  volunteer_discount_id: string;
  volunteer_task_max_credit: string;
  ticket_bounty_max_credit: string;
  volunteer_bounty_token: string;
  volunteer_rolling_days: string;
  volunteer_leaderboard_top: string;
}

export interface TotpSettings {
  require_totp_admin: boolean;
  require_totp_board: boolean;
  require_totp_rm: boolean;
}

export interface SecuritySettings {
  /** Minutes of inactivity before a signed-in member is signed out (server default 30). */
  devise_timeout_minutes?: string;
  ticket_open_limit?: number | string;
}

export interface ReservationSettings {
  reservation_token: string;
}

/** Day-of-month (1-31, as a string) each "monthly" job actually does real
 *  work on -- Heroku Scheduler only supports daily cadence, so these jobs
 *  run daily and no-op except on their configured day. */
export interface JobScheduleSettings {
  channel_cache_refresh_day: string;
  card_expiration_check_day: string;
  garbage_collect_day: string;
}

/** Days after a member's first payment / their signup before the first reminder email goes out
 *  (7 sends it on day 8). Whole numbers 1 to 14, as strings like the other settings. */
export interface ReminderSettings {
  fob_reminder_days: string;
  signup_reminder_days: string;
}

export interface SystemConfigData {
  gift_certificate_authorized_by?: string;
  member_orientation_url?: string | null;
  checkout?: { checkout_expiration_notice_days: number; can_manage: boolean };
  flags: {
    slack_sync_enabled: boolean;
    slack_profile_sync_enabled: boolean;
    volunteer_bounty_token_enabled: boolean;
    require_totp_admin: boolean;
    require_totp_board: boolean;
    require_totp_rm: boolean;
    signup_lockout_enabled: boolean;
    gift_certificate_purchase_enabled?: boolean;
    gift_certificate_redemption_enabled?: boolean;
    fob_reminder_enabled: boolean;
    signup_reminder_enabled: boolean;
    weekly_membership_report_enabled: boolean;
    weekly_usage_report_enabled: boolean;
  };
  jobs: JobStatus[];
  slack: SlackSettings;
  volunteer: VolunteerSettings;
  totp: TotpSettings;
  reservation: ReservationSettings;
  security?: SecuritySettings;
  job_schedule: JobScheduleSettings;
  /** Absent from an older server. */
  reminders?: ReminderSettings;
}

export type TemplateStatusValue =
  | 'ok'
  | 'empty'
  | 'uncached'
  | 'missing_env'
  | 'invalid'
  | 'permission_error'
  | 'error';

export interface ExternalTemplateStatus {
  name: string;
  env_key: string;
  status: TemplateStatusValue;
  checked_at: string | null;
  fetched_at: string | null;
  empty: boolean;
  error: string | null;
  edit_url: string | null;
  placeholders: string[];
  template_placeholders: string[];
  common_placeholders: string[];
  metadata?: {
    name?: string;
    modified_time?: string;
  } | null;
}

/** A Braintree discount as returned by /api/billing/discounts */
export interface BraintreeDiscount {
  id: string;
  name: string;
  description: string;
  amount: string;
}

export const getSystemConfigs = () =>
  buildResponse<SystemConfigData>(api.get('/api/admin/system_configs'));

export const updateSystemFlag = (key: string, value: boolean) =>
  buildResponse<{ key: string; value: string }>(
    api.put('/api/admin/system_configs/update_flag', { key, value: value.toString() })
  );

export const updateSystemSetting = ({ key, value }: { key: string; value: string }) =>
  buildResponse<{ key: string; value: string }>(
    api.put('/api/admin/system_configs/update_setting', {
      key,
      value: key.startsWith('slack_channel_') || key === 'volunteer_pending_slack_channel'
        ? value.trim().replace(/^#+/, '')
        : value
    })
  );

export const runSystemJob = ({ key }: { key: string }) =>
  buildResponse<{ message: string }>(
    api.post('/api/admin/system_configs/run_job', { key })
  );

export const getExternalTemplates = () =>
  buildResponse<{ templates: ExternalTemplateStatus[] }>(
    api.get('/api/admin/templates')
  );

export const runExternalTemplateAction = (
  name: string,
  action: 'refresh' | 'restore' | 'populate'
) => buildResponse<{ template: ExternalTemplateStatus }>(
  api.post(`/api/admin/templates/${encodeURIComponent(name)}/${action}`)
);

/**
 * Fetches Braintree discounts filtered to the 'volunteer' type.
 * Only discounts whose ID contains 'volunteer' are returned.
 * Used to populate the volunteer discount selector in admin settings.
 */
export const getBraintreeDiscounts = () =>
  buildResponse<BraintreeDiscount[]>(
    api.get('/api/billing/discounts', { params: { types: ['volunteer'] } })
  );

export interface StationGrant {
  shop_id: string;
  whole_shop: boolean;
  tool_ids: string[];
}
export interface WelcomePiStation {
  id: string;
  name: string;
  revision: number;
  grants: StationGrant[];
  created_at: string;
  modified_at: string;
}

const stationsUrl = '/api/admin/welcomepi_stations';
export const stationApi = {
  list: async () => (await api.get<WelcomePiStation[]>(stationsUrl)).data,
  create: (name: string, token: string, grants: StationGrant[]) => api.post(stationsUrl, { name, token, grants }),
  update: (s: WelcomePiStation, name: string, grants: StationGrant[]) =>
    api.patch(`${stationsUrl}/${s.id}`, { revision: s.revision, name, grants }),
  rotate: (s: WelcomePiStation, token: string) =>
    api.post(`${stationsUrl}/${s.id}/replace_token`, { revision: s.revision, token }),
  remove: (s: WelcomePiStation) => api.delete(`${stationsUrl}/${s.id}`, { data: { revision: s.revision } }),
};
