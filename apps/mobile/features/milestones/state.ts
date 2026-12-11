import { dayHeading, toDate } from '../calendar/schedule';

// Dates that matter to the two of you. The countdown is worked out here from the date, never stored.
export type MilestoneKind = 'anniversary' | 'first_date' | 'first_trip' | 'visit' | 'birthday' | 'engagement' | 'wedding' | 'achievement' | 'custom';
export const MILESTONE_KINDS: { value: MilestoneKind; label: string }[] = [
  { value: 'anniversary', label: 'Anniversary' }, { value: 'first_date', label: 'First date' }, { value: 'first_trip', label: 'First trip' }, { value: 'visit', label: 'A visit' },
  { value: 'birthday', label: 'Birthday' }, { value: 'engagement', label: 'Engagement' }, { value: 'wedding', label: 'Wedding' },
  { value: 'achievement', label: 'Something we achieved' }, { value: 'custom', label: 'Something else' },
];
const LABEL = new Map<string, string>(MILESTONE_KINDS.map((k) => [k.value, k.label]));
export const isMilestoneKind = (v: unknown): v is MilestoneKind => typeof v === 'string' && LABEL.has(v);
export const kindLabel = (k: string) => LABEL.get(k) ?? 'Something else';
/** Anniversaries, birthdays and weddings come round every year; the rest happen once. The person can change it either way. */
export const repeatsByDefault = (k: MilestoneKind) => k === 'anniversary' || k === 'birthday' || k === 'wedding';

export type Milestone = { id: string; author_id: string | null; kind: MilestoneKind; title: string; note: string | null; on_date: string; repeats_yearly: boolean; created_at: string };
/** The day you got together is already kept on the space, so it is shown as a milestone without being stored twice. */
export const TOGETHER_ID = 'together';
export const isDerived = (m: Pick<Milestone, 'id'>) => m.id === TOGETHER_ID;

export const TITLE_MAX = 80;
export const NOTE_MAX = 300;
export const MILESTONES_PER_SPACE = 60;

export function milestoneProblem(title: string, note: string): string | null {
  if (title.trim().length === 0) return 'Give it a name first.';
  if (title.trim().length > TITLE_MAX) return `The name is ${title.trim().length - TITLE_MAX} characters too long. The limit is ${TITLE_MAX}.`;
  if (note.trim().length > NOTE_MAX) return `The note is ${note.trim().length - NOTE_MAX} characters too long. The limit is ${NOTE_MAX}.`;
  return null;
}

/** The date is required, typed as three boxes. */
export function parseDate(day: string, month: string, year: string): { ok: true; value: string } | { ok: false; message: string } {
  const v = toDate(day.trim(), month.trim(), year.trim());
  if (!v) return { ok: false, message: 'Enter a real date, like 14 / 02 / 2022.' };
  if (v < '1900-01-01') return { ok: false, message: 'That date is a long time ago. Check the year.' };
  return { ok: true, value: v };
}

// Countdowns --------------------------------------------------------------------------------------------------------------------------------------
const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const dayNumber = (iso: string) => { const [y, m, d] = parts(iso); return Math.round(Date.UTC(y, m - 1, d) / 86_400_000); };
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);
const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The date it falls on in a given year. A 29 February is kept on 28 February in years without one. */
export function inYear(iso: string, year: number): string {
  const [, m, d] = parts(iso);
  return `${year}-${pad(m)}-${pad(Math.min(d, daysIn(year, m)))}`;
}

/** The next day it happens, today included. A one-off keeps its own date, which may be behind you. */
export function nextDate(m: Pick<Milestone, 'on_date' | 'repeats_yearly'>, today: string): string {
  if (!m.repeats_yearly) return m.on_date;
  const [ty] = parts(today);
  const this_year = inYear(m.on_date, ty);
  return this_year >= today ? this_year : inYear(m.on_date, ty + 1);
}

/** Whole years from the first date to the one it next falls on. 0 for the first time round. */
export const yearsOn = (m: Pick<Milestone, 'on_date'>, falls: string) => parts(falls)[0] - parts(m.on_date)[0];

/** The big number and the few words under it. Under a hundred days it counts days; after that, months. */
export function countdown(days: number): { big: string; small: string } {
  if (days === 0) return { big: 'Today', small: '' };
  if (days === 1) return { big: 'Tomorrow', small: '' };
  if (days > 1 && days < 100) return { big: String(days), small: 'days to go' };
  if (days >= 100) { const months = Math.round(days / 30.44); return { big: String(months), small: months === 1 ? 'month to go' : 'months to go' }; }
  const ago = -days;
  if (ago === 1) return { big: 'Yesterday', small: '' };
  return { big: String(ago), small: 'days ago' };
}

/** "One year on", "5 years on", "Turns 30". Nothing for the first time round, and nothing for a one-off. */
export function yearsLine(m: Pick<Milestone, 'kind' | 'on_date' | 'repeats_yearly'>, falls: string): string | null {
  if (!m.repeats_yearly) return null;
  const n = yearsOn(m, falls);
  if (n <= 0) return null;
  if (m.kind === 'birthday') return `Turns ${n}`;
  return n === 1 ? 'One year on' : `${n} years on`;
}

export type Placed = { m: Milestone; falls: string; days: number };
/** Coming up first (nearest first), then the one-off dates now behind you (latest first). */
export function arrange(list: Milestone[], today: string): { upcoming: Placed[]; past: Placed[] } {
  const placed = list.map((m) => { const falls = nextDate(m, today); return { m, falls, days: daysBetween(today, falls) }; });
  return {
    upcoming: placed.filter((p) => p.days >= 0).sort((a, b) => a.days - b.days || a.m.title.localeCompare(b.m.title)),
    past: placed.filter((p) => p.days < 0).sort((a, b) => b.days - a.days),
  };
}

/** Adds the day you got together, unless you have already added your own anniversary on the same day. */
export function withTogether(list: Milestone[], startedOn: string | null | undefined): Milestone[] {
  if (!startedOn) return list;
  if (list.some((m) => m.kind === 'anniversary' && m.on_date === startedOn)) return list;
  return [...list, { id: TOGETHER_ID, author_id: null, kind: 'anniversary', title: 'Our anniversary', note: null, on_date: startedOn, repeats_yearly: true, created_at: startedOn }];
}

/** "Saturday 20 March 2027", or "Today" when it is today. */
export const dateLine = (iso: string, today: string) => dayHeading(iso, today);

// Timeline ------------------------------------------------------------------------------------------------------------------------------------------
export type TimelineKind = 'memory' | 'milestone' | 'bucket' | 'event' | 'together';
export type TimelineRow = { kind: TimelineKind; ref_id: string; title: string; detail: string | null; on_date: string };
export const TIMELINE_PAGE = 40;

const KIND_WORD: Record<TimelineKind, string> = { memory: 'Memory', milestone: 'Milestone', bucket: 'Done together', event: 'Event', together: 'Milestone' };
export const timelineKindWord = (k: TimelineKind) => KIND_WORD[k];

export function isTimelineKind(v: unknown): v is TimelineKind { return v === 'memory' || v === 'milestone' || v === 'bucket' || v === 'event' || v === 'together'; }

/** The first line under a row's title: for a milestone what kind it is, for a memory where it was, otherwise what sort of thing it is. */
export function timelineDetail(r: TimelineRow): string {
  if (r.kind === 'milestone' && isMilestoneKind(r.detail)) return kindLabel(r.detail);
  if (r.kind === 'memory' && r.detail) return r.detail;
  return KIND_WORD[r.kind];
}

/** Puts the day you got together into the story once every page is loaded, so it lands in the right place and never in a half-loaded list. Left out when a milestone of your own is already on that day. */
export function withStart(rows: TimelineRow[], startedOn: string | null | undefined, complete: boolean): TimelineRow[] {
  if (!startedOn || !complete) return rows;
  const own = rows.some((r) => r.kind === 'milestone' && r.on_date === startedOn);
  if (own) return rows;
  const row: TimelineRow = { kind: 'together', ref_id: TOGETHER_ID, title: 'We got together', detail: null, on_date: startedOn };
  return [...rows, row].sort((a, b) => (a.on_date < b.on_date ? 1 : a.on_date > b.on_date ? -1 : 0));
}

/** Newest year first, and inside a year newest first. */
export function byYear(rows: TimelineRow[]): { year: string; rows: TimelineRow[] }[] {
  const out: { year: string; rows: TimelineRow[] }[] = [];
  for (const r of rows) {
    const year = r.on_date.slice(0, 4);
    const last = out[out.length - 1];
    if (last && last.year === year) last.rows.push(r); else out.push({ year, rows: [r] });
  }
  return out;
}

/** "12 Nov". */
export function shortDay(iso: string): { day: string; month: string } {
  const [y, m, d] = parts(iso);
  return { day: String(d), month: new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }) };
}

/** Where tapping a row goes. */
export function routeFor(r: TimelineRow): { pathname: string; params?: Record<string, string> } {
  switch (r.kind) {
    case 'memory': return { pathname: '/memory/[id]', params: { id: r.ref_id } };
    case 'milestone': return { pathname: '/milestones/edit', params: { id: r.ref_id } };
    case 'bucket': return { pathname: '/bucket/[id]', params: { id: r.ref_id } };
    case 'event': return { pathname: '/event/[id]', params: { id: r.ref_id } };
    case 'together': return { pathname: '/together-since' };
  }
}
