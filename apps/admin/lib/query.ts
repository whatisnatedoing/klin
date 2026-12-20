import type { ReportStatus } from '@klin/types';

export const REPORT_TABS = ['open', 'in_review', 'resolved', 'dismissed'] as const satisfies readonly ReportStatus[];
export type ReportTab = (typeof REPORT_TABS)[number];

export const TAB_LABEL: Record<ReportTab, string> = { open: 'Open', in_review: 'In review', resolved: 'Resolved', dismissed: 'Dismissed' };

/** Next gives a search param as string, string[] or undefined. Take the first value. */
export function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** An unknown or missing status falls back to the open queue rather than reaching the database. */
export function parseTab(v: string | string[] | undefined): ReportTab {
  const s = first(v);
  return (REPORT_TABS as readonly string[]).includes(s ?? '') ? (s as ReportTab) : 'open';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}

/** Report cursors are report ids. Anything else is dropped, so a hand-edited URL shows page one instead of an error. */
export function parseCursor(v: string | string[] | undefined): string | null {
  const s = first(v);
  return isUuid(s) ? s : null;
}

/** The queue for a tab. The RPC treats a null status as "open and in review together"; the tabs are always explicit. */
export function reportsHref(tab: ReportTab, cursor?: string | null): string {
  const q = new URLSearchParams();
  if (tab !== 'open') q.set('status', tab);
  if (cursor && isUuid(cursor)) q.set('cursor', cursor);
  const s = q.toString();
  return s ? `/reports?${s}` : '/reports';
}

/** Build "/path?a=b" from only the params that have a value. */
export function href(path: string, params: Record<string, string | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

// Subscriptions ---------------------------------------------------------------------------------------------------------------------------------------
/** Mirrors the p_filter list in admin_list_entitlements. A null filter is "everything". */
export const ENTITLEMENT_FILTERS = ['all', 'live', 'ended', 'trial', 'active', 'grace', 'billing_retry', 'cancelled', 'expired', 'refunded'] as const;
export type EntitlementFilter = (typeof ENTITLEMENT_FILTERS)[number];
export const FILTER_LABEL: Record<EntitlementFilter, string> = {
  all: 'All', live: 'Live now', ended: 'Ended', trial: 'Trial', active: 'Active', grace: 'Grace period', billing_retry: 'Billing retry', cancelled: 'Cancelled', expired: 'Expired', refunded: 'Refunded',
};

export function parseEntitlementFilter(v: string | string[] | undefined): EntitlementFilter {
  const s = first(v);
  return (ENTITLEMENT_FILTERS as readonly string[]).includes(s ?? '') ? (s as EntitlementFilter) : 'all';
}

export function subscriptionsHref(filter: EntitlementFilter, cursor?: string | null): string {
  return href('/subscriptions', { filter: filter === 'all' ? null : filter, cursor: cursor && isUuid(cursor) ? cursor : null });
}

// Waitlist -------------------------------------------------------------------------------------------------------------------------------------------
export function waitlistHref(cursor?: string | null): string {
  return href('/waitlist', { cursor: cursor && isUuid(cursor) ? cursor : null });
}

// Content --------------------------------------------------------------------------------------------------------------------------------------------
export const CONTENT_KINDS = ['daily_question', 'date_idea'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];
export const KIND_TAB_LABEL: Record<ContentKind, string> = { daily_question: 'Daily questions', date_idea: 'Date ideas' };

export function parseContentKind(v: unknown): ContentKind {
  return (CONTENT_KINDS as readonly string[]).includes(String(v)) ? (v as ContentKind) : 'daily_question';
}

export function contentHref(kind: ContentKind, cursor?: string | null): string {
  return href('/content', { kind: kind === 'daily_question' ? null : kind, cursor: cursor && isUuid(cursor) ? cursor : null });
}

// Audit log ------------------------------------------------------------------------------------------------------------------------------------------
/** Audit cursors are bigint ids, as digits. Anything else is dropped. */
export function parseBigintCursor(v: string | string[] | undefined): string | null {
  const s = first(v);
  return s && /^[1-9][0-9]{0,17}$/.test(s) ? s : null;
}

/** Action names are lower-case words joined by dots or underscores, like "user.disable". Anything else is dropped before it reaches the database. */
export function parseAuditAction(v: string | string[] | undefined): string | null {
  const s = first(v)?.trim();
  return s && /^[a-z0-9_.]{3,60}$/.test(s) ? s : null;
}

export function parseActor(v: string | string[] | undefined): string | null {
  const s = first(v)?.trim();
  return isUuid(s) ? s.toLowerCase() : null;
}

export function auditHref(f: { actor?: string | null; action?: string | null; cursor?: string | null }): string {
  return href('/audit', { actor: f.actor, action: f.action, cursor: f.cursor && /^[1-9][0-9]{0,17}$/.test(f.cursor) ? f.cursor : null });
}
