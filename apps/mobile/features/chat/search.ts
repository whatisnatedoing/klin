// Searching the chat, as pure rules: what counts as a query, how a result is shown, how the next page is asked for.
import { matchRange, searchProblem, snippet } from '../diary/state';
import { dayLabel, timeLabel } from './list';

export { searchProblem };

export const SEARCH_PAGE = 30;

/** One found message, as the database returns it. */
export type Hit = { id: string; sender_id: string | null; kind: string; body: string | null; created_at: string };

/** The query as it is sent: trimmed, between two and a hundred characters. Null when it is not worth asking. */
export function cleanQuery(input: string): string | null {
  const v = input.trim();
  const n = Array.from(v).length;
  return n >= 2 && n <= 100 ? v : null;
}

/** The part of a message around the first match, for a result row. */
export function excerpt(body: string | null, query: string): string {
  return snippet(body ?? '', query);
}

/** A result split into plain and matching pieces, so the match can be set in bold. */
export function parts(text: string, query: string): { text: string; hit: boolean }[] {
  const r = matchRange(text, query);
  if (!r) return [{ text, hit: false }];
  return [
    ...(r[0] > 0 ? [{ text: text.slice(0, r[0]), hit: false }] : []),
    { text: text.slice(r[0], r[1]), hit: true },
    ...(r[1] < text.length ? [{ text: text.slice(r[1]), hit: false }] : []),
  ];
}

/** What to ask for next: the time of the last result, or null when the last page came back short (there is nothing more). */
export function nextCursor(page: Hit[]): string | null {
  return page.length >= SEARCH_PAGE ? page[page.length - 1]!.created_at : null;
}

/** "You, Yesterday 18:42" */
export function whoWhen(h: { sender_id: string | null; created_at: string }, meId: string, partner: string, now: Date = new Date()): string {
  const day = dayLabel(h.created_at, now);
  return `${h.sender_id === meId ? 'You' : partner}, ${day === 'Today' ? 'Today' : day} ${timeLabel(h.created_at)}`;
}

/** What a message in the surrounding lines says: its words, or a word for a photo or video. */
export function lineText(m: { kind: string; body: string | null }): string {
  if (m.kind === 'image') return 'Photo';
  if (m.kind === 'video') return 'Video';
  return (m.body ?? '').replace(/\s+/g, ' ').trim();
}
