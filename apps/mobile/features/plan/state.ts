import { isDone, type Idea, type Item } from '../bucket/state';

/** The to-do with the nearest date, for "Next: …". Nothing when no open item has a date, so nothing is made up. */
export function nextUp(items: Item[]): Item | null {
  const dated = items.filter((i) => !isDone(i) && i.target_on);
  if (dated.length === 0) return null;
  return [...dated].sort((a, b) => (a.target_on ?? '').localeCompare(b.target_on ?? '') || a.created_at.localeCompare(b.created_at))[0] ?? null;
}

/** The same idea all day for both of you, whoever opens the app, and a different one tomorrow. Stable for a given list. */
export function ideaOfTheDay(ideas: Idea[], today: Date): Idea | null {
  if (ideas.length === 0) return null;
  const sorted = [...ideas].sort((a, b) => a.id.localeCompare(b.id));
  const day = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86_400_000);
  return sorted[day % sorted.length] ?? null;
}
