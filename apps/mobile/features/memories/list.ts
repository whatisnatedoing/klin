// Pure rules for the memories screens, so each has a test.
import type { MemoryRow } from '@klin/types';
import { longDate } from '../home/together';

/** The words of a memory, tidied: blanks become null. Returns null when there is no text at all. */
export function tidy(input: string | null | undefined): string | null {
  const v = (input ?? '').replace(/\r\n/g, '\n').trim();
  return v.length ? v : null;
}

export const TITLE_MAX = 120;
export const CAPTION_MAX = 4000;
export const PLACE_MAX = 120;

/** What stops a memory being saved, in words, or null when it is fine. At least a photo or some text, and within the limits. */
export function memoryProblem(input: { title: string; caption: string; place: string; photoCount: number }): string | null {
  const title = tidy(input.title), caption = tidy(input.caption), place = tidy(input.place);
  if (!title && !caption && input.photoCount === 0) return 'Add a photo or a few words first.';
  if (title && Array.from(title).length > TITLE_MAX) return `Keep the title to ${TITLE_MAX} characters.`;
  if (caption && Array.from(caption).length > CAPTION_MAX) return `Keep the caption to ${CAPTION_MAX} characters.`;
  if (place && Array.from(place).length > PLACE_MAX) return `Keep the place to ${PLACE_MAX} characters.`;
  return null;
}

/** How many photos and videos, whatever else is in the list. */
export function mediaCounts(items: readonly { kind: 'image' | 'video' }[]): { photos: number; videos: number } {
  const videos = items.filter((x) => x.kind === 'video').length;
  return { photos: items.length - videos, videos };
}

/** A problem with the chosen photos and videos together, or null. At most 10 in all and 3 of them videos. */
export function mediaProblem(items: readonly { kind: 'image' | 'video' }[]): string | null {
  if (items.length > 10) return 'A memory holds up to 10 photos and videos.';
  if (mediaCounts(items).videos > 3) return 'A memory holds up to 3 videos.';
  return null;
}

/** "3 photos", "2 photos and a video", "a video". Null for a single photo, which needs no label. */
export function mediaBadge(items: readonly { kind: 'image' | 'video' }[]): string | null {
  const { photos, videos } = mediaCounts(items);
  if (photos + videos <= 1 && videos === 0) return null;
  const p = photos === 0 ? '' : photos === 1 ? '1 photo' : `${photos} photos`;
  const v = videos === 0 ? '' : videos === 1 ? 'a video' : `${videos} videos`;
  return p && v ? `${p} and ${v}` : p || (v === 'a video' ? 'A video' : v);
}

export type MemoryItem =
  | { type: 'month'; key: string; label: string }
  | { type: 'memory'; key: string; memory: MemoryRow };

/** "November 2026" from a YYYY-MM-DD date. */
export function monthLabel(iso: string): string {
  const [y, m] = iso.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Memories, newest first as the server sends them, with a heading wherever the month changes. */
export function withMonthHeadings(memories: MemoryRow[]): MemoryItem[] {
  const out: MemoryItem[] = [];
  let last = '';
  for (const m of memories) {
    const label = monthLabel(m.happened_on);
    if (label !== last) { out.push({ type: 'month', key: `month-${m.happened_on.slice(0, 7)}`, label }); last = label; }
    out.push({ type: 'memory', key: m.id, memory: m });
  }
  return out;
}

export function sortedMedia(m: MemoryRow) {
  return [...m.memory_media].sort((a, b) => a.position - b.position);
}

/** The headline of a card: the title, else the first line of the caption, else the date. */
export function headline(m: MemoryRow): string {
  if (m.title) return m.title;
  const first = (m.caption ?? '').split('\n')[0]?.trim();
  if (first) return Array.from(first).length > 60 ? `${Array.from(first).slice(0, 60).join('')}…` : first;
  return longDate(m.happened_on);
}

/** Date and place on one line: "14 November 2026, Landmark Beach". */
export function whenAndWhere(m: MemoryRow): string {
  return m.place_name ? `${longDate(m.happened_on)}, ${m.place_name}` : longDate(m.happened_on);
}

export function favouriteState(m: MemoryRow, meId: string) {
  return { count: m.memory_favourites.length, mine: m.memory_favourites.some((f) => f.user_id === meId) };
}

/** Only the person who made a memory can delete it or change its photos. Anyone in the space can edit the words. */
export const canDelete = (m: MemoryRow, meId: string) => m.author_id === meId;

/** Paths of every file a memory owns (full size and thumbnail), for removal before the memory is deleted. */
export function filesOf(m: MemoryRow): string[] {
  return m.memory_media.flatMap((x) => (x.thumb_path ? [x.storage_path, x.thumb_path] : [x.storage_path]));
}

/** The path for a new photo, inside the person's own folder in the couple's space. */
export function photoPaths(relationshipId: string, userId: string, token: string) {
  const base = `${relationshipId}/${userId}/${token}`;
  return { full: `${base}.jpg`, thumb: `${base}-t.jpg` };
}

/** The size to shrink a photo to so its longest side is at most `max`, keeping the shape. Never enlarges. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= max || longest <= 0) return { width, height };
  const k = max / longest;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

export type GalleryRow =
  | { type: 'month'; key: string; label: string }
  | { type: 'large'; key: string; memory: MemoryRow }
  | { type: 'pair'; key: string; a: MemoryRow; b: MemoryRow };

/**
 * The shape of the vault: under each month the newest memory is one big card, then the rest sit two to a row.
 * An odd one out at the end of a month gets a big card of its own, so no row is ever half empty.
 */
export function gallery(memories: MemoryRow[]): GalleryRow[] {
  const out: GalleryRow[] = [];
  let group: MemoryRow[] = [];
  const flush = () => {
    if (group.length === 0) return;
    out.push({ type: 'large', key: group[0]!.id, memory: group[0]! });
    const rest = group.slice(1);
    for (let i = 0; i < rest.length; i += 2) {
      const a = rest[i]!, b = rest[i + 1];
      out.push(b ? { type: 'pair', key: `${a.id}+${b.id}`, a, b } : { type: 'large', key: a.id, memory: a });
    }
    group = [];
  };
  for (const item of withMonthHeadings(memories)) {
    if (item.type === 'month') { flush(); out.push(item); } else group.push(item.memory);
  }
  flush();
  return out;
}


/** The words of a search with everything the database filter treats as syntax removed, so any typing is safe. Null when too short to search. */
export function searchTerm(input: string): string | null {
  const t = input.replace(/[%_\\"(),*:]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(t).length >= 2 ? t.slice(0, 60) : null;
}
