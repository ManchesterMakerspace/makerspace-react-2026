import { photoUpload } from './photoUpload';

export interface FixPerson { id: string; name: string }
export interface TicketPhoto { id: string; status: 'pending' | 'ready' | 'failed' | 'unavailable' }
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
export async function fixRequest<T>(path: string, body?: unknown, method = 'POST', signal?: AbortSignal): Promise<T> {
  const token = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/)?.[1];
  const response = await fetch(path, { credentials: 'include', cache: 'no-store', signal,
    method: body === undefined ? 'GET' : method,
    headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': token ? decodeURIComponent(token) : '' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : data.message || `Request failed (${response.status}). Refresh and try again.`);
  return data;
}

export async function uploadTicketPhoto(file: File, uploadId: string): Promise<string> {
  const data = await fixRequest<{ photoId: string }>('/api/fix_tickets/photos', await photoUpload(file, uploadId));
  if (!data.photoId) throw new Error('Upload did not complete.');
  return data.photoId;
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
