import { Capacitor } from '@capacitor/core';
import { saveAndroidGiftPdf } from 'native/giftPdf';

export interface GiftPrice {
  months: number;
  amountCents: number;
  currency: string;
  priceVersion: string;
}

export interface GiftOptions {
  options: GiftPrice[];
  canPurchase: boolean;
  canRedeem: boolean;
  redemptionEnabled?: boolean;
  subscriber: boolean;
  nextPaymentDate?: string;
}

export interface Certificate {
  id: number;
  invoiceId?: string;
  reviewReason?: string;
  transactionId?: string;
  months: number;
  amountCents: number;
  currency: string;
  status: 'pending' | 'failed' | 'outstanding' | 'review' | 'refund_requested' | 'refunding' | 'refunded' | 'redeemed';
  canDownload: boolean;
  canRequestRefund: boolean;
  canRefund: boolean;
  canDenyRefund: boolean;
  applicationState?: 'held' | 'review' | 'applied';
  createdAt: string;
  purchasedAt?: string;
  settledAt?: string;
  redeemedAt?: string;
  purchaserId?: string;
  purchaserName?: string;
  memberId?: string;
  memberName?: string;
  expirationTime?: number;
}

export interface GiftPurchase {
  months: number;
  paymentMethodId: string;
  priceVersion: string;
  requestId: string;
}

export interface GiftFilters {
  status: string;
  index?: string;
  purchaserId?: string;
  memberId?: string;
  from?: string;
  to?: string;
}

const memberPath = '/api/billing/gift_certificates';
const adminPath = '/api/admin/billing/gift_certificates';
export const pageSize = 10;

// Keep the bearer secret out of Redux, analytics, and errors (including failed request objects).
export class GiftError extends Error {
  constructor(public readonly status: number) {
    super('Gift certificate request failed.');
  }
}

async function request(path: string, method = 'GET', body?: unknown) {
  const token = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
  const response = await fetch(path, {
    method, credentials: 'include', cache: 'no-store',
    headers: {
      Accept: path.endsWith('/pdf') ? 'application/pdf' : 'application/json',
      'Content-Type': 'application/json',
      'X-XSRF-TOKEN': token ? decodeURIComponent(token[1]) : '',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new GiftError(response.status);
  return response;
}

interface GiftActionStatus {
  enabled: boolean;
  blockers: string[];
}

export interface GiftReadiness {
  deploymentEnabled: boolean;
  fullyConfigured: boolean;
  salesPaused: boolean;
  checkFailed: boolean;
  purchase: GiftActionStatus;
  redemption: GiftActionStatus;
  plans: Array<{ variable: string; months: number; source: 'default' | 'override'; value: string; available: boolean }>;
}

export async function giftReadiness(): Promise<GiftReadiness> {
  const result = await (await request('/api/admin/system_configs/gift_certificate_readiness')).json();
  if (!Array.isArray(result?.purchase?.blockers) || !Array.isArray(result?.redemption?.blockers) ||
      !Array.isArray(result.plans)) throw new Error('Gift certificate settings unavailable.');
  return result;
}

export function validGiftCode(code: string) {
  if (!/^[0-9]{14}$/.test(code)) return false;
  const sum = Array.from(code).reduce((total, char, index) => {
    const value = Number(char) * (index % 2 === 0 ? 2 : 1);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return sum % 10 === 0;
}

export async function giftOptions(memberId?: string): Promise<GiftOptions> {
  const query = memberId ? '?' + new URLSearchParams({ memberId }) : '';
  return (await request(memberPath + '/options' + query)).json();
}

export interface GiftRecipient {
  memberId: string;
  assisted?: boolean;
}

export async function redeemGift(code: string, requestId: string, { memberId, assisted }: GiftRecipient): Promise<Certificate> {
  // Rails checks this against the live session for self-service claims, even after a login in another tab.
  if (!memberId) throw new GiftError(403);
  if (!validGiftCode(code)) throw new GiftError(422);
  const path = assisted ? adminPath : memberPath;
  return (await request(path + '/redeem', 'POST', { code, requestId, memberId })).json();
}

export async function purchaseGift(purchase: GiftPurchase): Promise<Certificate> {
  return (await request(memberPath, 'POST', purchase)).json();
}

type PurchaseCounts = Partial<Record<Certificate['status'], number>>;

function purchaseCounts(headers: Headers, gifts: Certificate[], total: number): PurchaseCounts | undefined {
  const counts = headers.get('Gift-Status-Counts');
  if (counts) {
    try {
      return JSON.parse(counts);
    } catch {
      // Keep the purchases usable even if the optional summary header is unreadable.
    }
  }
  // An older server only sends the total. Never present one page as the full breakdown.
  if (gifts.length !== total) return undefined;
  const result: PurchaseCounts = {};
  for (const gift of gifts) result[gift.status] = (result[gift.status] ?? 0) + 1;
  return result;
}

export async function listGifts(page: number, filters?: GiftFilters) {
  const query = new URLSearchParams({ page: String(page), perPage: String(pageSize) });
  if (filters) Object.entries(filters).forEach(([name, value]) => {
    if (value) query.set(name, value);
  });
  const response = await request((filters ? adminPath : memberPath) + '?' + query);
  const gifts: Certificate[] = await response.json();
  const total = Number(response.headers.get('Total-Items') ?? gifts.length);
  const available = response.headers.has('Available-Items') ? Number(response.headers.get('Available-Items')) : undefined;
  const statusCounts = filters ? undefined : purchaseCounts(response.headers, gifts, total);
  return { gifts, total, available, statusCounts };
}

export const refundGift = (transactionId: string, admin: boolean) =>
  request('/api/' + (admin ? 'admin/' : '') + 'billing/transactions/' + encodeURIComponent(transactionId), 'DELETE');

export const denyRefund = (id: number, reason: string) =>
  request(adminPath + '/' + id + '/deny_refund', 'POST', { reason });

export async function downloadGift(id: number) {
  const response = await request(memberPath + '/' + id + '/pdf');
  if (response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/pdf') throw new GiftError(502);
  const pdf = await response.blob();
  const filename = 'gift-' + id + '.pdf';
  if (Capacitor.getPlatform() === 'android') return saveAndroidGiftPdf(filename, pdf);

  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
