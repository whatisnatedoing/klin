// Shared checklists: titles, items, ordering, and the plain-words summary. No network, no screens.
export type ListRow = { id: string; author_id: string | null; title: string; created_at: string };
export type ListItem = { id: string; list_id: string; author_id: string | null; body: string; checked_at: string | null; checked_by: string | null; created_at: string };
export type Counts = Map<string, { open: number; done: number }>;

export const LIST_TITLE_MAX = 80;
export const ITEM_MAX = 200;
export const ITEMS_PER_LIST = 300;
export const LISTS_PER_SPACE = 30;

export function titleProblem(title: string): string | null {
  const n = title.trim().length;
  if (n === 0) return 'Give the list a name first.';
  if (n > LIST_TITLE_MAX) return `The name is ${n - LIST_TITLE_MAX} characters too long. The limit is ${LIST_TITLE_MAX}.`;
  return null;
}

/** Whatever was typed or pasted, as separate items: one per line, trimmed, blanks dropped, long lines cut at the limit. */
export function splitItems(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter((l) => l.length > 0).map((l) => (l.length > ITEM_MAX ? l.slice(0, ITEM_MAX).trimEnd() : l));
}

/** Open items first, oldest first, so a list reads in the order it was written. Ticked ones sink, most recently ticked on top. */
export function sortItems(items: ListItem[]): ListItem[] {
  const open = items.filter((i) => i.checked_at === null).sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1));
  const done = items.filter((i) => i.checked_at !== null).sort((a, b) => ((b.checked_at ?? '') < (a.checked_at ?? '') ? -1 : 1));
  return [...open, ...done];
}

export function summary(c: { open: number; done: number } | undefined): string {
  if (!c || c.open + c.done === 0) return 'Empty so far';
  if (c.open === 0) return c.done === 1 ? 'The one thing is ticked' : `All ${c.done} ticked`;
  return `${c.open} left${c.done > 0 ? `, ${c.done} ticked` : ''}`;
}

export function countsOf(rows: { list_id: string; checked_at: string | null }[]): Counts {
  const m: Counts = new Map();
  for (const r of rows) { const c = m.get(r.list_id) ?? { open: 0, done: 0 }; if (r.checked_at === null) c.open += 1; else c.done += 1; m.set(r.list_id, c); }
  return m;
}

/** Who ticked it, from the viewer's side. Null when nobody did, or when the person's account is gone. */
export function tickedBy(i: Pick<ListItem, 'checked_at' | 'checked_by'>, me: string | null, partnerName: string): string | null {
  if (!i.checked_at || !i.checked_by) return null;
  return i.checked_by === me ? 'You' : partnerName;
}

export const canDeleteList = (l: Pick<ListRow, 'author_id'>, me: string | null) => l.author_id === null || l.author_id === me;

/** The same change the database will make, applied at once so a tick feels instant. */
export function withTick(items: ListItem[], id: string, ticked: boolean, me: string, now: string): ListItem[] {
  return items.map((i) => (i.id !== id ? i : ticked ? { ...i, checked_at: i.checked_at ?? now, checked_by: i.checked_by ?? me } : { ...i, checked_at: null, checked_by: null }));
}
