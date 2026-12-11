// Pure rules for the calendar, so each has a test. Dates are YYYY-MM-DD strings and times HH:MM (or HH:MM:SS), always as
// the couple thinks of them. Nothing here uses the phone's time zone, so a birthday never slips a day.
import type { CalendarEventRow, EventKind, EventRepeat, RsvpStatus } from '@klin/types';
import { EVENT_MAX_SPAN_DAYS, EVENT_NOTES_MAX, EVENT_PLACE_MAX, EVENT_TITLE_MAX } from '@klin/types';

// Dates ---------------------------------------------------------------------------------------------------------------
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export const iso = (y: number, m: number, d: number) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
export const parts = (v: string): [number, number, number] => v.slice(0, 10).split('-').map(Number) as [number, number, number];
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const utc = (v: string) => { const [y, m, d] = parts(v); return Date.UTC(y, m - 1, d); };
export const addDays = (v: string, n: number) => { const t = new Date(utc(v) + n * 86_400_000); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
export const diffDays = (a: string, b: string) => Math.round((utc(a) - utc(b)) / 86_400_000);
/** 0 for Monday through 6 for Sunday: weeks start on Monday. */
export const weekday = (v: string) => (new Date(utc(v)).getUTCDay() + 6) % 7;
/** Today as the phone's own calendar says it. This is the one place a device clock is used. */
export const todayIso = (now: Date = new Date()) => iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
export const nowTime = (now: Date = new Date()) => `${pad(now.getHours())}:${pad(now.getMinutes())}`;
export const addMonths = (y: number, m: number, n: number): [number, number] => { const t = y * 12 + (m - 1) + n; return [Math.floor(t / 12), (t % 12) + 1]; };

/** A real calendar date from three typed numbers, past or future, or null. 31 February is not a date. */
export function toDate(day: string, month: string, year: string): string | null {
  if (![day, month, year].every((v) => /^\d{1,4}$/.test(v))) return null;
  const [d, m, y] = [Number(day), Number(month), Number(year)];
  if (y < 1900 || y > 2199 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return iso(y, m, d);
}
/** The phone's own time zone name, which is what a new event is set in. */
export function deviceZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}

// Repeats -------------------------------------------------------------------------------------------------------------
export type Occurrence = { event: CalendarEventRow; on: string; endsOn: string };

/** The occurrences of one event that touch [from, to]. A day that does not exist in a month (the 31st, 29 February) falls on the month's last day. */
export function occurrencesIn(event: CalendarEventRow, from: string, to: string): Occurrence[] {
  const span = diffDays(event.ends_on, event.starts_on);
  const make = (on: string): Occurrence => ({ event, on, endsOn: addDays(on, span) });
  if (to < from) return [];
  if (!event.recurrence) return event.starts_on <= to && event.ends_on >= from ? [make(event.starts_on)] : [];
  if (event.starts_on > to) return [];

  const out: Occurrence[] = [];
  const [sy, sm, sd] = parts(event.starts_on);
  if (event.recurrence === 'weekly') {
    const k0 = Math.max(0, Math.ceil(diffDays(from, event.starts_on) / 7));
    for (let on = addDays(event.starts_on, k0 * 7); on <= to; on = addDays(on, 7)) out.push(make(on));
  } else if (event.recurrence === 'monthly') {
    const [fy, fm] = parts(from);
    for (let k = Math.max(0, (fy - sy) * 12 + (fm - sm) - 1); ; k++) {
      const [y, m] = addMonths(sy, sm, k);
      const on = iso(y, m, Math.min(sd, daysInMonth(y, m)));
      if (on > to) break;
      if (on >= from && on >= event.starts_on) out.push(make(on));
    }
  } else {
    const [fy] = parts(from);
    for (let y = Math.max(sy, fy - 1); ; y++) {
      const on = iso(y, sm, Math.min(sd, daysInMonth(y, sm)));
      if (on > to) break;
      if (on >= from && on >= event.starts_on) out.push(make(on));
    }
  }
  return out;
}

const timeKey = (o: Occurrence) => (o.event.all_day ? '' : (o.event.start_time ?? ''));
/** Earliest first; on the same day, all-day events before timed ones, then by time, then by title. */
export const byWhen = (a: Occurrence, b: Occurrence) => a.on.localeCompare(b.on) || timeKey(a).localeCompare(timeKey(b)) || a.event.title.localeCompare(b.event.title);

export function agenda(events: CalendarEventRow[], from: string, to: string): Occurrence[] {
  return events.flatMap((e) => occurrencesIn(e, from, to)).sort(byWhen);
}

/** Occurrences that cover a given day, including the middle days of a trip. */
export const onDay = (occs: Occurrence[], day: string) => occs.filter((o) => o.on <= day && o.endsOn >= day);

/** Every day in [from, to] that has at least one event, for the dots in the month view. */
export function busyDays(occs: Occurrence[], from: string, to: string): Set<string> {
  const days = new Set<string>();
  for (const o of occs) for (let d = o.on < from ? from : o.on; d <= o.endsOn && d <= to; d = addDays(d, 1)) days.add(d);
  return days;
}

/** Days that belong to a trip or other multi-day event, for the soft rose band in the month view. */
export function tripDays(occs: Occurrence[], from: string, to: string): Set<string> {
  const days = new Set<string>();
  for (const o of occs) {
    if (o.endsOn === o.on) continue;
    for (let d = o.on < from ? from : o.on; d <= o.endsOn && d <= to; d = addDays(d, 1)) days.add(d);
  }
  return days;
}

/** The two-line time block at the start of a list row: "7:30" over "pm", "All" over "day", "8" over "days". */
export function timeBlock(o: Occurrence): { big: string; small: string } {
  const e = o.event;
  if (!e.all_day) {
    const t = timeLabel(e.start_time!);
    return { big: t.slice(0, -2), small: t.slice(-2) };
  }
  const n = diffDays(o.endsOn, o.on) + 1;
  return n === 1 ? { big: 'All', small: 'day' } : { big: String(n), small: 'days' };
}

export type DayGroup = { day: string; items: Occurrence[] };
/** Groups by the day each occurrence starts. With `from`, one that began earlier (a trip under way) is listed under `from`. */
export function groupByDay(occs: Occurrence[], from?: string): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const o of occs) {
    const day = from && o.on < from ? from : o.on;
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(o); else groups.push({ day, items: [o] });
  }
  return groups;
}

/** What is coming next: the first occurrence that has not finished yet, looking a little over a year ahead. */
export function nextUp(events: CalendarEventRow[], today: string, now: string): Occurrence | null {
  const finished = (o: Occurrence) => o.endsOn < today || (o.endsOn === today && !o.event.all_day && (o.event.end_time ?? o.event.start_time ?? '00:00').slice(0, 5) < now);
  return agenda(events, today, addDays(today, 400)).find((o) => !finished(o)) ?? null;
}

// Month grid ----------------------------------------------------------------------------------------------------------
export type Cell = { day: string; inMonth: boolean };
/** The weeks to draw for a month, Monday first, padded with the days either side. Five or six rows. */
export function monthGrid(year: number, month: number): Cell[][] {
  const first = iso(year, month, 1);
  let day = addDays(first, -weekday(first));
  const rows: Cell[][] = [];
  const last = iso(year, month, daysInMonth(year, month));
  while (day <= last) {
    const row: Cell[] = [];
    for (let i = 0; i < 7; i++, day = addDays(day, 1)) row.push({ day, inMonth: parts(day)[1] === month });
    rows.push(row);
  }
  return rows;
}
/** The first and last day shown by a month grid, which is what to fetch. */
export function gridRange(year: number, month: number): { from: string; to: string } {
  const g = monthGrid(year, month);
  return { from: g[0]![0]!.day, to: g[g.length - 1]![6]!.day };
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];   // written out, so every phone prints the same words
export const monthTitle = (year: number, month: number) => `${MONTHS[month - 1]} ${year}`;

// Words ---------------------------------------------------------------------------------------------------------------
export const KIND_LABEL: Record<EventKind, string> = { date_night: 'Date night', travel: 'Travel', birthday: 'Birthday', anniversary: 'Anniversary', personal: 'Personal', other: 'Other' };
export const KINDS = Object.keys(KIND_LABEL) as EventKind[];
export const REPEAT_LABEL: Record<EventRepeat | 'none', string> = { none: 'Does not repeat', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };
export const ANSWER_LABEL: Record<RsvpStatus, string> = { going: 'Going', maybe: 'Maybe', declined: 'Can’t go' };

/** 19:30 becomes 7:30pm and 09:00 becomes 9am. */
export function timeLabel(t: string): string {
  const [h, m] = t.split(':').map(Number) as [number, number];
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}${m ? `:${pad(m)}` : ''}${h < 12 ? 'am' : 'pm'}`;
}

const dayMonth = (v: string) => { const [, m, d] = parts(v); return `${d} ${MONTHS[m - 1]!.slice(0, 3)}`; };
/** When, in a few words: "All day", "20 Dec to 27 Dec", "7:30pm", "7:30pm to 9pm". */
export function whenLabel(o: Occurrence): string {
  const e = o.event;
  if (e.all_day) return o.endsOn === o.on ? 'All day' : `${dayMonth(o.on)} to ${dayMonth(o.endsOn)}`;
  return e.end_time && e.end_time !== e.start_time ? `${timeLabel(e.start_time!)} to ${timeLabel(e.end_time)}` : timeLabel(e.start_time!);
}

// Reminders ------------------------------------------------------------------------------------------------------------
/** How long before an event it can remind you. All-day events remind at 09:00 local time, so only whole days make sense for them. */
const TIMED_REMINDERS = [0, 15, 60, 1440, 10080] as const;
const ALL_DAY_REMINDERS = [0, 1440, 2880, 10080] as const;
export const remindAllowed = (minutes: number | null, allDay: boolean): minutes is number => minutes !== null && (allDay ? (ALL_DAY_REMINDERS as readonly number[]) : [0, 15, 30, 60, 120, 1440, 2880, 10080]).includes(minutes);
/** What to save: the choice if it still makes sense for this kind of event, otherwise no reminder. */
export const remindValue = (minutes: number | null, allDay: boolean): number | null => (remindAllowed(minutes, allDay) ? minutes : null);

export function remindLabel(minutes: number | null, allDay: boolean): string {
  if (minutes === null) return 'No reminder';
  if (allDay) return minutes === 0 ? 'On the day, at 9:00' : minutes === 1440 ? 'The day before, at 9:00' : minutes === 2880 ? '2 days before, at 9:00' : '1 week before, at 9:00';
  if (minutes === 0) return 'At the time';
  if (minutes < 60) return `${minutes} minutes before`;
  if (minutes === 60) return '1 hour before';
  if (minutes < 1440) return `${minutes / 60} hours before`;
  return minutes === 1440 ? '1 day before' : minutes === 2880 ? '2 days before' : '1 week before';
}

/** The pills to offer, with the event's current choice kept in if it is an older one that is not usually offered. */
export function remindChoices(allDay: boolean, current: number | null): { value: string; label: string }[] {
  const base: number[] = [...(allDay ? ALL_DAY_REMINDERS : TIMED_REMINDERS)];
  if (remindAllowed(current, allDay) && !base.includes(current)) base.push(current);
  base.sort((a, b) => a - b);
  return [{ value: 'none', label: remindLabel(null, allDay) }, ...base.map((m) => ({ value: String(m), label: remindLabel(m, allDay) }))];
}

/** "Today", "Tomorrow", or "Saturday 5 December" (with the year when it is not this year). */
export function dayHeading(day: string, today: string): string {
  if (day === today) return 'Today';
  if (day === addDays(today, 1)) return 'Tomorrow';
  const [y, m, d] = parts(day);
  return `${WEEKDAYS[weekday(day)]} ${d} ${MONTHS[m - 1]}${y === parts(today)[0] ? '' : ` ${y}`}`;
}

/** "Thursday 26 November": the weekday and date, never "Today", for headers. */
export function fullDay(day: string): string {
  const [, m, d] = parts(day);
  return `${WEEKDAYS[weekday(day)]} ${d} ${MONTHS[m - 1]}`;
}

/** "In 3 days", "Tomorrow", "Today", for the Home card. */
export function countdown(day: string, today: string): string {
  const n = diffDays(day, today);
  return n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 14 ? `In ${n} days` : n < 60 ? `In ${Math.round(n / 7)} weeks` : `In ${Math.round(n / 30.4)} months`;
}

/** Set when the event was made in another time zone than the one you are in now, so "7:30pm" is not misread. */
export function zoneNote(e: CalendarEventRow, deviceZone: string): string | null {
  if (e.all_day || e.timezone === deviceZone) return null;
  return `${e.timezone.split('/').pop()!.replace(/_/g, ' ')} time`;
}

// Who may do what ------------------------------------------------------------------------------------------------------
export const canEditEvent = (e: CalendarEventRow, me: string) => e.visibility === 'shared' || e.author_id === me;
export const canDeleteEvent = (e: CalendarEventRow, me: string) => e.author_id === me || (e.author_id === null && e.visibility === 'shared');
export const canChangeVisibility = (e: CalendarEventRow, me: string) => e.author_id === me;
/** Only shared events can be answered, and not by the person who made them. */
export const canAnswer = (e: CalendarEventRow, me: string) => e.visibility === 'shared' && e.author_id !== me;
export const answerOf = (e: CalendarEventRow, userId: string | null): RsvpStatus | null => (userId ? e.event_responses.find((r) => r.user_id === userId)?.status ?? null : null);

// Forms ---------------------------------------------------------------------------------------------------------------
/** "19" and "5" become "19:05"; anything that is not a real time becomes null. */
export function toTime(hours: string, minutes: string): string | null {
  if (!/^\d{1,2}$/.test(hours) || !/^\d{1,2}$/.test(minutes)) return null;
  const h = Number(hours), m = Number(minutes);
  return h > 23 || m > 59 ? null : `${pad(h)}:${pad(m)}`;
}

export type EventInput = {
  title: string; description: string; location: string; allDay: boolean; startsOn: string; endsOn: string;
  startTime: string | null; endTime: string | null; repeat: EventRepeat | null;
};
/** What stops an event being saved, in words, or null. The database enforces the same rules. */
export function eventProblem(i: EventInput): string | null {
  const len = (s: string) => Array.from(s.trim()).length;
  if (len(i.title) === 0) return 'Give the event a title.';
  if (len(i.title) > EVENT_TITLE_MAX) return `Keep the title to ${EVENT_TITLE_MAX} characters.`;
  if (len(i.location) > EVENT_PLACE_MAX) return `Keep the place to ${EVENT_PLACE_MAX} characters.`;
  if (i.description.length > EVENT_NOTES_MAX) return `Keep the notes to ${EVENT_NOTES_MAX} characters.`;
  if (i.endsOn < i.startsOn) return 'An event cannot end before it starts.';
  if (diffDays(i.endsOn, i.startsOn) > EVENT_MAX_SPAN_DAYS) return `An event can run for up to ${EVENT_MAX_SPAN_DAYS} days.`;
  if (!i.allDay) {
    if (!i.startTime) return 'Enter the time it starts, like 19 : 30.';
    if (i.endsOn !== i.startsOn) return 'A timed event happens on one day. Turn on All day for a trip.';
    if (i.endTime && i.endTime < i.startTime) return 'It cannot end before it starts. Leave the end time blank if you are not sure.';
  }
  if (i.repeat && i.endsOn !== i.startsOn) return 'Only one-day events can repeat.';
  return null;
}
