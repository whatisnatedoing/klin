// The anniversary of the day you got together: when it is, how far off, and what to call it. No network, no screens.
import { daysInMonth, diffDays, iso, parts } from '../calendar/schedule';
import { lastAnniversary } from '../recap/state';

export type Anniversary = {
  /** The next anniversary, today included, as YYYY-MM-DD. */
  next: string;
  /** Whole days until it. 0 on the day. */
  inDays: number;
  /** How many years it marks. */
  years: number;
  isToday: boolean;
  /** The most recent one that is today or earlier, once a whole year has passed. */
  latest: string | null;
};

/** The day you got together comes round on the same month and day each year; 29 February is kept on the 28th in years with no 29th. */
export function anniversaryOf(startedOn: string | null | undefined, today: string): Anniversary | null {
  if (!startedOn || startedOn > today) return null;
  const [sy, sm, sd] = parts(startedOn), [ty] = parts(today);
  const on = (y: number) => iso(y, sm, Math.min(sd, daysInMonth(y, sm)));
  // This year's date if it is still to come (or today) and at least a year after the start; otherwise next year's.
  let next = on(ty);
  if (ty === sy || next < today) next = on(ty + 1);
  const years = parts(next)[0] - sy;
  return { next, inDays: diffDays(next, today), years, isToday: next === today, latest: lastAnniversary(startedOn, today) };
}

/** Worth a card on Home: the week before, and the day. */
export const showOnHome = (a: Anniversary | null): a is Anniversary => !!a && a.inDays <= 7;

export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

export const yearsWords = (n: number): string => (n === 1 ? 'One year together' : `${n} years together`);

/** The line for Home and the screen. */
export function anniversaryLine(a: Anniversary): { title: string; body: string } {
  if (a.isToday) return { title: 'Happy anniversary', body: yearsWords(a.years) };
  const when = a.inDays === 1 ? 'tomorrow' : `in ${a.inDays} days`;
  return { title: `Your ${ordinal(a.years)} anniversary is ${when}`, body: 'Open it to see the memories you made on this day.' };
}

/** How far round the year you are: days since the same date a year before the next anniversary (or since you started), and days in that stretch. Full on the day itself. */
export function yearProgress(startedOn: string, today: string): { done: number; total: number } | null {
  const a = anniversaryOf(startedOn, today);
  if (!a) return null;
  const [ny, nm, nd] = parts(a.next);
  const prev = iso(ny - 1, nm, Math.min(nd, daysInMonth(ny - 1, nm)));
  const from = prev < startedOn ? startedOn : prev;
  const total = diffDays(a.next, from);
  return total > 0 ? { done: Math.min(total, Math.max(0, diffDays(today, from))), total } : null;
}
