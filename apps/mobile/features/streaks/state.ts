import { addDays } from '../calendar/schedule';

// Streaks are optional, gentle and shared. Nothing here nags: a quiet spell pauses the run, it never takes the best away.
export type Activity = 'question' | 'mood' | 'memory' | 'message' | 'snap';
export const ACTIVITIES: { value: Activity; label: string; hint: string }[] = [
  { value: 'question', label: 'Answering the daily question', hint: 'A day counts when an answer is in.' },
  { value: 'mood', label: 'Checking in on your mood', hint: 'Private check-ins count too. Nobody can tell whose it was, or what it said.' },
  { value: 'memory', label: 'Saving a memory', hint: 'The day it was saved.' },
  { value: 'message', label: 'Sending a message', hint: 'Any message in your chat, a photo or video included.' },
  { value: 'snap', label: 'Sending a photo or video', hint: 'A photo or video in your chat. It stays there.' },
];
export const isActivity = (v: unknown): v is Activity => v === 'question' || v === 'mood' || v === 'memory' || v === 'message' || v === 'snap';

export const GRACE_OPTIONS = [
  { value: '0', label: 'None' }, { value: '1', label: '1 day' }, { value: '2', label: '2 days' }, { value: '3', label: '3 days' },
];
export const graceLine = (g: number) =>
  g === 0 ? 'Every day has to count, or the run starts again.' : `${g === 1 ? 'One quiet day' : `${g} quiet days`} in a row will not end the run.`;

export type StreakStatus = {
  mine: boolean; partner: boolean; counts: Activity[]; grace_days: number; paused_from: string | null; paused_until: string | null;
  current_run: number; best_run: number; counted_today: boolean; recent: string[];
  /** Whether a day counts only when each of you did something. When it does, the two flags below say who has today; otherwise they are null. */
  needs_both: boolean; mine_today: boolean | null; partner_today: boolean | null;
};
export type Phase = 'off' | 'waiting' | 'running';
export const phaseOf = (s: Pick<StreakStatus, 'mine' | 'partner'>): Phase => (!s.mine ? 'off' : s.partner ? 'running' : 'waiting');

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
export const isPaused = (s: Pick<StreakStatus, 'paused_from' | 'paused_until'>, today: string) =>
  !!s.paused_from && !!s.paused_until && today >= s.paused_from && today <= s.paused_until;

/** The line under the big number. */
export function runLine(s: Pick<StreakStatus, 'current_run' | 'best_run' | 'paused_from' | 'paused_until'>, today: string): string {
  if (isPaused(s, today)) return s.best_run > 0 ? `On pause. Your best is ${days(s.best_run)}.` : 'On pause.';
  if (s.current_run > 0) return s.current_run >= s.best_run ? 'Your best so far.' : `Your best is ${days(s.best_run)}.`;
  return s.best_run > 0 ? `Paused for now. Your best is ${days(s.best_run)}, and it stays.` : 'It starts with the first thing that counts.';
}
export const bigNumber = (s: Pick<StreakStatus, 'current_run'>) => String(s.current_run);
export const bigUnit = (s: Pick<StreakStatus, 'current_run'>) => (s.current_run === 1 ? 'day counted' : 'days counted');
export const todayLine = (s: Pick<StreakStatus, 'counted_today'>) => (s.counted_today ? 'Today counts.' : 'Today is still open.');

/** The last 21 days, oldest first, true where something counted. */
export function cells(recent: string[], today: string, n = 21): { day: string; on: boolean }[] {
  const set = new Set(recent);
  return Array.from({ length: n }, (_, i) => { const day = addDays(today, i - (n - 1)); return { day, on: set.has(day) }; });
}

/** Switching an activity on or off. At least one has to stay on; asking to remove the last one changes nothing. */
export function toggled(list: Activity[], a: Activity): Activity[] {
  if (list.includes(a)) return list.length === 1 ? list : list.filter((x) => x !== a);
  return ACTIVITIES.map((x) => x.value).filter((v) => v === a || list.includes(v));
}

/** A pause that starts today and lasts the given number of days, today included. */
export const pauseFor = (today: string, n: number) => ({ paused_from: today, paused_until: addDays(today, n - 1) });

// Both of us -----------------------------------------------------------------------------------------------------------------------------------
/** Mood is private, so it cannot be counted while both of you have to show up: you could tell from it whether your partner had checked in. */
export const bothAllows = (a: Activity) => a !== 'mood';

/** Turning "both of us" on drops mood from what counts (leaving a photo or video if nothing else was chosen). Turning it off changes nothing. */
export function withBoth(counts: Activity[], on: boolean): Activity[] {
  if (!on) return counts;
  const kept = counts.filter(bothAllows);
  return kept.length > 0 ? kept : ['snap'];
}

/** Every day you both send a photo or a video, and no quiet days to spare. */
export const SNAP_STYLE = { counts: ['snap'] as Activity[], needs_both: true, grace_days: 0 };
export const isSnapStyle = (s: Pick<StreakStatus, 'counts' | 'needs_both' | 'grace_days'>) =>
  s.needs_both && s.grace_days === 0 && s.counts.length === 1 && s.counts[0] === 'snap';

/** Who still has to show up today, in a few words. Null when streaks only need either of you. */
export function turnLine(s: Pick<StreakStatus, 'needs_both' | 'mine_today' | 'partner_today'>, partner: string): string | null {
  if (!s.needs_both || s.mine_today === null || s.partner_today === null) return null;
  if (s.mine_today && s.partner_today) return 'You have both sent today.';
  if (s.mine_today) return `Waiting for ${partner}.`;
  if (s.partner_today) return `${partner} has sent theirs. Your turn.`;
  return 'Neither of you has today yet.';
}

/** The small line in the chat header: the run, and where today stands. Null when the streak is not running or does not involve the chat. */
export function chatChip(s: StreakStatus | null | undefined, partner: string): { run: string; note: string } | null {
  if (!s || !s.mine || !s.partner) return null;
  if (!s.counts.includes('snap') && !s.counts.includes('message')) return null;
  const run = `${s.current_run} ${s.current_run === 1 ? 'day' : 'days'}`;
  return { run, note: turnLine(s, partner) ?? (s.counted_today ? 'Today counts.' : 'Today is open.') };
}
