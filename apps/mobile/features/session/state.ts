// Where a signed-in person belongs, worked out from what the database says. Pure, so every case has a test.
import type { ProfilePrivateRow, RelationshipStatus } from '@klin/types';

export type AppState =
  | 'loading'
  | 'signed_out'
  | 'onboarding'   // account exists, setup not finished
  | 'deleting'     // asked to delete: offer to restore
  | 'unpaired'     // set up, not in a space
  | 'waiting'      // started a space, partner has not joined
  | 'paired'
  | 'archive';      // the space ended and is still readable (30 days): read-only, with a way to start again

export type SpaceInfo = { id: string; status: RelationshipStatus; partnerName: string | null; startedOn: string | null; partnerId: string | null; partnerAvatarPath: string | null; partnerNickname: string | null;
  /** Whether the two of you have switched on long-distance mode, and the time zone your partner's phone last reported. */
  longDistance?: boolean; partnerTimezone?: string | null } | null;

/** A space that ended recently, still readable for the 30 day window. Leaving ends it for both people at once. */
export type EndedSpace = { endedAt: string; readOnlyUntil: string; partnerName: string | null } | null;

/** Whether you can add or change things. Only an active or waiting space is writable; an ended one is for reading. */
export function isWritable(state: AppState): boolean {
  return state === 'paired' || state === 'waiting';
}

export function deriveState(input: {
  hasSession: boolean;
  loaded: boolean;
  priv: Pick<ProfilePrivateRow, 'onboarded_at' | 'deletion_requested_at'> | null;
  space: SpaceInfo;
}): AppState {
  if (!input.hasSession) return 'signed_out';
  if (!input.loaded) return 'loading';
  const { priv, space } = input;
  if (!priv) return 'onboarding';
  if (priv.deletion_requested_at) return 'deleting';
  if (!priv.onboarded_at) return 'onboarding';
  if (!space) return 'unpaired';
  if (space.status === 'pending') return 'waiting';
  if (space.status === 'active') return 'paired';
  if (space.status === 'ended') return 'archive';   // only handed over while it is still inside the 30 day window
  return 'unpaired';
}

/** The route a state starts on. */
export function homeFor(state: AppState): string {
  switch (state) {
    case 'signed_out': return '/(auth)/welcome';
    case 'onboarding': return '/(onboarding)/you';
    case 'deleting': return '/restore';
    case 'unpaired': return '/(pairing)/start';
    case 'waiting': case 'paired': case 'archive': return '/(tabs)/home';
    default: return '/';
  }
}

/**
 * Which groups of screens exist in each state. The root layout mounts a group only while its guard is true, so a screen
 * that must stay on top through a state change (the invitation code, shown right after the space is created, when the
 * state moves from unpaired to waiting) has to be allowed in both states.
 */
export function guards(state: AppState) {
  const signedIn = state !== 'signed_out' && state !== 'loading';
  return {
    auth: state === 'signed_out',
    onboarding: state === 'onboarding',
    restore: state === 'deleting',
    pairing: state === 'unpaired' || state === 'archive',     // from the archive you can start something new
    invite: state === 'unpaired' || state === 'waiting' || state === 'archive',
    space: state === 'waiting' || state === 'paired' || state === 'archive',
    account: signedIn && state !== 'onboarding' && state !== 'deleting',
  };
}
