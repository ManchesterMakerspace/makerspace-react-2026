import axios from "axios";
import { ApiDataResponse, ApiErrorResponse } from "makerspace-ts-api-client";
import {
  Shop, Tool, ToolCheckout, CheckoutApprover, ToolCheckoutRequest, GoogleCalendarColor, ToolGroup, GroupCheckoutReview,
  FobMemberPreview
} from "app/entities/toolCheckout";
import { apiErrorMessage } from "ui/common/apiErrors";
import { attachGlobalAuthInterceptor } from "ui/common/globalAuthInterceptor";

const getCsrfToken = () => {
  const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
};

const api = attachGlobalAuthInterceptor(axios.create({ withCredentials: true }));
api.interceptors.request.use(config => {
  config.headers.set("X-XSRF-TOKEN", getCsrfToken());
  config.headers.set("Content-Type", "application/json");
  return config;
});

const photoPath = (id: string) => `/api/tools/${encodeURIComponent(id)}/photos`;

export const loadToolPhoto = async (id: string, photoId: string, signal: AbortSignal): Promise<Blob> => {
  const response = await api.get(`${photoPath(id)}/${encodeURIComponent(photoId)}`, {
    headers: { Accept: "image/jpeg" }, responseType: "blob", signal
  });
  if (!String(response.headers["content-type"]).startsWith("image/jpeg")) {
    throw new Error("Could not load photo.");
  }
  return response.data;
};

export const addToolPhoto = async (id: string, file: File, uploadId: string): Promise<string> => {
  const imageBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Unable to read image."));
    reader.readAsDataURL(file);
  });
  const result = await api.post(photoPath(id), { imageBase64, uploadId });
  if (!result.data?.photoId) throw new Error("Upload did not complete.");
  return result.data.photoId;
};

export const removeToolPhoto = (id: string, photoId: string) =>
  api.delete(`${photoPath(id)}/${encodeURIComponent(photoId)}`);

export const generateCheckoutRequiredSheet = async (kind: "shop" | "tool", id: string, copies: 1 | 2 = 2): Promise<{
  svg: string; missingChannel: boolean;
}> => {
  try {
    const response = await api.post(`/api/${kind}s/${encodeURIComponent(id)}/checkout_required_sheet`, { copies },
      { responseType: "text" });
    if (!String(response.headers["content-type"]).toLowerCase().startsWith("image/svg+xml") ||
        typeof response.data !== "string" || !response.data.includes("<svg")) {
      throw new Error("The server did not return a sheet. Please sign in again or retry.");
    }
    return { svg: response.data, missingChannel: response.headers["x-checkout-sheet-warning"] === "missing_shop_channel" };
  } catch (failure: any) {
    let body = failure.response?.data;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { body = undefined; }
    }
    const message = typeof body?.message === "string" ? body.message : body?.error;
    throw new Error(typeof message === "string" ? message :
      failure.response ? "Could not generate the sheet. Check your access and try again." :
        failure.message || "Could not generate the sheet. Please try again.");
  }
};

const wrapHeaders = (axiosHeaders: any) => ({
  get: (key: string) => axiosHeaders[key.toLowerCase()] ?? null,
  has: (key: string) => key.toLowerCase() in axiosHeaders,
});

const buildResponse = async <T>(request: Promise<any>): Promise<ApiDataResponse<T> | (ApiErrorResponse & { data?: undefined })> => {
  try {
    const res = await request;
    return { data: res.data, response: { ...res, headers: wrapHeaders(res.headers) } };
  } catch (err: any) {
    const error = {
      status: err.response?.status || 0,
      error: err.response?.data?.error || "request_failed",
      message: apiErrorMessage(err.response?.data, err.message || "Request failed")
    };
    return { error, response: err.response };
  }
};

const normalizeSlackChannel = (value?: string) =>
  value?.trim().replace(/^#+/, "") || "";

// Checkout selection deliberately opts into server-side eligibility filtering.
export const searchCheckoutMembers = (search: string) =>
  buildResponse<Array<{ id: string; firstname: string; lastname: string; status?: string; expirationTime?: number }>>(
    api.get("/api/members", { params: { search, fully_active_unexpired: true } })
  );

// ── Shops ─────────────────────────────────────────────────────────────────────

export const listShops = (_params?: any) =>
  buildResponse<Shop[]>(api.get("/api/shops"));

export const listManagedShops = (_params?: any) =>
  buildResponse<Shop[]>(api.get("/api/admin/shops"));

export const listGoogleCalendarColors = (params?: { colorId?: string }) =>
  buildResponse<{ colors: GoogleCalendarColor[] }>(api.get(
    "/api/admin/google_calendar/colors",
    { params: params?.colorId ? { color_id: params.colorId } : {} }
  ));

export const adminCreateShop = ({ body }: { body: Partial<Shop> }) =>
  buildResponse<Shop>(api.post("/api/admin/shops", {
    resource_manager_ids: body.resourceManagerIds,
    name: body.name,
    requestor_annotation: body.requestorAnnotation,
    wiki_url: body.wikiUrlOverride ?? body.wikiUrl,
    gdrive_id: body.gdriveId,
    slack_channel: normalizeSlackChannel(body.slackChannel),
    slack_announce_empty_reservations: body.slackAnnounceEmptyReservations,
    reservable: body.reservable,
    max_concurrent_reservations: body.maxConcurrentReservations,
    reservation_horizon_days: body.reservationHorizonDays,
    minimum_advance_notice_hours: body.minimumAdvanceNoticeHours,
    prohibit_same_day_reservations: body.prohibitSameDayReservations,
    reservation_full_day: body.reservationFullDay,
    duration_fees: body.durationFees?.map(fee => ({ invoice_option_id: fee.invoiceOptionId, minimum_hours: fee.minimumHours, maximum_hours: fee.maximumHours, full_day: fee.fullDay })),
    max_reservation_duration_hours: body.maxReservationDurationHours,
    reservation_requires_approval: body.reservationRequiresApproval,
    reservation_prerequisite_tool_ids: body.reservationPrerequisiteToolIds || [],
    color_id: body.colorId,
    floor_name: body.floorName,
  }));

export const adminUpdateShop = ({ id, body }: { id: string; body: Partial<Shop> }) =>
  buildResponse<Shop>(api.put(`/api/admin/shops/${id}`, {
    resource_manager_ids: body.resourceManagerIds,
    name: body.name,
    requestor_annotation: body.requestorAnnotation,
    wiki_url: body.wikiUrlOverride ?? body.wikiUrl,
    gdrive_id: body.gdriveId,
    slack_channel: normalizeSlackChannel(body.slackChannel),
    disabled: body.disabled,
    ...(body.slackAnnounceEmptyReservations !== undefined && {
      slack_announce_empty_reservations: body.slackAnnounceEmptyReservations,
    }),
    reservable: body.reservable,
    max_concurrent_reservations: body.maxConcurrentReservations,
    reservation_horizon_days: body.reservationHorizonDays,
    minimum_advance_notice_hours: body.minimumAdvanceNoticeHours,
    prohibit_same_day_reservations: body.prohibitSameDayReservations,
    reservation_full_day: body.reservationFullDay,
    duration_fees: body.durationFees?.map(fee => ({ invoice_option_id: fee.invoiceOptionId, minimum_hours: fee.minimumHours, maximum_hours: fee.maximumHours, full_day: fee.fullDay })),
    max_reservation_duration_hours: body.maxReservationDurationHours,
    reservation_requires_approval: body.reservationRequiresApproval,
    ...(body.reservationPrerequisiteToolIds !== undefined && {
      reservation_prerequisite_tool_ids: body.reservationPrerequisiteToolIds,
    }),
    color_id: body.colorId,
    floor_name: body.floorName,
    ...(body.resourceManagerIds !== undefined && {
      resource_manager_ids: body.resourceManagerIds,
    }),
  }));

export const adminDeleteShop = ({ id }: { id: string }) =>
  buildResponse<{}>(api.delete(`/api/admin/shops/${id}`));

// Kept separate from the full shop update so a shop-scoped resource manager
// can change request instructions without receiving permission to change
// admin/board-only shop settings.
export const adminUpdateShopAnnotation = ({ id, annotation }: { id: string; annotation: string | null }) =>
  buildResponse<Shop>(api.patch(`/api/admin/shops/${id}/requestor_annotation`, { requestor_annotation: annotation }));

// ── Tools ─────────────────────────────────────────────────────────────────────

export const listTools = (params?: { shopId?: string }) =>
  buildResponse<Tool[]>(api.get("/api/admin/tools", {
    params: params?.shopId ? { shop_id: params.shopId } : {}
  }));

const toolSettingsBody = (body: Partial<Tool>) => ({
  checkout_training_plan_url: body.checkoutTrainingPlanUrl,
  checkout_expiration_years: body.checkoutExpirationYears,
  name: body.name,
  requestor_annotation: body.requestorAnnotation,
  wiki_url: body.wikiUrlOverride ?? body.wikiUrl,
  gdrive_id: body.gdriveId,
  description: body.description,
  notes: body.notes,
  allow_pending: body.allowPending,
  grants_fob_issuance: body.grantsFobIssuance,
  shop_id: body.shopId,
  location_id: body.locationId,
  disabled: body.disabled,
  open: body.open,
  announce: body.announce,
  announce_channel: body.announceChannel === undefined ? undefined : normalizeSlackChannel(body.announceChannel),
  users_channel: body.usersChannel === undefined ? undefined : normalizeSlackChannel(body.usersChannel),
  prerequisite_ids: body.prerequisiteIds,
  reservable: body.reservable,
  max_concurrent_reservations: body.maxConcurrentReservations,
  reservation_horizon_days: body.reservationHorizonDays,
  minimum_advance_notice_hours: body.minimumAdvanceNoticeHours,
  prohibit_same_day_reservations: body.prohibitSameDayReservations,
  reservation_full_day: body.reservationFullDay,
  duration_fees: body.durationFees?.map(fee => ({ invoice_option_id: fee.invoiceOptionId, minimum_hours: fee.minimumHours, maximum_hours: fee.maximumHours, full_day: fee.fullDay })),
  max_reservation_duration_hours: body.maxReservationDurationHours,
  reservation_requires_approval: body.reservationRequiresApproval,
  reservation_prerequisite_tool_ids: body.reservationPrerequisiteToolIds,
});

export const adminCreateTool = ({ body }: { body: Partial<Tool> }) =>
  buildResponse<Tool>(api.post("/api/admin/tools", toolSettingsBody(body)));

export const adminUpdateTool = ({ id, body }: { id: string; body: Partial<Tool> }) =>
  buildResponse<Tool>(api.put("/api/admin/tools/" + id, toolSettingsBody(body)));

export const adminDeleteTool = ({ id }: { id: string }) =>
  buildResponse<{}>(api.delete(`/api/admin/tools/${id}`));

// Separate from adminUpdateTool: any checkout approver for this tool may set
// notes, not just shop managers/admins -- see #189.
export const adminUpdateToolNotes = ({ id, notes }: { id: string; notes: string }) =>
  buildResponse<Tool>(api.patch(`/api/admin/tools/${id}/notes`, { notes }));

const tableParams = (params?: any) => ({
  ...(params?.orderBy && { order_by: params.orderBy }),
  ...(params?.order && { order: params.order }),
  ...(params?.pageNum !== undefined && { page_num: params.pageNum }),
  ...(params?.search && { search: params.search }),
});

export const listAvailableTools = (params?: { shopId?: string }) =>
  buildResponse<Tool[]>(api.get("/api/tools", { params: params?.shopId ? { shop_id: params.shopId } : {} }));

// ── Tool Checkouts ────────────────────────────────────────────────────────────

export const listToolCheckouts = (params?: {
  memberId?: string;
  shopId?: string;
  toolId?: string;
  active?: boolean;
  status?: string;
  // true: only reinstated pairs (superseded revoked row + its replacement);
  // false: leave out revoked rows that an active checkout has superseded.
  reinstated?: boolean;
  // Only checkouts held by members who are currently active (unexpired, not revoked/inactive).
  activeMembersOnly?: boolean;
}) =>
  buildResponse<ToolCheckout[]>(api.get("/api/admin/tool_checkouts", {
    params: {
      ...(params?.memberId && { member_id: params.memberId }),
      ...(params?.shopId && { shop_id: params.shopId }),
      ...(params?.toolId && { tool_id: params.toolId }),
      ...(params?.active !== undefined && { active: params.active }),
      ...(params?.status && { status: params.status }),
      ...(params?.reinstated !== undefined && { reinstated: params.reinstated }),
      ...(params?.activeMembersOnly && { active_members_only: true }),
    }
  }));

export const listMemberCheckouts = (params?: {
  memberId?: string;
  shopId?: string;
  active?: boolean;
  status?: string;
  includeHidden?: boolean;
}) =>
  buildResponse<ToolCheckout[]>(api.get("/api/tool_checkouts", {
    params: {
      ...(params?.memberId && { member_id: params.memberId }),
      ...(params?.shopId && { shop_id: params.shopId }),
      ...(params?.active !== undefined && { active: params.active }),
      ...(params?.status && { status: params.status }),
      ...(params?.includeHidden && { include_hidden: true }),
    }
  }));

// `source: "fob"` records that the approver identified the member by tapping their fob.
export const adminCreateToolCheckout = ({ body }: {
  body: { memberId: string; toolId: string; source?: "fob" }
}) =>
  buildResponse<ToolCheckout & { unmetPrerequisites?: string[] }>(
    api.post("/api/admin/tool_checkouts", {
      member_id: body.memberId,
      tool_id: body.toolId,
      ...(body.source && { source: body.source }),
    })
  );

// Who a tapped fob belongs to, and whether they can be checked out on the tool.
// Nothing is created; the approver confirms and then posts the checkout.
export const lookupToolCheckoutCard = ({ toolId, toolGroupId, uid }: { toolId?: string; toolGroupId?: string; uid: string }) =>
  buildResponse<FobMemberPreview>(
    api.post("/api/admin/tool_checkouts/lookup_card", {
      ...(toolId && { tool_id: toolId }),
      ...(toolGroupId && { tool_group_id: toolGroupId }),
      uid,
    })
  );

export const adminRevokeToolCheckout = ({ id, body }: {
  id: string;
  body: { revocationReason: string }
}) =>
  buildResponse<ToolCheckout>(
    api.delete(`/api/admin/tool_checkouts/${id}`, {
      data: { revocation_reason: body.revocationReason }
    })
  );

// Admin/board only. Keeps the revoked record and creates a new active checkout.
export const adminReinstateToolCheckout = ({ id, body }: {
  id: string;
  body: { reason: string }
}) =>
  buildResponse<ToolCheckout>(
    api.post(`/api/admin/tool_checkouts/${id}/reinstate`, { reason: body.reason })
  );

export const listToolCheckoutRequests = (params?: any) =>
  buildResponse<ToolCheckoutRequest[]>(api.get("/api/admin/tool_checkout_requests", {
    params: { ...tableParams(params), include_groups: true }
  }));

export const listMyToolCheckoutRequests = (params?: any) =>
  buildResponse<ToolCheckoutRequest[]>(api.get("/api/tool_checkout_requests", {
    params: { ...tableParams(params), include_groups: true }
  }));

export const createToolCheckoutRequest = ({ body }: {
  body: { toolId?: string; toolGroupId?: string; note?: string }
}) =>
  buildResponse<ToolCheckoutRequest>(api.post("/api/tool_checkout_requests", {
    tool_id: body.toolId,
    tool_group_id: body.toolGroupId,
    note: body.note,
  }));

export const updateToolCheckoutRequest = ({ id, body }: {
  id: string;
  body: { note?: string }
}) =>
  buildResponse<ToolCheckoutRequest>(api.put(`/api/tool_checkout_requests/${id}`, {
    note: body.note,
  }));

export const deleteToolCheckoutRequest = ({ id }: { id: string }) =>
  buildResponse<{}>(api.delete(`/api/tool_checkout_requests/${id}`));

// An approver declines an open request; the reason is shown to the requester.
export const declineToolCheckoutRequest = ({ id, body }: {
  id: string;
  body: { reason: string }
}) =>
  buildResponse<ToolCheckoutRequest>(api.post(`/api/admin/tool_checkout_requests/${id}/decline`, {
    reason: body.reason,
  }));

// ── Checkout Approvers ────────────────────────────────────────────────────────

export const listCheckoutApprovers = (_params?: any) =>
  buildResponse<CheckoutApprover[]>(api.get("/api/admin/checkout_approvers"));

export const adminCreateCheckoutApprover = ({ body }: {
  body: { memberId: string; shopIds: string[]; toolIds: string[]; toolGroupIds?: string[] }
}) =>
  buildResponse<CheckoutApprover>(api.post("/api/admin/checkout_approvers", {
    member_id: body.memberId,
    shop_ids: body.shopIds,
    tool_ids: body.toolIds,
    tool_group_ids: body.toolGroupIds,
  }));

export const adminUpdateCheckoutApprover = ({ id, body }: {
  id: string;
  body: { shopIds: string[]; toolIds: string[]; toolGroupIds?: string[] }
}) =>
  buildResponse<CheckoutApprover>(api.put(`/api/admin/checkout_approvers/${id}`, {
    shop_ids: body.shopIds,
    tool_ids: body.toolIds,
    tool_group_ids: body.toolGroupIds,
  }));

export const adminDeleteCheckoutApprover = ({ id }: { id: string }) =>
  buildResponse<{}>(api.delete(`/api/admin/checkout_approvers/${id}`));

export const listToolGroups = (shopId?: string) => buildResponse<ToolGroup[]>(
  api.get('/api/tool_groups', { params: { shop_id: shopId } }));
export const saveToolGroup = (body: Partial<ToolGroup>) => {
  const data = {
    name: body.name, shop_id: body.shopId, description: body.description,
    prerequisite_ids: body.prerequisiteIds, included_tool_ids: body.includedToolIds,
    reservable: body.reservable, requestable: body.requestable, announce: body.announce,
    announce_channel: body.announceChannel, revision: body.revision,
    checkout_training_plan_url: body.checkoutTrainingPlanUrl,
  };
  return buildResponse<ToolGroup>(body.id
    ? api.put(`/api/tool_groups/${body.id}`, data) : api.post('/api/tool_groups', data));
};
export const archiveToolGroup = (group: ToolGroup) => buildResponse<{}>(
  api.delete(`/api/tool_groups/${group.id}`, { data: { revision: group.revision } }));
export const reviewToolGroup = (id: string, memberId?: string) => buildResponse<GroupCheckoutReview>(
  api.get(`/api/tool_groups/${id}/review`, { params: { member_id: memberId } }));
export const approveToolGroup = (id: string, memberId: string, revision: number, requestId?: string) =>
  buildResponse<{ checkouts: ToolCheckout[]; skipped: ToolCheckout[]; approvalBatchId: string }>(
    api.post(`/api/tool_groups/${id}/approve`, { member_id: memberId, revision, request_id: requestId }));

// This endpoint is intentionally available to admin/board, the tool's shop
// resource managers, and every additional checkout approver for the tool.
export const adminUpdateToolAnnotation = ({ id, annotation }: { id: string; annotation: string | null }) =>
  buildResponse<Tool>(api.patch(`/api/admin/tools/${id}/requestor_annotation`, { requestor_annotation: annotation }));

export const updateCheckoutExpiration = (checkout: ToolCheckout, expiresOn: string | null) =>
  buildResponse<ToolCheckout>(api.patch(`/api/admin/tool_checkouts/${checkout.id}/expiration`, {
    expires_on: expiresOn, expiration_revision: checkout.expirationRevision ?? 0,
  }));
export const bulkUpdateCheckoutExpirations = (toolId: string, expiresOn: string) =>
  buildResponse<{ affectedCount: number }>(api.post(`/api/admin/tools/${toolId}/checkout_expirations`, { expires_on: expiresOn }));
