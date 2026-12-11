// Mood check-in: the feelings on offer, what sharing means, and how a few weeks of check-ins are described in plain words.
// No network and no screens, so all of it is testable. Nothing here scores a person or names a condition.

export const MOOD_KEYS = ['joyful', 'loved', 'calm', 'okay', 'tired', 'stressed', 'low', 'overwhelmed'] as const;
export type MoodKey = (typeof MOOD_KEYS)[number];

/** `weight` is only used to say "a heavy week". It is never shown as a number and never added up into a score. */
export const MOODS: { key: MoodKey; label: string; line: string; heavy: boolean }[] = [
  { key: 'joyful', label: 'Joyful', line: 'Light, happy, hard to hide.', heavy: false },
  { key: 'loved', label: 'Loved', line: 'Held, seen, looked after.', heavy: false },
  { key: 'calm', label: 'Calm', line: 'Settled. Nothing is pulling at you.', heavy: false },
  { key: 'okay', label: 'Okay', line: 'An ordinary kind of day.', heavy: false },
  { key: 'tired', label: 'Tired', line: 'Running on a little less than usual.', heavy: false },
  { key: 'stressed', label: 'Stressed', line: 'A lot on, and it shows.', heavy: true },
  { key: 'low', label: 'Low', line: 'Flat or sad, with or without a reason.', heavy: true },
  { key: 'overwhelmed', label: 'Overwhelmed', line: 'More than you can carry today.', heavy: true },
];
const BY_KEY = new Map(MOODS.map((m) => [m.key, m]));
export const isMood = (v: unknown): v is MoodKey => typeof v === 'string' && BY_KEY.has(v as MoodKey);
export const moodLabel = (k: string): string => BY_KEY.get(k as MoodKey)?.label ?? 'Something else';
export const moodLine = (k: string): string => BY_KEY.get(k as MoodKey)?.line ?? '';

export const NOTE_MAX = 500;
export function noteProblem(text: string): string | null {
  const t = text.trim();
  if (t.length > NOTE_MAX) return `That is ${t.length - NOTE_MAX} characters too long. The limit is ${NOTE_MAX}.`;
  return null;
}

// Sharing -----------------------------------------------------------------------------------------------------------------
/** private: only you. mood: your partner sees the feeling. mood_and_note: they see what you wrote too. */
export type Share = 'private' | 'mood' | 'mood_and_note';
export const SHARE_VALUES: Share[] = ['private', 'mood', 'mood_and_note'];
export const isShare = (v: unknown): v is Share => v === 'private' || v === 'mood' || v === 'mood_and_note';

/** The two switches the database stores. A note can only be shared if there is one, so with no note "mood and note" is just "mood". */
export function flagsFor(share: Share, note: string): { share_mood: boolean; share_note: boolean } {
  const hasNote = note.trim().length > 0;
  return { share_mood: share !== 'private', share_note: share === 'mood_and_note' && hasNote };
}
export const shareOf = (e: { share_mood: boolean; share_note: boolean }): Share => (e.share_note ? 'mood_and_note' : e.share_mood ? 'mood' : 'private');

export function shareChoices(partner: string): { value: Share; label: string; hint: string }[] {
  return [
    { value: 'private', label: 'Only me', hint: 'Just for you. Nobody else can see it.' },
    { value: 'mood', label: 'The feeling', hint: `${partner} sees how you feel, not what you wrote.` },
    { value: 'mood_and_note', label: 'Both', hint: `${partner} sees the feeling and your note.` },
  ];
}
export function shareSummary(share: Share, partner: string): string {
  return share === 'private' ? 'Only you can see this.' : share === 'mood' ? `${partner} can see the feeling, not your note.` : `${partner} can see the feeling and your note.`;
}

// Days ---------------------------------------------------------------------------------------------------------------------
export type Entry = { entry_on: string; mood_key: MoodKey; note: string | null; share_mood: boolean; share_note: boolean };
export type Shared = { entry_on: string; mood_key: MoodKey; note: string | null };

const parts = (day: string): [number, number, number] => { const [y, m, d] = day.split('-').map(Number); return [y ?? 1970, m ?? 1, d ?? 1]; };
const fmt = (t: Date) => `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
export function addDays(day: string, n: number): string { const [y, m, d] = parts(day); return fmt(new Date(Date.UTC(y, m - 1, d + n))); }

/** The last `n` days ending on `today`, oldest first. */
export const lastDays = (today: string, n: number): string[] => Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));

/** The check-in for each of those days, or null where there was none. */
export function byDay<T extends { entry_on: string }>(rows: T[], days: string[]): (T | null)[] {
  const m = new Map(rows.map((r) => [r.entry_on, r]));
  return days.map((d) => m.get(d) ?? null);
}

/** A check-in can still be changed on the day itself and the day after, the same window the database allows. */
export const editable = (entryOn: string, today: string): boolean => entryOn === today || entryOn === addDays(today, -1);

// Summary ---------------------------------------------------------------------------------------------------------------------
export type Summary = { lines: string[]; days: number; top: MoodKey | null; heavyWeek: boolean };

const joinWords = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * A few plain sentences about the last 30 days. It counts days and names the feeling that came up most. It does not rate, rank,
 * or total anything, and it never talks about streaks: a missed day is just a day nobody wrote down.
 */
export function summarise(rows: { entry_on: string; mood_key: MoodKey }[], today: string, whose: string): Summary {
  const from = addDays(today, -29);
  const inRange = rows.filter((r) => r.entry_on >= from && r.entry_on <= today);
  const days = new Set(inRange.map((r) => r.entry_on)).size;
  if (days === 0) return { lines: [], days: 0, top: null, heavyWeek: false };
  const counts = new Map<MoodKey, number>();
  for (const r of inRange) counts.set(r.mood_key, (counts.get(r.mood_key) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || MOOD_KEYS.indexOf(a[0]) - MOOD_KEYS.indexOf(b[0]));
  const [topKey, topCount] = ranked[0]!;
  const tied = ranked.filter(([, n]) => n === topCount).map(([k]) => moodLabel(k).toLowerCase());
  const subject = whose === 'You' ? 'You' : whose;
  const lines = [`${subject} ${whose === 'You' ? 'checked' : 'shared'} in on ${days} of the last 30 days.`];
  lines.push(tied.length === 1 ? `${moodLabel(topKey)} came up most, ${topCount} ${topCount === 1 ? 'day' : 'days'}.` : `${joinWords(tied.map((t) => t[0]!.toUpperCase() + t.slice(1)))} came up most, ${topCount} ${topCount === 1 ? 'day' : 'days'} each.`);
  const week = new Set(lastDays(today, 7));
  const heavy = inRange.filter((r) => week.has(r.entry_on) && BY_KEY.get(r.mood_key)?.heavy);
  const heavyWeek = new Set(heavy.map((r) => r.entry_on)).size >= 4;
  return { lines, days, top: topKey, heavyWeek };
}
