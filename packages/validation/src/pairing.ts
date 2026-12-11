// Invitation codes: 10 characters from a 30 symbol alphabet with no look-alikes (no 0 O 1 I L U). This must match
// private.normalise_invite_code in supabase/migrations/20261115000300_pairing.sql; the tests pin both ends.
export const INVITE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const VALID = /^[2-9A-HJKMNP-TV-Z]{10}$/;

/** Strip spaces, dashes and case, as the server does. Returns null when it cannot be a code. */
export function normaliseInviteCode(input: string): string | null {
  const c = input.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return VALID.test(c) ? c : null;
}

/** How a code is shown to people: two groups of five, easier to read out and to type. */
export function formatInviteCode(code: string): string {
  const c = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return c.length > 5 ? `${c.slice(0, 5)} ${c.slice(5, 10)}` : c;
}

/** Pull a code out of whatever was pasted: the bare code, or a join link containing it. */
export function extractInviteCode(pasted: string): string | null {
  const fromLink = pasted.match(/\/join\/([A-Za-z0-9-]+)/);
  return normaliseInviteCode(fromLink?.[1] ?? pasted);
}

export const RELATIONSHIP_KINDS = ['dating', 'engaged', 'married', 'long_distance', 'other'] as const;
export type RelationshipKind = (typeof RELATIONSHIP_KINDS)[number];
