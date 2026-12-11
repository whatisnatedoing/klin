import { dayHeading } from '../calendar/schedule';
// Places to go and places been. No map, no coordinates: a place is a name and, if you like, an address, and "Open in Maps" hands it to the maps app you already use.
export type PlaceCategory = 'food' | 'drinks' | 'outdoors' | 'trip' | 'stay' | 'culture' | 'other';
export const PLACE_CATEGORIES: { value: PlaceCategory; label: string }[] = [
  { value: 'food', label: 'Food' }, { value: 'drinks', label: 'Drinks' }, { value: 'outdoors', label: 'Outdoors' }, { value: 'trip', label: 'Trip' },
  { value: 'stay', label: 'A place to stay' }, { value: 'culture', label: 'Art and culture' }, { value: 'other', label: 'Other' },
];
const LABEL = new Map<string, string>(PLACE_CATEGORIES.map((c) => [c.value, c.label]));
export const isPlaceCategory = (v: unknown): v is PlaceCategory => typeof v === 'string' && LABEL.has(v);
export const placeCategoryLabel = (c: string) => LABEL.get(c) ?? 'Other';

export type PlaceStatus = 'want' | 'been';
export type Place = { id: string; author_id: string | null; name: string; address: string | null; note: string | null; category: PlaceCategory; status: PlaceStatus; visited_on: string | null; created_at: string };

export const NAME_MAX = 120;
export const ADDRESS_MAX = 200;
export const NOTE_MAX = 1000;

export function placeProblem(name: string, address: string, note: string): string | null {
  if (name.trim().length === 0) return 'Give the place a name first.';
  if (name.trim().length > NAME_MAX) return `The name is ${name.trim().length - NAME_MAX} characters too long. The limit is ${NAME_MAX}.`;
  if (address.trim().length > ADDRESS_MAX) return `The address is ${address.trim().length - ADDRESS_MAX} characters too long. The limit is ${ADDRESS_MAX}.`;
  if (note.trim().length > NOTE_MAX) return `The note is ${note.trim().length - NOTE_MAX} characters too long. The limit is ${NOTE_MAX}.`;
  return null;
}

/** A link that opens the place in whichever maps app the phone prefers. The address if there is one, otherwise the name. */
export function mapsUrl(p: Pick<Place, 'name' | 'address'>): string {
  const q = [p.name.trim(), (p.address ?? '').trim()].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function applyPlaces(places: Place[], status: PlaceStatus, category: PlaceCategory | 'all'): Place[] {
  const rows = places.filter((p) => p.status === status && (category === 'all' || p.category === category));
  return status === 'been'
    ? rows.sort((a, b) => ((b.visited_on ?? b.created_at) < (a.visited_on ?? a.created_at) ? -1 : 1))
    : rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}
export const usedPlaceCategories = (places: Place[], status: PlaceStatus): PlaceCategory[] => PLACE_CATEGORIES.map((c) => c.value).filter((c) => places.some((p) => p.status === status && p.category === c));

export function placesSummary(places: Place[]): string {
  const want = places.filter((p) => p.status === 'want').length, been = places.length - want;
  if (places.length === 0) return 'Nothing saved yet.';
  return `${want} to go, ${been} been.`;
}

/** "Been today", "Been Tuesday 1 December". Null for a place you have not been, or when no day was kept. */
export function beenLine(p: Pick<Place, 'status' | 'visited_on'>, today: string): string | null {
  if (p.status !== 'been' || !p.visited_on) return null;
  const h = dayHeading(p.visited_on, today);
  return `Been ${h === 'Today' || h === 'Tomorrow' ? h.toLowerCase() : h}`;
}
