import { photoUpload } from './photoUpload';

export interface FixPerson { id: string; name: string }
export interface TicketPhoto { id: string; status: 'pending' | 'ready' | 'failed' | 'unavailable'; failureReason?: string }
export interface FixTicketEvent {
  id: string; kind: string; note?: string; actor: string; createdAt: string; changes: Record<string, unknown>;
  photos?: TicketPhoto[];
  fileLinks?: { url: string; label: string }[];
}
export interface ToolOutageResult {
  affectedCount: number;
  affectedReservations: { id: string; startAt: string }[];
}
export interface FixTicket {
  reporter?: FixPerson;
  closedBy?: FixPerson | null;
  toolHidden?: boolean;
  id: string; title: string; description: string; category: string; status: string; confirmation: string;
  priority: number | null; submittedPriority: number | null; shopId?: string; shopName?: string;
  toolId?: string; toolName?: string; uncataloguedTool?: string; outOfService: boolean;
  publicReadOnly: boolean; iBrokeIt: boolean; iCanFixIt: boolean; assignees: FixPerson[];
  announceToSlack: boolean; announcementNote: string; bountyId?: string; bountyUrl?: string;
  rewardStatus?: string; revision: number; createdAt: string; updatedAt: string; deliveryFailed?: boolean;
  capabilities: Record<string, boolean>;
  events?: FixTicketEvent[];
}
export interface FixCatalog {
  bountyMaxCredit?: number;
  assignees?: FixPerson[];
  shops: FixPerson[]; tools: (FixPerson & { shopId: string; outOfService: boolean; disabled?: boolean })[];
  creationUnavailableReason?: string | null;
  canCreate: boolean; openCount: number; openLimit: number | null; centralSlackEnabled: boolean;
}
export const statuses = ['open', 'in_progress', 'waiting_for_parts', 'resolved', 'rejected', 'withdrawn'];
export const activeStatuses = statuses.slice(0, 3);
export const confirmations = ['unverified', 'confirmed', 'could_not_confirm'];
export const categories = ['damaged', 'broken', 'missing', 'donation_offer', 'other'];
export const fixLabel = (value: string) => value.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
async function requestJson(path: string, body?: unknown, method = 'POST', signal?: AbortSignal) {
  const token = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/)?.[1];
  const response = await fetch(path, { credentials: 'include', cache: 'no-store', signal,
    method: body === undefined ? 'GET' : method,
    headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': token ? decodeURIComponent(token) : '' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

export async function fixRequest<T>(path: string, body?: unknown, method = 'POST', signal?: AbortSignal): Promise<T> {
  const { response, data } = await requestJson(path, body, method, signal);
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : data.message || `Request failed (${response.status}). Refresh and try again.`);
  return data;
}

const clientFailures = {
  read: 'The browser could not read the image.',
  network: 'The connection to the portal failed.',
  response: 'The portal did not confirm the upload.',
  too_large: 'The server rejected the upload as too large.',
  session: 'Sign in again and retry the upload.',
};

export class TicketPhotoError extends Error {}

// Only the dedicated, server-sanitized field is suitable for display. Never
// echo arbitrary JSON errors, stack traces or transport exception messages.
export function photoFailureReason(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 350 ||
    /https?:|bearer\b|authorization|api[ _-]?key|password|secret|xox[a-z]-|[?&=]|[a-z0-9_-]{40,}/i.test(value)) {
    return clientFailures.response;
  }
  return value;
}

function browserFailure(code: keyof typeof clientFailures): never {
  // A read or transport failure can occur before Rails sees any image.
  // Report only a fixed code and keep ticket submission independent.
  const report = () => fixRequest('/api/fix_tickets/photo_failure', { code });
  void report().catch(() => {
    if (!navigator.onLine) window.addEventListener('online', () => { void report().catch(() => {}); }, { once: true });
  });
  throw new TicketPhotoError(clientFailures[code]);
}

export async function uploadTicketPhoto(file: File, uploadId: string): Promise<string> {
  const body = await photoUpload(file, uploadId).catch(() => browserFailure('read'));
  const { response, data } = await requestJson('/api/fix_tickets/photos', body).catch(() => browserFailure('network'));
  if (response.ok && data?.photoId) return data.photoId;
  if (data?.failureReason) throw new TicketPhotoError(photoFailureReason(data.failureReason));
  if (response.status === 413) browserFailure('too_large');
  if (response.status === 401) browserFailure('session');
  return browserFailure('response');
}

export async function loadTicketPhoto(id: string, photoId: string, signal: AbortSignal): Promise<Blob> {
  const path = `/api/fix_tickets/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`;
  const response = await fetch(path, { credentials: 'include', cache: 'no-store', headers: { Accept: 'image/jpeg' }, signal });
  if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg') {
    throw new Error('Could not load photo.');
  }
  return response.blob();
}

export const fixNameHint = 'Use letters A-Z, numbers, spaces, and . , _ ( ) / -.';
export const invalidFixName = (value: string = '') => /[^A-Za-z0-9 .,_()\/\-]/.test(value);
