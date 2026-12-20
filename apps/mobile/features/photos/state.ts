// Photos on a diary entry, a bucket list item or a letter: up to four, each in the first free place. Pure rules; the phone-side work is in api.ts.
import { fitWithin } from '../memories/list';

export const PHOTO_LIMIT = 4;
export const PHOTO_SIDE = 1600;

export type PhotoKind = 'diary' | 'bucket' | 'letter';

/** Where each kind keeps its rows and files. The diary is personal ({you}/file); the bucket list and letters use {space}/{you}/file (a letter's recipient may open a file only once its letter has arrived). */
export const PHOTO_PLACES = {
  diary: { table: 'diary_media', parent: 'entry_id', owner: 'author_id', bucket: 'diary-media' },
  bucket: { table: 'bucket_item_media', parent: 'item_id', owner: 'uploader_id', bucket: 'plan-media' },
  letter: { table: 'letter_media', parent: 'letter_id', owner: 'author_id', bucket: 'letter-media' },
} as const;

export function photoPath(kind: PhotoKind, relationshipId: string, userId: string, fileId: string): string {
  return kind === 'diary' ? `${userId}/${fileId}.jpg` : `${relationshipId}/${userId}/${fileId}.jpg`;
}

/** The first free places, in order, for `count` new photos. Fewer come back when the item is nearly full. */
export function freePositions(taken: readonly number[], count: number): number[] {
  const used = new Set(taken);
  const out: number[] = [];
  for (let p = 0; p < PHOTO_LIMIT && out.length < count; p++) if (!used.has(p)) out.push(p);
  return out;
}

/** How many more photos fit. */
export function room(have: number): number {
  return Math.max(0, PHOTO_LIMIT - have);
}

/** The size to shrink a photo to, never larger than it is. */
export function shrunk(width: number, height: number): { width: number; height: number } {
  return fitWithin(width, height, PHOTO_SIDE);
}

/** Whether the person can take this photo off: their own, and only while the space is writable. */
export function canRemovePhoto(ownerId: string | null | undefined, meId: string | undefined, writable: boolean): boolean {
  return writable && !!meId && ownerId === meId;
}

/** A line under the strip, only when it has something to say. */
export function photoHint(have: number, canAdd: boolean): string | null {
  if (!canAdd) return null;
  return have >= PHOTO_LIMIT ? 'That is the most it can hold. Remove one to add another.' : null;
}

// Photos picked on a write screen before the entry or letter exists --------------------------------------------------------------------------------
/** How many more can be picked, counting those already saved and those waiting to be uploaded. */
export function pendingRoom(saved: number, waiting: number): number {
  return room(saved + waiting);
}

/** Adds newly picked photos to the waiting ones, never past what fits. */
export function addWaiting<T>(waiting: readonly T[], picked: readonly T[], saved: number): T[] {
  return [...waiting, ...picked].slice(0, Math.max(0, PHOTO_LIMIT - saved));
}

/** The photos still waiting after an upload that stopped at the first problem and said how many went in. */
export function stillWaiting<T>(waiting: readonly T[], added: number): T[] {
  return waiting.slice(Math.max(0, added));
}

const THING = { diary: 'entry', bucket: 'item', letter: 'letter' } as const;
const plural = (n: number) => (n === 1 ? 'photo' : 'photos');

/** What to say when the words are saved but some photos did not go in. Null when everything went in. */
export function uploadNotice(kind: PhotoKind, total: number, added: number): string | null {
  const left = total - added;
  if (total <= 0 || left <= 0) return null;
  const saved = `Your ${THING[kind]} is saved`;
  if (added === 0) return `${saved}, but ${left === 1 ? 'the photo' : `the ${left} photos`} could not be added. Check your connection and try again.`;
  return `${saved}. ${added} ${plural(added)} went in, but ${left} could not be added. Check your connection and try again.`;
}

/** Whether a letter's photos are shown: the author always, the recipient only once it has arrived (the database enforces the same rule). */
export function showsLetterPhotos(mine: boolean, kind: 'draft' | 'scheduled' | 'delivered' | null): boolean {
  return kind !== null && (mine || kind === 'delivered');
}
