// Bucket list and date ideas: categories, filtering and sorting, progress, and picking an idea. No network, no screens.
import { addDays, dayHeading, toDate } from '../calendar/schedule';

export type Category = 'at_home' | 'outdoors' | 'budget' | 'long_distance' | 'movie_night' | 'cooking' | 'games' | 'conversation' | 'weekend' | 'special_occasion' | 'travel' | 'other';
export type IdeaCategory = Exclude<Category, 'travel' | 'other'>;

export const IDEA_CATEGORIES: { value: IdeaCategory; label: string }[] = [
  { value: 'at_home', label: 'At home' }, { value: 'outdoors', label: 'Outdoors' }, { value: 'budget', label: 'On a budget' },
  { value: 'long_distance', label: 'Long distance' }, { value: 'movie_night', label: 'Movie night' }, { value: 'cooking', label: 'Cooking' },
  { value: 'games', label: 'Games' }, { value: 'conversation', label: 'Conversation' }, { value: 'weekend', label: 'Weekend' }, { value: 'special_occasion', label: 'Special occasion' },
];
export const CATEGORIES: { value: Category; label: string }[] = [...IDEA_CATEGORIES, { value: 'travel', label: 'Travel' }, { value: 'other', label: 'Other' }];
const LABEL = new Map<string, string>(CATEGORIES.map((c) => [c.value, c.label]));
export const isCategory = (v: unknown): v is Category => typeof v === 'string' && LABEL.has(v);
export const categoryLabel = (c: string): string => LABEL.get(c) ?? 'Other';

export type Idea = { id: string; title: string; description: string; category: IdeaCategory; long_distance_friendly: boolean };
export type Item = {
  id: string; author_id: string | null; title: string; description: string | null; category: Category; target_on: string | null;
  date_idea_id: string | null; completed_at: string | null; completion_memory_id: string | null; created_at: string;
};

export const TITLE_MAX = 120;
export const DESC_MAX = 1000;

export function itemProblem(title: string, description: string): string | null {
  if (title.trim().length === 0) return 'Give it a name first.';
  if (title.trim().length > TITLE_MAX) return `The name is ${title.trim().length - TITLE_MAX} characters too long. The limit is ${TITLE_MAX}.`;
  if (description.trim().length > DESC_MAX) return `The description is ${description.trim().length - DESC_MAX} characters too long. The limit is ${DESC_MAX}.`;
  return null;
}

/** An optional date typed as three boxes. All three empty means no date. */
export function parseTarget(day: string, month: string, year: string): { ok: true; value: string | null } | { ok: false; message: string } {
  if (!day.trim() && !month.trim() && !year.trim()) return { ok: true, value: null };
  const d = toDate(day.trim(), month.trim(), year.trim());
  return d ? { ok: true, value: d } : { ok: false, message: 'Enter a real date, like 14 / 02 / 2027, or leave all three empty.' };
}

// Progress and lists -----------------------------------------------------------------------------------------------------------
export const isDone = (i: Pick<Item, 'completed_at'>) => i.completed_at !== null;
/** "3 of 8 done". Never a percentage, never a streak, never a nudge to do more. */
export function progress(items: Item[]): { done: number; total: number; ratio: number; line: string } {
  const total = items.length, done = items.filter(isDone).length;
  return { done, total, ratio: total === 0 ? 0 : done / total, line: total === 0 ? 'Nothing on the list yet.' : done === total ? `All ${total} done.` : `${done} of ${total} done.` };
}

export type Status = 'todo' | 'done';
export type Sort = 'newest' | 'soonest' | 'category';
export const SORTS: { value: Sort; label: string }[] = [{ value: 'newest', label: 'Newest first' }, { value: 'soonest', label: 'Soonest date first' }, { value: 'category', label: 'By category' }];

const byNewest = (a: Item, b: Item) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0);
export function applyView(items: Item[], status: Status, category: Category | 'all', sort: Sort): Item[] {
  const rows = items.filter((i) => (status === 'done' ? isDone(i) : !isDone(i))).filter((i) => category === 'all' || i.category === category);
  if (status === 'done') return rows.sort((a, b) => ((b.completed_at ?? '') < (a.completed_at ?? '') ? -1 : 1));
  if (sort === 'soonest') return rows.sort((a, b) => (a.target_on && b.target_on ? (a.target_on < b.target_on ? -1 : a.target_on > b.target_on ? 1 : byNewest(a, b)) : a.target_on ? -1 : b.target_on ? 1 : byNewest(a, b)));
  if (sort === 'category') { const order = CATEGORIES.map((c) => c.value); return rows.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || byNewest(a, b)); }
  return rows.sort(byNewest);
}
/** The categories that have something in them, for the filter chips. */
export const usedCategories = (items: Item[], status: Status): Category[] => CATEGORIES.map((c) => c.value).filter((c) => items.some((i) => i.category === c && (status === 'done') === isDone(i)));

/** "By Saturday 5 December", or for a date already gone, "Aimed for Saturday 5 December". A date that passed is not a failure, so it is never called late. */
export function targetLine(item: Pick<Item, 'target_on'>, today: string): string | null {
  if (!item.target_on) return null;
  const h = dayHeading(item.target_on, today);
  const soft = h === 'Today' || h === 'Tomorrow' ? h.toLowerCase() : h;
  return item.target_on >= today ? `By ${soft}` : `Aimed for ${soft}`;
}

// Ideas ---------------------------------------------------------------------------------------------------------------------------------
export function ideasIn(ideas: Idea[], category: IdeaCategory | 'all', longDistanceOnly: boolean): Idea[] {
  return ideas.filter((i) => (category === 'all' || i.category === category) && (!longDistanceOnly || i.long_distance_friendly));
}
/** Ideas the two of you already have on the list, so a saved one can say so. */
export const savedIdeaIds = (items: Item[]): Set<string> => new Set(items.map((i) => i.date_idea_id).filter((x): x is string => !!x));
/** A random idea you have not saved, and not the one just shown. Null when there is nothing else to show. */
export function surprise(ideas: Idea[], saved: Set<string>, not: string | null, rand: () => number = Math.random): Idea | null {
  const pool = ideas.filter((i) => !saved.has(i.id) && i.id !== not);
  const from = pool.length > 0 ? pool : ideas.filter((i) => i.id !== not);
  return from.length === 0 ? null : from[Math.min(from.length - 1, Math.floor(rand() * from.length))] ?? null;
}
export const fromIdea = (i: Idea) => ({ title: i.title, description: i.description, category: i.category as Category, date_idea_id: i.id });

/** When it was ticked off, in a few words: "Done today", "Done yesterday", "Done 12 November". */
export function doneLine(completedAt: string | null, today: string): string | null {
  if (!completedAt) return null;
  const d = new Date(completedAt);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (day === today) return 'Done today';
  if (day === addDays(today, -1)) return 'Done yesterday';
  return `Done ${dayHeading(day, today).replace(/^[A-Za-z]+ /, '')}`;
}
