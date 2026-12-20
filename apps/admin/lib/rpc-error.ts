import type { ErrorCode } from '@klin/types';

/** What this app can tell apart. `duplicate` and `invalid_content` come from Postgres constraint codes (unique and check violations), not from the admin functions. */
export type RpcCode = ErrorCode | 'unknown' | 'duplicate' | 'invalid_content';

const CODES = new Set<string>([
  'not_signed_in', 'mfa_required', 'not_authorized', 'invalid_status', 'invalid_cursor', 'note_required', 'already_closed', 'invalid_note', 'not_found',
  'invalid_filter', 'invalid_input', 'invalid_evidence', 'invalid_reason', 'reason_required', 'cannot_disable_self', 'invalid_kind', 'invalid_role', 'last_super_admin',
]);

/**
 * The database raises an exception whose message is the machine-readable code. Anything else is "unknown",
 * except a unique violation (23505) and a check violation (23514), which the content forms can explain.
 */
export function errorCode(err: { message?: string; code?: string } | null | undefined): RpcCode {
  const m = (err?.message ?? '').trim();
  if (CODES.has(m)) return m as ErrorCode;
  if (err?.code === '23505') return 'duplicate';
  if (err?.code === '23514') return 'invalid_content';
  return 'unknown';
}

/** Plain wording for the codes this app can meet. Never echoes raw database text. */
export function explain(code: RpcCode): string {
  switch (code) {
    case 'not_authorized': return 'Your role does not allow this.';
    case 'mfa_required': return 'Your session needs its second factor. Sign in again.';
    case 'not_signed_in': return 'You are signed out. Sign in again.';
    case 'invalid_status': return 'That status is not valid.';
    case 'invalid_cursor': return 'That page link is out of date. Go back to the first page.';
    case 'invalid_filter': return 'That filter is not one we know.';
    case 'invalid_kind': return 'That kind of content is not one we know.';
    case 'invalid_role': return 'That role is not one we know.';
    case 'invalid_input': return 'Something in that request was not valid. Check it and try again.';
    case 'note_required': return 'Add a note before closing a report.';
    case 'invalid_note': return 'That note is too long (the limit is 1,000 characters).';
    case 'invalid_reason': return 'That reason is too long (the limit is 500 characters).';
    case 'reason_required': return 'Give a reason before disabling an account.';
    case 'cannot_disable_self': return 'You cannot disable your own account.';
    case 'last_super_admin': return 'That is the last working super admin, so their access cannot be removed or lowered. Make someone else a super admin first.';
    case 'already_closed': return 'This report has already been closed.';
    case 'not_found': return 'We could not find that.';
    case 'duplicate': return 'Something with that exact wording already exists.';
    case 'invalid_content': return 'The database rejected that: check the lengths and the choices, then try again.';
    default: return 'Something went wrong on our side. Try again in a moment.';
  }
}
