import type { ReportEvidence, ReportMediaRef } from '@klin/types';

/**
 * Evidence is whatever the reporter chose to send. These helpers never trust a path from outside:
 * the request names a report and a position in that report's own media list, and the path is read from the database row.
 */

function isRef(m: unknown): m is ReportMediaRef {
  if (!m || typeof m !== 'object') return false;
  const r = m as Record<string, unknown>;
  return typeof r.bucket === 'string' && typeof r.path === 'string' && (r.kind === 'image' || r.kind === 'video');
}

/** A storage path is relative and plain: no traversal, no empty segments, no scheme. */
export function isSafeStoragePath(p: string): boolean {
  if (!p || p.length > 1024 || p.startsWith('/') || p.includes('\\') || p.includes('\0')) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(p)) return false;
  return p.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..');
}

export function isSafeBucket(b: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{0,62}$/i.test(b);
}

export function mediaOf(evidence: unknown): ReportMediaRef[] {
  if (!evidence || typeof evidence !== 'object') return [];
  const m = (evidence as ReportEvidence).media;
  return Array.isArray(m) ? m.filter(isRef) : [];
}

export function textOf(evidence: unknown): string | null {
  if (!evidence || typeof evidence !== 'object') return null;
  const t = (evidence as ReportEvidence).text;
  return typeof t === 'string' && t.trim() ? t : null;
}

/** The index a client asks for: a whole number, in range for this report's media. */
export function parseMediaIndex(v: unknown, count: number): number | null {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= count) return null;
  return v;
}

/**
 * Choose the file to sign. `fromReport` is the media list of the report row, read on the server.
 * Returns null unless the index is valid and the reference is well formed.
 */
export function pickEvidence(fromReport: unknown, index: unknown): ReportMediaRef | null {
  const list = mediaOf(fromReport);
  const i = parseMediaIndex(index, list.length);
  if (i === null) return null;
  const ref = list[i]!;
  return isSafeBucket(ref.bucket) && isSafeStoragePath(ref.path) ? ref : null;
}

/** The audit RPC has the last word: only sign what it confirmed for this report. */
export function confirmedBy(ref: ReportMediaRef, confirmed: unknown): boolean {
  return mediaOf({ media: confirmed }).some((m) => m.bucket === ref.bucket && m.path === ref.path);
}
