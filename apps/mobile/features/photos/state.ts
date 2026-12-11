// Photos on a diary entry or a bucket list item: up to four, each in the first free place. Pure rules; the phone-side work is in api.ts.
import { fitWithin } from '../memories/list';

export const PHOTO_LIMIT = 4;
export const PHOTO_SIDE = 1600;

export type PhotoKind = 'diary' | 'bucket';

/** Where each kind keeps its rows and files. The diary is personal ({you}/file); the bucket list is shared ({space}/{you}/file). */
export const PHOTO_PLACES = {
  diary: { table: 'diary_media', parent: 'entry_id', owner: 'author_id', bucket: 'diary-media' },
  bucket: { table: 'bucket_item_media', parent: 'item_id', owner: 'uploader_id', bucket: 'plan-media' },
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
