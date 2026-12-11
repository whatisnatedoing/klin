// Letters: kinds, lists, when one arrives, and the ways to choose a delivery time. No network and no screens.
// "Delivered" is never stored: a letter has arrived when its delivery time has passed, exactly as the database decides it.
import { fullDay, todayIso, toDate, toTime } from '../calendar/schedule';

export type Occasion = 'anniversary' | 'birthday' | 'thank_you' | 'sorry' | 'just_because';
export type Letter = { id: string; author_id: string; recipient_id: string; subject: string | null; body: string; occasion: Occasion | null; deliver_at: string | null; created_at: string };
export type Mark = { letter_id: string; read_at: string | null; archived: boolean };

export const SUBJECT_MAX = 120;
export const BODY_MAX = 20000;
export const OCCASIONS: { value: Occasion; label: string }[] = [
  { value: 'just_because', label: 'Just because' }, { value: 'thank_you', label: 'Thank you' }, { value: 'sorry', label: 'I’m sorry' },
  { value: 'anniversary', label: 'Anniversary' }, { value: 'birthday', label: 'Birthday' },
];
const OCC = new Map(OCCASIONS.map((o) => [o.value, o.label]));
export const isOccasion = (v: unknown): v is Occasion => typeof v === 'string' && OCC.has(v as Occasion);
export const occasionLabel = (o: Occasion | null): string | null => (o ? OCC.get(o) ?? null : null);

export function letterProblem(subject: string, body: string): string | null {
  if (body.trim().length === 0) return 'Write something first, even a few lines.';
  if (body.trim().length > BODY_MAX) return `That is ${body.trim().length - BODY_MAX} characters too long. The limit is ${BODY_MAX}.`;
  if (subject.trim().length > SUBJECT_MAX) return `The subject is ${subject.trim().length - SUBJECT_MAX} characters too long. The limit is ${SUBJECT_MAX}.`;
  return null;
}

// Kinds and lists ---------------------------------------------------------------------------------------------------------------
export type Kind = 'draft' | 'scheduled' | 'delivered';
export const kindOf = (l: Pick<Letter, 'deliver_at'>, now: Date): Kind => (l.deliver_at === null ? 'draft' : new Date(l.deliver_at).getTime() <= now.getTime() ? 'delivered' : 'scheduled');

export type View = 'received' | 'sent' | 'drafts';
const markOf = (marks: Mark[], id: string) => marks.find((m) => m.letter_id === id);
export const isArchived = (marks: Mark[], id: string) => !!markOf(marks, id)?.archived;
export const isOpened = (marks: Mark[], id: string) => !!markOf(marks, id)?.read_at;
export const isUnread = (l: Letter, marks: Mark[], meId: string, now: Date) => l.recipient_id === meId && kindOf(l, now) === 'delivered' && !isOpened(marks, l.id);

const at = (l: Letter) => (l.deliver_at ? new Date(l.deliver_at).getTime() : 0);
/** Received: arrived and addressed to you, newest first. Sent: what you sealed, the next to arrive first and then the newest. Drafts: newest first. */
export function inView(rows: Letter[], marks: Mark[], view: View, meId: string, now: Date, archived: boolean): Letter[] {
  const keep = rows.filter((l) => isArchived(marks, l.id) === archived);
  if (view === 'received') return keep.filter((l) => l.recipient_id === meId && kindOf(l, now) === 'delivered').sort((a, b) => at(b) - at(a));
  if (view === 'drafts') return keep.filter((l) => l.author_id === meId && l.deliver_at === null).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const sent = keep.filter((l) => l.author_id === meId && l.deliver_at !== null);
  const coming = sent.filter((l) => kindOf(l, now) === 'scheduled').sort((a, b) => at(a) - at(b));
  const gone = sent.filter((l) => kindOf(l, now) === 'delivered').sort((a, b) => at(b) - at(a));
  return [...coming, ...gone];
}
export const unreadCount = (rows: Letter[], marks: Mark[], meId: string, now: Date) => rows.filter((l) => isUnread(l, marks, meId, now)).length;
/** The newest unread letter, so a notification or the Home tile can open it. */
export const newestUnread = (rows: Letter[], marks: Mark[], meId: string, now: Date): Letter | null =>
  rows.filter((l) => isUnread(l, marks, meId, now)).sort((a, b) => at(b) - at(a))[0] ?? null;

// Describing a letter -------------------------------------------------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, '0');
/** "Friday 12 December, 09:00", in the phone's own time. */
export const whenLabel = (d: Date): string => `${fullDay(todayIso(d))}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
export function arrival(l: Letter, now: Date): string {
  const k = kindOf(l, now);
  if (k === 'draft') return 'Draft';
  const w = whenLabel(new Date(l.deliver_at as string));
  return k === 'scheduled' ? `Arrives ${w}` : `Arrived ${w}`;
}
const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`; };
export const titleOf = (l: Pick<Letter, 'subject' | 'body'>): string => (l.subject?.trim() ? l.subject.trim() : clip(l.body, 48));
export const previewOf = (l: Pick<Letter, 'subject' | 'body'>): string => clip(l.body, 100);

// Choosing when ----------------------------------------------------------------------------------------------------------------------
export type Choice = { key: 'now' | 'evening' | 'morning' | 'anniversary'; label: string; at: Date | null };
const local = (y: number, m: number, d: number, h: number, mi = 0) => new Date(y, m - 1, d, h, mi, 0, 0);

/** The next time the day and month of `startedOn` come round at 09:00, today's own morning included if it has not passed. 29 February falls on 28 February in other years. */
export function nextAnniversary(startedOn: string | null, now: Date): Date | null {
  if (!startedOn || !/^\d{4}-\d{2}-\d{2}/.test(startedOn)) return null;
  const [, mo, da] = startedOn.slice(0, 10).split('-').map(Number) as [number, number, number];
  const make = (y: number) => local(y, mo, mo === 2 && da === 29 && new Date(y, 1, 29).getMonth() !== 1 ? 28 : da, 9);
  const thisYear = make(now.getFullYear());
  return thisYear.getTime() > now.getTime() ? thisYear : make(now.getFullYear() + 1);
}

/** The quick ways to pick a time. Each is shown only when it still lies ahead, and only when it is truly different from the others. */
export function choicesFor(now: Date, startedOn: string | null): Choice[] {
  const out: Choice[] = [{ key: 'now', label: 'Now', at: null }];
  const evening = local(now.getFullYear(), now.getMonth() + 1, now.getDate(), 20);
  if (evening.getTime() - now.getTime() > 60 * 60 * 1000) out.push({ key: 'evening', label: `This evening, 20:00`, at: evening });
  const tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  out.push({ key: 'morning', label: 'Tomorrow morning, 08:00', at: local(tmr.getFullYear(), tmr.getMonth() + 1, tmr.getDate(), 8) });
  const ann = nextAnniversary(startedOn, now);
  if (ann) out.push({ key: 'anniversary', label: `Your anniversary, ${fullDay(todayIso(ann))}`, at: ann });
  return out;
}

export const MAX_YEARS_AHEAD = 10;
/** A typed date and time, as an instant in the phone's own time. Must be a real date, at least a minute ahead, and within ten years. */
export function parseWhen(day: string, month: string, year: string, hour: string, minute: string, now: Date): { ok: true; at: Date } | { ok: false; message: string } {
  const d = toDate(day, month, year);
  if (!d) return { ok: false, message: 'Enter a real date, like 14 / 02 / 2027.' };
  const t = toTime(hour, minute);
  if (!t) return { ok: false, message: 'Enter the time as hours and minutes, like 9 and 30.' };
  const [y, m, dd] = d.split('-').map(Number) as [number, number, number];
  const [h, mi] = t.split(':').map(Number) as [number, number];
  const at = local(y, m, dd, h, mi);
  if (at.getTime() < now.getTime() + 60_000) return { ok: false, message: 'Pick a time that has not passed yet. To send it now, choose Now.' };
  if (at.getTime() > new Date(now.getFullYear() + MAX_YEARS_AHEAD, now.getMonth(), now.getDate()).getTime()) return { ok: false, message: `Letters can be sealed up to ${MAX_YEARS_AHEAD} years ahead.` };
  return { ok: true, at };
}

export function sealPromise(partner: string, at: Date | null): string {
  return at === null ? `${partner} will get it straight away.` : `${partner} will not know it is coming. It arrives ${whenLabel(at)}.`;
}
