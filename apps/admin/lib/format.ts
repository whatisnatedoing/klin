import type { ReportReason, ReportTargetKind } from '@klin/types';

export const REASON_LABEL: Record<ReportReason, string> = {
  threats_or_abuse: 'Threats or abuse',
  harassment: 'Harassment',
  unwanted_sexual_content: 'Unwanted sexual content',
  private_image_shared: 'Private image shared',
  hate: 'Hate',
  self_harm: 'Self-harm',
  spam_or_scam: 'Spam or scam',
  other: 'Something else',
};

export const KIND_LABEL: Record<ReportTargetKind, string> = {
  message: 'Message', memory: 'Memory', diary_entry: 'Diary entry', letter: 'Letter', photo: 'Photo', video: 'Video', other: 'Other',
};

export function label<K extends string>(map: Record<K, string>, key: string): string {
  return (map as Record<string, string>)[key] ?? key.replace(/_/g, ' ');
}

/** "5 min", "3 h", "2 d", "6 w", "4 mo". Short on purpose, for list rows. */
export function ageLabel(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  if (d < 14) return `${d} d`;
  if (d < 70) return `${Math.floor(d / 7)} w`;
  return `${Math.floor(d / 30)} mo`;
}

/** "5 min ago", or "just now". */
export function ago(iso: string, now: number = Date.now()): string {
  const a = ageLabel(iso, now);
  return a === 'just now' || a === '' ? a : `${a} ago`;
}

/** 20 Dec 2026, 14:05 (UTC). Fixed zone, so server and browser agree. */
export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }).format(d);
  return `${date}, ${time} UTC`;
}

export function count(n: number): string {
  return new Intl.NumberFormat('en-GB').format(n);
}

/** 20 Dec 2026, no time. */
export function dateOnly(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}

export const SUB_STATUS_LABEL: Record<string, string> = {
  trial: 'Trial', active: 'Active', grace: 'Grace period', billing_retry: 'Billing retry', cancelled: 'Cancelled', expired: 'Expired', refunded: 'Refunded',
};
export const STORE_LABEL: Record<string, string> = { app_store: 'App Store', play_store: 'Google Play', promotional: 'Promotional', other: 'Other' };
export const PLAN_SOURCE_LABEL: Record<string, string> = { own: 'their own subscription', partner: "their partner's subscription", none: 'no subscription' };
export const SPACE_LABEL: Record<string, string> = { none: 'Not in a space', left: 'Left their space', pending: 'Invite pending', active: 'In an active space', ended: 'Space ended' };

/** First eight characters of an id, for list rows. The full id is always available in a title or the detail page. */
export function shortId(id: string | null | undefined): string {
  return id ? `${id.slice(0, 8)}…` : '';
}
