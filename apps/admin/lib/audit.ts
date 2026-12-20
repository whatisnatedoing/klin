import type { AuditTargetKind } from '@klin/types';

/** Friendly names for the actions the admin functions write. An action we do not know is shown as written, never hidden. */
const ACTION_LABEL: Record<string, string> = {
  'report.view': 'Opened a report',
  'report.evidence_access': 'Opened report evidence',
  'report.in_review': 'Marked a report in review',
  'report.resolved': 'Resolved a report',
  'report.dismissed': 'Dismissed a report',
  'user.lookup': 'Looked up an account',
  'user.disable': 'Disabled an account',
  'user.enable': 'Re-enabled an account',
  'waitlist.list': 'Opened the waitlist',
  'daily_question.create': 'Added a daily question',
  'daily_question.update': 'Edited a daily question',
  'daily_question.activate': 'Switched a daily question on',
  'daily_question.deactivate': 'Switched a daily question off',
  'date_idea.create': 'Added a date idea',
  'date_idea.update': 'Edited a date idea',
  'date_idea.activate': 'Switched a date idea on',
  'date_idea.deactivate': 'Switched a date idea off',
  'admin.grant': 'Granted an admin role',
  'admin.revoke': 'Revoked admin access',
};

export const KNOWN_ACTIONS: readonly string[] = Object.keys(ACTION_LABEL);

export function actionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action.replace(/[._]/g, ' ');
}

export const TARGET_LABEL: Record<AuditTargetKind, string> = {
  report: 'Report', user: 'Account', entitlement: 'Subscription', waitlist: 'Waitlist', daily_question: 'Daily question', date_idea: 'Date idea', admin: 'Admin', audit: 'Audit log',
};

/**
 * Only these keys are ever shown from before_meta / after_meta, and only as short plain values. The rest of a row (a question's wording, a storage path,
 * anything else the database may have recorded) is left out, so the log screen can never become a way to read content.
 */
const SAFE_KEYS = ['status', 'role', 'disabled', 'active', 'tier', 'category', 'kind', 'locale', 'has_note', 'long_distance_friendly'] as const;

export type MetaFact = { key: string; value: string };

export function safeMeta(meta: Record<string, unknown> | null | undefined): MetaFact[] {
  if (!meta || typeof meta !== 'object') return [];
  const out: MetaFact[] = [];
  for (const key of SAFE_KEYS) {
    const v = meta[key];
    if (typeof v === 'boolean') out.push({ key, value: v ? 'yes' : 'no' });
    else if (typeof v === 'string' && v.length > 0 && v.length <= 40) out.push({ key, value: v.replace(/_/g, ' ') });
  }
  return out;
}

/** "role: support → moderator". Only keys that changed (or exist on one side). */
export function changeSummary(before: Record<string, unknown> | null, after: Record<string, unknown> | null): string[] {
  const b = new Map(safeMeta(before).map((f) => [f.key, f.value]));
  const a = new Map(safeMeta(after).map((f) => [f.key, f.value]));
  const keys = [...new Set([...b.keys(), ...a.keys()])];
  const lines: string[] = [];
  for (const k of keys) {
    const x = b.get(k), y = a.get(k);
    if (x === y) continue;
    lines.push(`${k.replace(/_/g, ' ')}: ${x ?? '—'} → ${y ?? '—'}`);
  }
  return lines;
}
