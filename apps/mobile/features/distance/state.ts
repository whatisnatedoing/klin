// Long distance: the other person's local time, and the next time you will be in the same place. Pure, so every rule has a test.
import { arrange, countdown, type Milestone } from '../milestones/state';

/** A time zone name the phone understands, or null. A name from the network is checked rather than trusted. */
export function validZone(zone: string | null | undefined): string | null {
  if (!zone) return null;
  try { new Intl.DateTimeFormat('en-GB', { timeZone: zone }); return zone; } catch { return null; }
}

type Parts = { year: number; month: number; day: number; hour: number; minute: number };
function partsIn(now: Date, zone: string): Parts {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const get = (t: string) => Number(f.formatToParts(now).find((p) => p.type === t)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}
const pad = (n: number) => String(n).padStart(2, '0');

/** "22:14", in that zone. */
export function clockIn(now: Date, zone: string): string {
  const p = partsIn(now, zone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Whole days between two calendar dates, ignoring the time of day. */
const dayNumber = (p: Parts) => Math.floor(Date.UTC(p.year, p.month - 1, p.day) / 86_400_000);

/** Where their day stands against yours: "Today", "Tomorrow" or "Yesterday" there. */
export function theirDay(now: Date, mine: string, theirs: string): 'Today' | 'Tomorrow' | 'Yesterday' {
  const diff = dayNumber(partsIn(now, theirs)) - dayNumber(partsIn(now, mine));
  return diff > 0 ? 'Tomorrow' : diff < 0 ? 'Yesterday' : 'Today';
}

/** Minutes their clock is ahead of yours (negative when behind). */
export function offsetMinutes(now: Date, mine: string, theirs: string): number {
  const a = partsIn(now, mine), b = partsIn(now, theirs);
  return (dayNumber(b) - dayNumber(a)) * 1440 + (b.hour * 60 + b.minute) - (a.hour * 60 + a.minute);
}

/** "3 hours ahead of you", "5 and a half hours behind you", "the same time as you". */
export function offsetLine(minutes: number): string {
  if (minutes === 0) return 'The same time as you';
  const m = Math.abs(minutes);
  const h = Math.floor(m / 60), rest = m % 60;
  const hours = rest === 0 ? `${h} ${h === 1 ? 'hour' : 'hours'}` : rest === 30 ? (h === 0 ? 'a half hour' : `${h} and a half hours`) : `${h}h ${rest}m`;
  return `${hours} ${minutes > 0 ? 'ahead of' : 'behind'} you`;
}

/** Morning, afternoon, evening or night, by the hour on their clock. */
export function dayPart(hour: number): 'Morning' | 'Afternoon' | 'Evening' | 'Night' {
  return hour >= 5 && hour < 12 ? 'Morning' : hour >= 12 && hour < 17 ? 'Afternoon' : hour >= 17 && hour < 22 ? 'Evening' : 'Night';
}
export const hourIn = (now: Date, zone: string) => partsIn(now, zone).hour;

/** "Lagos", from "Africa/Lagos". */
export const placeOf = (zone: string) => zone.split('/').pop()!.replace(/_/g, ' ');

/** The next visit: the first upcoming milestone of that kind, with the days to go. Null when none is planned. */
export function nextVisit(list: Milestone[], today: string): { m: Milestone; days: number; falls: string; big: string; small: string } | null {
  const first = arrange(list.filter((m) => m.kind === 'visit'), today).upcoming[0];
  return first ? { m: first.m, days: first.days, falls: first.falls, ...countdown(first.days) } : null;
}
