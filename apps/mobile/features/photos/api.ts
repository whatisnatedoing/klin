import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase } from '@/lib/supabase';
import { uuidv4 } from '@/lib/uuid';
import { pickPhotos, type PickedPhoto } from '../memories/api';
import { freePositions, PHOTO_PLACES, photoPath, room, shrunk, type PhotoKind } from './state';

export type PhotoRow = { id: string; position: number; storage_path: string; width: number | null; height: number | null; owner_id: string };

export { pickPhotos, type PickedPhoto };

export async function fetchPhotos(kind: PhotoKind, parentId: string) {
  const p = PHOTO_PLACES[kind];
  const { data, error } = await supabase.from(p.table).select(`id, position, storage_path, width, height, ${p.owner}`).eq(p.parent, parentId).order('position');
  const rows = ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => ({
    id: r.id as string, position: r.position as number, storage_path: r.storage_path as string,
    width: (r.width as number | null) ?? null, height: (r.height as number | null) ?? null, owner_id: r[p.owner] as string,
  })) satisfies PhotoRow[];
  return { rows, error };
}

export async function signedPhotoUrls(kind: PhotoKind, paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage.from(PHOTO_PLACES[kind].bucket).createSignedUrls(paths, 3600);
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const d of data) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

/** Shrinks to at most 1600 px and re-encodes as JPEG, which also drops location and camera details. */
async function prepare(p: PickedPhoto) {
  const ref = await ImageManipulator.manipulate(p.uri).resize(shrunk(p.width, p.height)).renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  const bytes = await (await fetch(out.uri)).arrayBuffer();
  return { bytes, width: out.width, height: out.height };
}

/**
 * Adds the chosen photos in the first free places. Each is uploaded, then its row is written; if the row is refused the file goes again,
 * so nothing is left behind. Stops at the first problem and says how many went in.
 */
export async function addPhotos(kind: PhotoKind, a: { parentId: string; relationshipId: string; userId: string; taken: number[]; picked: PickedPhoto[] }) {
  const p = PHOTO_PLACES[kind];
  const places = freePositions(a.taken, Math.min(a.picked.length, room(a.taken.length)));
  let added = 0;
  for (let i = 0; i < places.length; i++) {
    const path = photoPath(kind, a.relationshipId, a.userId, uuidv4());
    try {
      const f = await prepare(a.picked[i]!);
      const up = await supabase.storage.from(p.bucket).upload(path, f.bytes, { contentType: 'image/jpeg', upsert: false });
      if (up.error) return { added, error: up.error as { message?: string } };
      const { error } = await supabase.from(p.table).insert({
        [p.parent]: a.parentId, relationship_id: a.relationshipId, [p.owner]: a.userId, position: places[i], storage_path: path,
        mime_type: 'image/jpeg', size_bytes: f.bytes.byteLength, width: f.width, height: f.height,
      });
      if (error) { await supabase.storage.from(p.bucket).remove([path]); return { added, error: error as { message?: string } }; }
      added++;
    } catch (e) { return { added, error: e as { message?: string } }; }
  }
  return { added, error: null };
}

/** The row first, then the file: if the file cannot be removed it is merely unused, never a row pointing at nothing. */
export async function removePhoto(kind: PhotoKind, row: PhotoRow) {
  const p = PHOTO_PLACES[kind];
  const { error } = await supabase.from(p.table).delete().eq('id', row.id);
  if (error) return { error };
  await supabase.storage.from(p.bucket).remove([row.storage_path]);
  return { error: null };
}

/** Before an entry or an item is deleted: the files go (the rows follow the parent). */
export async function removeAllPhotos(kind: PhotoKind, parentId: string) {
  const { rows } = await fetchPhotos(kind, parentId);
  if (rows.length) await supabase.storage.from(PHOTO_PLACES[kind].bucket).remove(rows.map((r) => r.storage_path));
}
