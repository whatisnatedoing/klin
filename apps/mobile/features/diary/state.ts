// Diary: what an entry is, how a list of them is grouped and described, and what sharing means. No network, no screens.
import { addDays } from '../mood/state';

export type Visibility = 'private' | 'shared';
export type DiaryEntry = {
  id: string; author_id: string; visibility: Visibility; title: string | null; body: string; entry_on: string; favourite: boolean; created_at: string;
};
export type DiaryComment = { id: string; author_id: string; body: string; created_at: string };

export const TITLE_MAX = 120;
export const BODY_MAX = 10000;
export const COMMENT_MAX = 1000;
export const isVisibility = (v: unknown): v is Visibility => v === 'private' || v === 'shared';

export function entryProblem(title: string, body: string): string | null {
  if (body.trim().length === 0) return 'Write something first, even a line.';
  if (body.trim().length > BODY_MAX) return `That is ${body.trim().length - BODY_MAX} characters too long. The limit is ${BODY_MAX}.`;
  if (title.trim().length > TITLE_MAX) return `The title is ${title.trim().length - TITLE_MAX} characters too long. The limit is ${TITLE_MAX}.`;
  return null;
}
export function commentProblem(text: string): string | null {
  const t = text.trim();
  if (t.length === 0) return 'Write something first.';
  if (t.length > COMMENT_MAX) return `That is ${t.length - COMMENT_MAX} characters too long. The limit is ${COMMENT_MAX}.`;
  return null;
}

// Describing an entry --------------------------------------------------------------------------------------------------------
const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`; };

/** The title if it has one, otherwise the opening of the text. Entries do not need titles. */
export const headline = (e: Pick<DiaryEntry, 'title' | 'body'>): string => (e.title?.trim() ? e.title.trim() : clip(e.body, 56));
/** A line of what follows the headline. Empty when the headline already is the text. */
export function excerpt(e: Pick<DiaryEntry, 'title' | 'body'>, n = 110): string {
  if (!e.title?.trim()) { const rest = e.body.replace(/\s+/g, ' ').trim().slice(56); return rest.length > 0 ? clip(rest, n) : ''; }
  return clip(e.body, n);
}
export const wordCount = (body: string): number => (body.trim() ? body.trim().split(/\s+/).length : 0);
export const wordsLabel = (body: string): string => { const n = wordCount(body); return `${n} ${n === 1 ? 'word' : 'words'}`; };

/** The part of the text around the first match, for search results. */
export function snippet(body: string, query: string, radius = 48): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  const q = query.trim().toLowerCase();
  const at = q ? flat.toLowerCase().indexOf(q) : -1;
  if (at < 0) return clip(flat, radius * 2);
  const from = Math.max(0, at - radius), to = Math.min(flat.length, at + q.length + radius);
  return `${from > 0 ? '…' : ''}${flat.slice(from, to).trim()}${to < flat.length ? '…' : ''}`;
}
/** Where a match starts and ends in a snippet, so the screen can mark it. Null when the query is not in it. */
export function matchRange(text: string, query: string): [number, number] | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const at = text.toLowerCase().indexOf(q);
  return at < 0 ? null : [at, at + q.length];
}
export const searchProblem = (q: string): string | null => (q.trim().length < 2 ? 'Type at least two letters.' : null);

// Lists --------------------------------------------------------------------------------------------------------------------------
export type Scope = 'mine' | 'ours';
const newest = (a: DiaryEntry, b: DiaryEntry) => (a.entry_on === b.entry_on ? (a.created_at < b.created_at ? 1 : -1) : a.entry_on < b.entry_on ? 1 : -1);

/** Mine: everything you wrote, private or shared. Ours: everything shared, by either of you. */
export function inScope(rows: DiaryEntry[], scope: Scope, meId: string, onlyFavourites: boolean): DiaryEntry[] {
  return rows
    .filter((e) => (scope === 'mine' ? e.author_id === meId : e.visibility === 'shared'))
    .filter((e) => !onlyFavourites || (e.favourite && e.author_id === meId))
    .sort(newest);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export type Month = { key: string; label: string; entries: DiaryEntry[] };

/** Entries gathered under their month, newest first. The current year is left off the label. */
export function byMonth(rows: DiaryEntry[], today: string): Month[] {
  const out: Month[] = [];
  for (const e of rows) {
    const key = e.entry_on.slice(0, 7);
    let m = out[out.length - 1];
    if (!m || m.key !== key) {
      const [y, mo] = key.split('-').map(Number);
      m = { key, label: `${MONTHS[(mo ?? 1) - 1]}${String(y) === today.slice(0, 4) ? '' : ` ${y}`}`, entries: [] };
      out.push(m);
    }
    m.entries.push(e);
  }
  return out;
}

/** "3" and "Dec" for the date block on a card. */
export function dateBlock(day: string): { day: string; month: string } {
  const [, mo, d] = day.split('-').map(Number);
  return { day: String(d ?? 1), month: (MONTHS[(mo ?? 1) - 1] ?? '').slice(0, 3) };
}

/** How long ago the latest entry was, in a few honest words. No streaks: a gap is just a gap. */
export function lastWritten(rows: DiaryEntry[], meId: string, today: string): string {
  const mine = rows.filter((e) => e.author_id === meId).sort(newest)[0];
  if (!mine) return 'Nothing yet. A line is enough.';
  if (mine.entry_on === today) return 'You wrote today.';
  if (mine.entry_on === addDays(today, -1)) return 'You wrote yesterday.';
  const gap = Math.round((Date.parse(today) - Date.parse(mine.entry_on)) / 86400000);
  return gap < 14 ? `Last entry ${gap} days ago.` : gap < 60 ? `Last entry ${Math.round(gap / 7)} weeks ago.` : 'Last entry a while ago.';
}

// Sharing ------------------------------------------------------------------------------------------------------------------------
export const visibilityChoices = (partner: string): { value: Visibility; label: string; hint: string }[] => [
  { value: 'private', label: 'Only me', hint: 'Nobody else can see this, or knows it is there.' },
  { value: 'shared', label: `With ${partner}`, hint: `${partner} can read it and leave comments. Only you can change it.` },
];

/** Dates can be set back as far as you like but not into the future. Stepping forward stops at today. */
export const stepDay = (day: string, by: number, today: string): string => { const next = addDays(day, by); return next > today ? today : next; };
