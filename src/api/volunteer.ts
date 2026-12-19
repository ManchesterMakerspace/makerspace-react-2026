import axios from 'axios';
import { ApiDataResponse, ApiErrorResponse } from 'makerspace-ts-api-client';
import { VolunteerCredit, VolunteerTask, VolunteerEvent, VolunteerSummary, VolunteerClaimReview } from 'app/entities/volunteer';
import { attachGlobalAuthInterceptor } from 'ui/common/globalAuthInterceptor';
import { apiErrorMessage } from 'ui/common/apiErrors';

const wrapHeaders = (axiosHeaders: any) => ({
  get: (key: string) => axiosHeaders[key.toLowerCase()] ?? null,
  has: (key: string) => key.toLowerCase() in axiosHeaders,
});

const buildResponse = async <T>(
  request: Promise<any>
): Promise<ApiDataResponse<T> | ApiErrorResponse> => {
  try {
    const axiosResponse = await request;
    return {
      data: axiosResponse.data,
      response: { ...axiosResponse, headers: wrapHeaders(axiosResponse.headers) },
    } as ApiDataResponse<T>;
  } catch (err) {
    const responseError = err.response?.data?.error;
    const error = err.response
      ? {
        ...(responseError && typeof responseError === 'object' && !Array.isArray(responseError) ? responseError : {}),
        message: typeof err.response.data === 'string'
          ? err.response.data
          : apiErrorMessage(err.response.data, err.message),
      }
      : { message: err.message };
    return { error, response: err.response } as unknown as ApiErrorResponse;
  }
};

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

// ── Member endpoints ──────────────────────────────────────────────────────────

export const getMemberVolunteerCredits = (_params?: any) =>
  buildResponse<VolunteerCredit[]>(api.get('/api/volunteer/credits'));

export const getVolunteerSummary = (_params?: any) =>
  buildResponse<VolunteerSummary>(api.get('/api/volunteer/summary'));

export const getMemberVolunteerTasks = (_params?: any) =>
  buildResponse<VolunteerTask[]>(api.get('/api/volunteer/tasks'));

/**
 * Returns the current member's active claims — both standard tasks they have
 * directly claimed and child task documents spawned from multi-use
 * (reusable/repeatable/recurring) parents. Status is 'claimed' or 'pending'.
 */
export const getMyVolunteerClaims = (_params?: any) =>
  buildResponse<VolunteerTask[]>(api.get('/api/volunteer/tasks/my_claims'));

export const getMemberVolunteerEvents = (_params?: any) =>
  buildResponse<VolunteerEvent[]>(api.get('/api/volunteer/events'));

export const claimVolunteerTask = ({ id }: { id: string }) =>
  buildResponse<VolunteerTask>(api.post(`/api/volunteer/tasks/${id}/claim`));

export const completeVolunteerTask = ({ id }: { id: string }) =>
  buildResponse<VolunteerTask>(api.post(`/api/volunteer/tasks/${id}/complete`));

export const checkinVolunteerEvent = ({ id }: { id: string }) =>
  buildResponse<VolunteerEvent>(api.post(`/api/volunteer/events/${id}/checkin`));

export const removeCheckinVolunteerEvent = ({ id }: { id: string }) =>
  buildResponse<VolunteerEvent>(api.delete(`/api/volunteer/events/${id}/checkin`));

// ── Admin endpoints ───────────────────────────────────────────────────────────

export const adminListVolunteerCredits = (params?: { memberId?: string; status?: string }) =>
  buildResponse<VolunteerCredit[]>(api.get('/api/admin/volunteer_credits', { params }));

export const adminAwardVolunteerCredit = ({ body }: { body: { memberId: string; description: string; creditValue: number } }) =>
  buildResponse<VolunteerCredit>(api.post('/api/admin/volunteer_credits', {
    member_id:    body.memberId,
    description:  body.description,
    credit_value: body.creditValue,
  }));

export const adminApproveVolunteerCredit = ({ id }: { id: string }) =>
  buildResponse<VolunteerCredit>(api.post(`/api/admin/volunteer_credits/${id}/approve`));

export const adminRejectVolunteerCredit = ({ id }: { id: string }) =>
  buildResponse<VolunteerCredit>(api.post(`/api/admin/volunteer_credits/${id}/reject`));

export const adminReverseVolunteerCredit = ({ id, reason }: { id: string; reason: string }) =>
  buildResponse<VolunteerCredit>(api.post(`/api/admin/volunteer_credits/${id}/reverse`, { reason }));

export const adminDeleteVolunteerCredit = ({ id }: { id: string }) =>
  buildResponse<{}>(api.delete(`/api/admin/volunteer_credits/${id}`));

export const adminListVolunteerTasks = (params?: {
  status?: string;
  parentTaskId?: string;
  childrenOnly?: boolean;
  parentsOnly?: boolean;
}) =>
  buildResponse<VolunteerTask[]>(api.get('/api/admin/volunteer_tasks', {
    params: {
      status:          params?.status,
      parent_task_id:  params?.parentTaskId,
      children_only:   params?.childrenOnly ? 'true' : undefined,
      parents_only:    params?.parentsOnly  ? 'true' : undefined,
    },
  }));

export const adminCreateVolunteerTask = ({ body }: { body: Partial<VolunteerTask> & { days?: number | null } }) =>
  buildResponse<VolunteerTask>(api.post('/api/admin/volunteer_tasks', {
    title:        body.title,
    description:  body.description,
    credit_value: body.creditValue,
    shop_id:      body.shopId || null,
    prerequisite_tool_ids: body.prerequisiteToolIds || [],
    affected_tool_ids: body.affectedToolIds || [],
    status:       body.status || 'available',
    days:         body.days ?? null,
    day_of_week:  body.dayOfWeek ?? null,
  }));

export const adminUpdateVolunteerTask = ({ id, body }: { id: string; body: Partial<VolunteerTask> & { days?: number | null } }) =>
  buildResponse<VolunteerTask>(api.put(`/api/admin/volunteer_tasks/${id}`, {
    title:        body.title,
    description:  body.description,
    credit_value: body.creditValue,
    ...(body.shopId !== undefined && { shop_id: body.shopId || null }),
    ...(body.prerequisiteToolIds !== undefined && { prerequisite_tool_ids: body.prerequisiteToolIds }),
    ...(body.affectedToolIds !== undefined && { affected_tool_ids: body.affectedToolIds }),
    status:       body.status,
    ...(body.days !== undefined && { days: body.days }),
    ...(body.dayOfWeek !== undefined && { day_of_week: body.dayOfWeek }),
  }));

export const adminCompleteVolunteerTask = ({ id, claimToken }: { id: string; claimToken?: string }) =>
  buildResponse<VolunteerTask>(api.post(`/api/admin/volunteer_tasks/${id}/complete`, { claim_token: claimToken }));

export const adminCancelVolunteerTask = ({ id }: { id: string }) =>
  buildResponse<VolunteerTask>(api.post(`/api/admin/volunteer_tasks/${id}/cancel`));

export const adminReleaseVolunteerTask = ({ id, reason, claimToken }: { id: string; reason: string; claimToken?: string }) =>
  buildResponse<VolunteerTask>(api.post(`/api/admin/volunteer_tasks/${id}/release`, { reason, claim_token: claimToken }));

export const adminRejectPendingVolunteerTask = ({ id, reason, claimToken }: { id: string; reason: string; claimToken?: string }) =>
  buildResponse<VolunteerTask>(api.post(`/api/admin/volunteer_tasks/${id}/reject_pending`, { reason, claim_token: claimToken }));

/** Clear next_available on a recurring task so it becomes immediately claimable. */
export const adminResetTaskCooldown = ({ id }: { id: string }) =>
  buildResponse<VolunteerTask>(api.post(`/api/admin/volunteer_tasks/${id}/reset_cooldown`));

export const adminDeleteVolunteerTask = ({ id }: { id: string }) =>
  buildResponse<{}>(api.delete(`/api/admin/volunteer_tasks/${id}`));

// ── Admin event endpoints ─────────────────────────────────────────────────────

export const adminListVolunteerEvents = (params?: { status?: string }) =>
  buildResponse<VolunteerEvent[]>(api.get('/api/admin/volunteer_events', { params }));

export const adminCreateVolunteerEvent = ({ body }: { body: Partial<VolunteerEvent> }) =>
  buildResponse<VolunteerEvent>(api.post('/api/admin/volunteer_events', {
    title:        body.title,
    description:  body.description,
    credit_value: body.creditValue,
    event_date:   body.eventDate || null,
    shop_id:      body.shopId || null,
    prerequisite_tool_ids: body.prerequisiteToolIds || [],
  }));

export const adminUpdateVolunteerEvent = ({ id, body }: { id: string; body: Partial<VolunteerEvent> }) =>
  buildResponse<VolunteerEvent>(api.put(`/api/admin/volunteer_events/${id}`, {
    title:        body.title,
    description:  body.description,
    credit_value: body.creditValue,
    event_date:   body.eventDate || null,
    shop_id:      body.shopId || null,
    prerequisite_tool_ids: body.prerequisiteToolIds || [],
  }));

export const adminCloseVolunteerEvent = ({ id }: { id: string }) =>
  buildResponse<VolunteerEvent>(api.post(`/api/admin/volunteer_events/${id}/close`));

export const adminAddEventAttendee = ({ id, memberId }: { id: string; memberId: string }) =>
  buildResponse<VolunteerEvent>(api.post(`/api/admin/volunteer_events/${id}/add_attendee`, {
    member_id: memberId,
  }));

export const adminRemoveEventAttendee = ({ id, memberId }: { id: string; memberId: string }) =>
  buildResponse<VolunteerEvent>(api.delete(`/api/admin/volunteer_events/${id}/remove_attendee`, {
    data: { member_id: memberId },
  }));

export const adminDeleteVolunteerEvent = ({ id }: { id: string }) =>
  buildResponse<{}>(api.delete(`/api/admin/volunteer_events/${id}`));

export const listVolunteerReviews = async () =>
  (await api.get<VolunteerClaimReview[]>('/api/volunteer/task_reviews')).data;

export const decideVolunteerReview = (claim: VolunteerClaimReview, decision: string, reason: string) =>
  api.post(`/api/volunteer/task_reviews/${claim.id}/decision`, { decision, reason, claim_token: claim.claimToken });
