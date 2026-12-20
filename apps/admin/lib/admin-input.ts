import { DISABLE_REASON_MAX, ADMIN_ROLES, type AdminRole } from '@klin/types';
import { isUuid } from '@/lib/query';

/** The reason that goes with disabling an account: required, at most 500 characters (admin_set_user_disabled). Re-enabling needs none. */
export function checkReason(raw: string, disabling: boolean): { ok: true; reason: string | null } | { ok: false; error: string } {
  const reason = raw.trim();
  if (!disabling) return { ok: true, reason: reason === '' ? null : reason.slice(0, DISABLE_REASON_MAX) };
  if (reason === '') return { ok: false, error: 'Give a reason. It is kept in the audit log.' };
  const n = [...reason].length;
  if (n > DISABLE_REASON_MAX) return { ok: false, error: `The reason can be at most ${DISABLE_REASON_MAX} characters (it is ${n}).` };
  return { ok: true, reason };
}

/** A lookup is an exact email address or an account id. No searching, so no browsing. */
export type Lookup = { ok: true; query: string; kind: 'id' | 'email' } | { ok: false; error: string };
export function parseLookup(raw: string): Lookup {
  const q = raw.trim().toLowerCase();
  if (q === '') return { ok: false, error: 'Enter an email address or an account id.' };
  if (isUuid(q)) return { ok: true, query: q, kind: 'id' };
  const email = raw.trim().toLowerCase();
  if (/^[^\s@]{1,64}@[^\s@]{1,255}$/.test(email) && email.includes('.', email.indexOf('@'))) return { ok: true, query: email, kind: 'email' };
  return { ok: false, error: 'That is not an exact email address or an account id. Partial searches are not supported.' };
}

export function isRole(v: unknown): v is AdminRole {
  return typeof v === 'string' && (ADMIN_ROLES as readonly string[]).includes(v);
}

/** The text a person must see accepted before a destructive action goes through. Sent by a checkbox; checked again on the server. */
export const CONFIRMED = 'yes';
