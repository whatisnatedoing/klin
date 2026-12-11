// Little surprises: a short note that arrives later for your partner, or a reminder for yourself. Pure, so every rule has a test.
import { parseWhen as parseLetterWhen, whenLabel } from '../letters/state';

export type Surprise = { id: string; author_id: string; recipient_id: string; body: string; deliver_at: string; created_at: string };

export const BODY_MAX = 280;
export const MAX_WAITING = 30;
const MINUTE = 60_000;

export const isReminder = (s: Pick<Surprise, 'author_id' | 'recipient_id'>) => s.author_id === s.recipient_id;
const at = (s: Pick<Surprise, 'deliver_at'>) => new Date(s.deliver_at).getTime();
export const hasArrived = (s: Pick<Surprise, 'deliver_at'>, now: Date) => at(s) <= now.getTime();

export function bodyProblem(body: string): string | null {
  const t = body.trim();
  if (t.length === 0) return 'Write something first.';
  if (Array.from(t).length > BODY_MAX) return `Keep it to ${BODY_MAX} characters or fewer.`;
  return null;
}

// The three lists on the screen ------------------------------------------------------------------------------------------------------
/** For you: notes from your partner that have arrived, and your own reminders that are due. Newest first. */
export const forMe = (rows: Surprise[], meId: string, now: Date) =>
  rows.filter((s) => s.recipient_id === meId && hasArrived(s, now)).sort((a, b) => at(b) - at(a));
/** Waiting: yours, not arrived yet. Soonest first. */
export const waiting = (rows: Surprise[], meId: string, now: Date) =>
  rows.filter((s) => s.author_id === meId && !hasArrived(s, now)).sort((a, b) => at(a) - at(b));
/** Sent: notes you left that have arrived. Newest first. */
export const sent = (rows: Surprise[], meId: string, now: Date) =>
  rows.filter((s) => s.author_id === meId && s.recipient_id !== meId && hasArrived(s, now)).sort((a, b) => at(b) - at(a));

export function lineFor(s: Surprise, meId: string, partner: string): string {
  const when = whenLabel(new Date(s.deliver_at));
  if (isReminder(s)) return `Reminder, ${when}`;
  return s.author_id === meId ? `For ${partner}, ${when}` : `From ${partner}, ${when}`;
}

// Choosing when -----------------------------------------------------------------------------------------------------------------------------
export type Choice = { key: 'evening' | 'morning' | 'week'; label: string; at: Date };
const local = (y: number, m: number, d: number, h: number) => new Date(y, m, d, h, 0, 0, 0);

/** Quick times that still lie ahead: this evening (20:00, if it is over an hour away), tomorrow at 08:00, and a week from now at 09:00. */
export function choicesFor(now: Date): Choice[] {
  const out: Choice[] = [];
  const evening = local(now.getFullYear(), now.getMonth(), now.getDate(), 20);
  if (evening.getTime() - now.getTime() > 60 * MINUTE) out.push({ key: 'evening', label: 'This evening', at: evening });
  out.push({ key: 'morning', label: 'Tomorrow morning', at: local(now.getFullYear(), now.getMonth(), now.getDate() + 1, 8) });
  out.push({ key: 'week', label: 'In a week', at: local(now.getFullYear(), now.getMonth(), now.getDate() + 7, 9) });
  return out;
}

/** A typed day and time. A real date at least a minute ahead and within a year, the same limits the database holds. */
export function parseWhen(day: string, month: string, year: string, hour: string, minute: string, now: Date): { ok: true; at: Date } | { ok: false; message: string } {
  const r = parseLetterWhen(day, month, year, hour, minute, now);
  if (!r.ok) return { ok: false, message: r.message.startsWith('Pick a time') ? 'Pick a time that has not passed yet.' : r.message };
  if (r.at.getTime() > now.getTime() + 365 * 24 * 60 * MINUTE) return { ok: false, message: 'A surprise can be set up to a year ahead.' };
  return r;
}

export function promise(forMe_: boolean, partner: string, at_: Date): string {
  const w = whenLabel(at_);
  return forMe_ ? `Klin will remind you on ${w}.` : `${partner} will not know it is coming. It arrives ${w}.`;
}
