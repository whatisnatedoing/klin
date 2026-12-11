// Calendar reminders, as plain functions with no dependencies, so they run the same in Deno and in the app's test runner.
//
// An event stores local dates and times plus a time zone (see docs/database/schema.md, calendar). A reminder is due at
//   timed event    its start, in the event's zone, minus the chosen number of minutes
//   all-day event  09:00 in the event's zone on the day, minus whole days
// Repeating events are expanded one occurrence at a time. Nothing here reads a clock: `now` is always passed in.

export type ReminderEvent = {
  id: string;
  relationship_id: string;
  author_id: string;
  visibility: 'shared' | 'private';
  title: string;
  all_day: boolean;
  starts_on: string;           // YYYY-MM-DD
  ends_on: string;
  start_time: string | null;   // HH:MM[:SS]
  timezone: string;
  recurrence: 'weekly' | 'monthly' | 'yearly' | null;
  remind_before_minutes: number | null;
  created_at: string;
  updated_at: string;
  recipients: string[];
};

export type Due = { event: ReminderEvent; on: string; startsAt: Date; fireAt: Date; key: string };

/** How long after its moment a reminder may still go out (the schedule might have been down for a few minutes). */
export const GRACE_MINUTES = 120;
/** The latest a reminder can fire before its event: the longest choice, a week, plus a day of slack for zones. */
export const LOOKAHEAD_DAYS = 9;
export const ALL_DAY_HOUR = 9;

// Dates ---------------------------------------------------------------------------------------------------------------------
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const iso = (y: number, m: number, d: number) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
const parts = (s: string): [number, number, number] => [Number(s.slice(0, 4)), Number(s.slice(5, 7)), Number(s.slice(8, 10))];
const utcDay = (s: string) => Date.UTC(...(([y, m, d]) => [y, m - 1, d] as [number, number, number])(parts(s)));
export const addDays = (s: string, n: number): string => new Date(utcDay(s) + n * 86400000).toISOString().slice(0, 10);
const diffDays = (a: string, b: string) => Math.round((utcDay(a) - utcDay(b)) / 86400000);
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The occurrence dates of an event inside [from, to]. A day missing from a month (the 31st, 29 February) falls on the month's last day. */
export function occurrenceDates(e: Pick<ReminderEvent, 'starts_on' | 'recurrence'>, from: string, to: string): string[] {
  if (to < from) return [];
  if (!e.recurrence) return e.starts_on >= from && e.starts_on <= to ? [e.starts_on] : [];
  if (e.starts_on > to) return [];
  const out: string[] = [];
  const [sy, sm, sd] = parts(e.starts_on);
  if (e.recurrence === 'weekly') {
    const k0 = Math.max(0, Math.ceil(diffDays(from, e.starts_on) / 7));
    for (let on = addDays(e.starts_on, k0 * 7); on <= to; on = addDays(on, 7)) out.push(on);
  } else if (e.recurrence === 'monthly') {
    const [fy, fm] = parts(from);
    for (let k = Math.max(0, (fy - sy) * 12 + (fm - sm) - 1); ; k++) {
      const total = sm - 1 + k, y = sy + Math.floor(total / 12), m = (total % 12) + 1;
      const on = iso(y, m, Math.min(sd, daysInMonth(y, m)));
      if (on > to) break;
      if (on >= from && on >= e.starts_on) out.push(on);
    }
  } else {
    const [fy] = parts(from);
    for (let y = Math.max(sy, fy - 1); ; y++) {
      const on = iso(y, sm, Math.min(sd, daysInMonth(y, sm)));
      if (on > to) break;
      if (on >= from && on >= e.starts_on) out.push(on);
    }
  }
  return out;
}

// Zones -----------------------------------------------------------------------------------------------------------------------
const formatters = new Map<string, Intl.DateTimeFormat>();
function offsetMinutes(zone: string, at: number): number {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    formatters.set(zone, f);
  }
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(new Date(at))) if (x.type !== 'literal') p[x.type] = Number(x.value);
  const g = (k: string) => p[k] ?? 0;
  return (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(at / 1000) * 1000) / 60000;
}

/** The instant at which a wall clock (date and time) reads that way in a zone. In the hour a clock change skips, it lands just after. */
export function localToUtc(date: string, time: string, zone: string): Date {
  const [y, mo, d] = parts(date);
  const [h, mi] = [Number(time.slice(0, 2)), Number(time.slice(3, 5))];
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let guess = wall - offsetMinutes(zone, wall) * 60000;
  guess = wall - offsetMinutes(zone, guess) * 60000;
  return new Date(guess);
}

/** The local date in a zone at an instant. */
export function localDate(at: Date, zone: string): string {
  return new Date(at.getTime() + offsetMinutes(zone, at.getTime()) * 60000).toISOString().slice(0, 10);
}

// What is due ---------------------------------------------------------------------------------------------------------------------
export function startOf(e: ReminderEvent, on: string): Date {
  return e.all_day || !e.start_time ? localToUtc(on, '00:00', e.timezone) : localToUtc(on, e.start_time, e.timezone);
}

export function fireAtFor(e: ReminderEvent, on: string): Date | null {
  const m = e.remind_before_minutes;
  if (m == null) return null;
  if (e.all_day || !e.start_time) return localToUtc(addDays(on, -Math.round(m / 1440)), `${pad(ALL_DAY_HOUR)}:00`, e.timezone);
  return new Date(localToUtc(on, e.start_time, e.timezone).getTime() - m * 60000);
}

/**
 * The reminders that should go out now: their moment has passed within the grace period. A reminder whose moment came before
 * the event was made or last changed is skipped, since saying "in an hour" about something that began already would be wrong.
 */
export function dueReminders(events: ReminderEvent[], now: Date, graceMinutes = GRACE_MINUTES): Due[] {
  const from = addDays(now.toISOString().slice(0, 10), -2);
  const to = addDays(now.toISOString().slice(0, 10), LOOKAHEAD_DAYS);
  const out: Due[] = [];
  for (const event of events) {
    if (event.remind_before_minutes == null) continue;
    const changed = Math.max(Date.parse(event.created_at), Date.parse(event.updated_at));
    for (const on of occurrenceDates(event, from, to)) {
      const fireAt = fireAtFor(event, on);
      if (!fireAt) continue;
      const t = fireAt.getTime();
      if (t > now.getTime() || t < now.getTime() - graceMinutes * 60000 || t < changed) continue;
      out.push({ event, on, startsAt: startOf(event, on), fireAt, key: `rem:${event.id}:${on}:${event.remind_before_minutes}` });
    }
  }
  return out;
}

/** Earliest first, so that a long backlog still says the soonest thing first. */
export const byFire = (a: Due, b: Due) => a.fireAt.getTime() - b.fireAt.getTime() || a.key.localeCompare(b.key);

// Words ------------------------------------------------------------------------------------------------------------------------------
const clock = (t: string) => t.slice(0, 5);

/** When, in plain words, relative to the reminder. */
export function whenWords(e: ReminderEvent): string {
  const m = e.remind_before_minutes ?? 0;
  const at = !e.all_day && e.start_time ? ` at ${clock(e.start_time)}` : '';
  if (e.all_day || !e.start_time) return m === 0 ? 'Today' : m === 1440 ? 'Tomorrow' : m === 2880 ? 'In 2 days' : 'In a week';
  if (m === 0) return 'Starting now';
  if (m < 60) return `In ${m} minutes`;
  if (m === 60) return 'In an hour';
  if (m === 120) return 'In 2 hours';
  return (m === 1440 ? 'Tomorrow' : m === 2880 ? 'In 2 days' : 'In a week') + at;
}

/** The notification text. Without preview the title of the event never leaves the database for Apple or Google. */
export function reminderWords(e: ReminderEvent, preview: boolean): { title: string; body: string } {
  return preview
    ? { title: e.title, body: whenWords(e) }
    : { title: 'Coming up', body: 'Something on your calendar is coming up' };
}
