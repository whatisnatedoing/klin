// Recaps: which stretch of days to look back over, and how to say what was in it. No network, no screens.
import { addDays, addMonths, daysInMonth, iso, parts } from '../calendar/schedule';

export type Period = 'this_month' | 'last_month' | 'past_year' | 'our_year';
export type Recap = {
  memories: number; photos: number; videos: number; hearted: number; bucket_done: number; places_visited: number;
  shared_events: number; milestones: number; messages: number; days_talked: number; top_memory_id: string | null; top_memory_title: string | null;
};
export type Span = { from: string; to: string; label: string };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const short = (v: string) => { const [y, m, d] = parts(v); return `${d} ${MONTHS[m - 1]!.slice(0, 3)} ${y}`; };

/** The most recent anniversary on or before `today`, but only once a whole year has passed since you began. */
export function lastAnniversary(startedOn: string | null | undefined, today: string): string | null {
  if (!startedOn) return null;
  const [sy, sm, sd] = parts(startedOn), [ty, tm, td] = parts(today);
  const on = (y: number) => iso(y, sm, Math.min(sd, daysInMonth(y, sm)));
  let y = ty;
  if (on(y) > iso(ty, tm, td)) y -= 1;
  return y > sy ? on(y) : null;
}

/** The days a period covers, both ends included. Null when it does not apply yet (no anniversary has passed). */
export function spanOf(period: Period, today: string, startedOn?: string | null): Span | null {
  const [y, m] = parts(today);
  if (period === 'this_month') return { from: iso(y, m, 1), to: today, label: `${MONTHS[m - 1]} ${y}` };
  if (period === 'last_month') { const [ly, lm] = addMonths(y, m, -1); return { from: iso(ly, lm, 1), to: iso(ly, lm, daysInMonth(ly, lm)), label: `${MONTHS[lm - 1]} ${ly}` }; }
  if (period === 'past_year') { const from = addDays(today, -364); return { from, to: today, label: `${short(from)} to ${short(today)}` }; }
  const a = lastAnniversary(startedOn, today);
  if (!a) return null;
  const [ay, am, ad] = parts(a);
  const from = iso(ay - 1, am, Math.min(ad, daysInMonth(ay - 1, am)));
  const to = addDays(a, -1);
  return { from, to, label: `${short(from)} to ${short(to)}` };
}

export function periods(today: string, startedOn?: string | null): { value: Period; label: string }[] {
  const out: { value: Period; label: string }[] = [{ value: 'this_month', label: 'This month' }, { value: 'last_month', label: 'Last month' }, { value: 'past_year', label: 'Past year' }];
  if (spanOf('our_year', today, startedOn)) out.push({ value: 'our_year', label: 'Our year' });
  return out;
}

const word = (n: number, one: string, many: string) => (n === 1 ? one : many);

export type Line = { key: string; n: number; text: string };
/** Only what happened. A stretch with no bucket list items does not say "0 things off your bucket list". */
export function lines(r: Recap): Line[] {
  const all: Line[] = [
    { key: 'memories', n: r.memories, text: word(r.memories, 'memory kept', 'memories kept') },
    { key: 'photos', n: r.photos, text: word(r.photos, 'photo', 'photos') },
    { key: 'videos', n: r.videos, text: word(r.videos, 'video', 'videos') },
    { key: 'bucket', n: r.bucket_done, text: r.bucket_done === 1 ? 'thing ticked off your bucket list' : 'things ticked off your bucket list' },
    { key: 'places', n: r.places_visited, text: word(r.places_visited, 'place you went', 'places you went') },
    { key: 'events', n: r.shared_events, text: word(r.shared_events, 'plan you shared', 'plans you shared') },
    { key: 'milestones', n: r.milestones, text: word(r.milestones, 'milestone', 'milestones') },
    { key: 'messages', n: r.messages, text: `${word(r.messages, 'message', 'messages')} across ${r.days_talked} ${word(r.days_talked, 'day', 'days')}` },
  ];
  return all.filter((l) => l.n > 0);
}

export const isQuiet = (r: Recap): boolean => lines(r).length === 0;
