import type { PushBlock } from '@/lib/push';

export type Permission = 'granted' | 'denied' | 'undetermined';
/** loading: still asking the phone. off: allowed by the phone but switched off in Klin. */
export type PushStatus = { kind: 'loading' } | { kind: 'unavailable'; reason: PushBlock } | { kind: 'undetermined' } | { kind: 'denied' } | { kind: 'off' } | { kind: 'on' };

export function statusFrom(input: { block: PushBlock | null; permission: Permission | null; optedOut: boolean }): PushStatus {
  if (input.block) return { kind: 'unavailable', reason: input.block };
  if (input.permission === null) return { kind: 'loading' };
  if (input.permission === 'denied') return { kind: 'denied' };
  if (input.permission === 'undetermined') return { kind: 'undetermined' };
  return input.optedOut ? { kind: 'off' } : { kind: 'on' };
}

export const UNAVAILABLE_NOTE: Record<PushBlock, string> = {
  expo_go: 'Notifications need Klin itself, not Expo Go. They start working once Klin is installed as its own app.',
  simulator: 'Notifications need a real phone. The simulator cannot receive them.',
  no_project: 'Notifications are not set up for this build yet. They need an Expo project id.',
};

export const STATUS_LINE: Record<'undetermined' | 'denied' | 'off' | 'on', string> = {
  undetermined: 'Off. Klin will ask your phone for permission when you turn this on.',
  denied: 'Notifications for Klin are switched off in your phone’s settings.',
  off: 'Off on this phone.',
  on: 'On for this phone.',
};
