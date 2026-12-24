import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { MEMORY_MAX_PHOTOS, type MemoryRow } from '@klin/types';
import { supabase } from '@/lib/supabase';
import { uuidv4 } from '@/lib/uuid';
import { checkPicked, videoMime, type Picked, type Problem } from '../chat/media';
import { uploadMedia } from '../chat/upload';
import { filesOf, fitWithin, photoPaths } from './list';

export const PAGE = 12;
export const FULL_SIDE = 1600;
export const THUMB_SIDE = 480;
const BUCKET = 'memories';
export const COLS = 'id, relationship_id, author_id, title, caption, happened_on, place_name, created_at, updated_at, memory_media ( id, position, storage_path, thumb_path, width, height, kind, duration_ms ), memory_favourites ( user_id )';

/** One page of memories, newest first. With favouritesOnly, only those you have hearted (all hearts still come back for the count). */
export async function fetchMemoriesPage(page: number, opts: { favouritesOnly: boolean; meId: string }) {
  let q = supabase.from('memories').select(opts.favouritesOnly ? `${COLS}, mine:memory_favourites!inner ( user_id )` : COLS)
    .order('happened_on', { ascending: false }).order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
  if (opts.favouritesOnly) q = q.eq('mine.user_id', opts.meId);
  const { data, error } = await q;
  return { rows: (data ?? []) as unknown as MemoryRow[], hasMore: (data ?? []).length === PAGE, error };
}

/** Memories whose title, words or place contain the text, newest first. The database rules still decide whose they are. */
export async function searchMemories(relationshipId: string, term: string) {
  const like = `"%${term}%"`;
  const { data, error } = await supabase.from('memories').select(COLS).eq('relationship_id', relationshipId)
    .or(`title.ilike.${like},caption.ilike.${like},place_name.ilike.${like}`)
    .order('happened_on', { ascending: false }).order('created_at', { ascending: false }).limit(40);
  return { rows: (data ?? []) as unknown as MemoryRow[], error };
}

/** The newest memory, for Home. Same order as the vault: the day it happened, then when it was saved. */
export async function fetchLatestMemory() {
  const { data, error } = await supabase.from('memories').select(COLS)
    .order('happened_on', { ascending: false }).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return { row: (data as unknown as MemoryRow | null) ?? null, error };
}

export async function fetchMemory(id: string) {
  const { data, error } = await supabase.from('memories').select(COLS).eq('id', id).maybeSingle();
  return { row: (data as unknown as MemoryRow | null) ?? null, error };
}

/** Short-lived links for private photos, fetched in one call. Storage rules decide who may ask. */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls([...new Set(paths)], 3600);
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const d of data) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

export type PickedPhoto = { uri: string; width: number; height: number };

/** Opens the photo library for up to `limit` more photos. The system picker needs no permission and shows only what is chosen. */
export async function pickPhotos(limit: number): Promise<PickedPhoto[]> {
  if (limit <= 0) return [];
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: Math.min(limit, MEMORY_MAX_PHOTOS), quality: 1, exif: false });
  if (r.canceled) return [];
  return r.assets.slice(0, limit).map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

/**
 * Opens the library for up to `limit` more photos and videos. Files that cannot be used (a video over a minute, a file over 50 MB) are left out
 * and named in `skipped`, so the rest still go in. The system picker needs no permission and shows only what is chosen.
 */
export async function pickMedia(limit: number): Promise<{ picked: Picked[]; skipped: Problem[] }> {
  if (limit <= 0) return { picked: [], skipped: [] };
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: Math.min(limit, MEMORY_MAX_PHOTOS), quality: 1, exif: false });
  if (r.canceled) return { picked: [], skipped: [] };
  const picked: Picked[] = [], skipped: Problem[] = [];
  for (const a of r.assets.slice(0, limit)) {
    const kind = a.type === 'video' ? 'video' : 'image';
    const item: Picked = { kind, uri: a.uri, width: a.width, height: a.height, durationMs: kind === 'video' ? a.duration ?? null : null, mime: kind === 'video' ? videoMime(a.mimeType, a.uri) : 'image/jpeg', sizeBytes: a.fileSize ?? null };
    const problem = checkPicked(item);
    if (problem) skipped.push(problem); else picked.push(item);
  }
  return { picked, skipped };
}

/** A photo is shrunk and uploaded here; a video is uploaded as it is with a still from its first frame. Both go into the person's own folder in the space. */
export async function uploadItem(relationshipId: string, userId: string, p: Picked): Promise<UploadedPhoto> {
  if (p.kind === 'image') return uploadPhoto(relationshipId, userId, p);
  const m = await uploadMedia(relationshipId, userId, uuidv4(), p, BUCKET);
  return { storage_path: m.storage_path, thumb_path: m.thumb_path as string, mime_type: m.mime_type, size_bytes: m.size_bytes, width: m.width ?? 0, height: m.height ?? 0, kind: 'video', duration_ms: m.duration_ms };
}

export type UploadedPhoto = { storage_path: string; thumb_path: string; mime_type: string; size_bytes: number; width: number; height: number; kind: 'image' | 'video'; duration_ms: number | null };

async function shrinkAndRead(uri: string, w: number, h: number, side: number) {
  const fit = fitWithin(w, h, side);
  const ref = await ImageManipulator.manipulate(uri).resize(fit).renderAsync();          // re-encoding also drops location and camera details
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  const bytes = await (await fetch(out.uri)).arrayBuffer();
  return { bytes, width: out.width, height: out.height };
}

/** Shrinks one photo to a full size and a thumbnail and uploads both into the person's own folder. Removes the first file if the second fails. */
export async function uploadPhoto(relationshipId: string, userId: string, p: PickedPhoto): Promise<UploadedPhoto> {
  const paths = photoPaths(relationshipId, userId, uuidv4());
  const full = await shrinkAndRead(p.uri, p.width, p.height, FULL_SIDE);
  const thumb = await shrinkAndRead(p.uri, p.width, p.height, THUMB_SIDE);
  const up1 = await supabase.storage.from(BUCKET).upload(paths.full, full.bytes, { contentType: 'image/jpeg', upsert: false });
  if (up1.error) throw up1.error;
  const up2 = await supabase.storage.from(BUCKET).upload(paths.thumb, thumb.bytes, { contentType: 'image/jpeg', upsert: false });
  if (up2.error) { await supabase.storage.from(BUCKET).remove([paths.full]); throw up2.error; }
  return { storage_path: paths.full, thumb_path: paths.thumb, mime_type: 'image/jpeg', size_bytes: full.bytes.byteLength, width: full.width, height: full.height, kind: 'image', duration_ms: null };
}

export async function removeFiles(paths: string[]) {
  if (paths.length === 0) return { error: null };
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  return { error };
}

/** Saves the memory and its photo records in one step. The id makes a retry safe: saving the same id twice is refused, which the caller treats as "already saved". */
export async function saveMemory(m: { id: string; title: string | null; caption: string | null; happenedOn: string; place: string | null; media: UploadedPhoto[] }) {
  const { error } = await supabase.rpc('create_memory', {
    p_id: m.id, p_title: m.title, p_caption: m.caption, p_happened_on: m.happenedOn, p_place_name: m.place, p_media: m.media,
  });
  const duplicate = (error as { code?: string } | null)?.code === '23505';
  return { error: duplicate ? null : error };
}

export async function updateMemory(id: string, v: { title: string | null; caption: string | null; happenedOn: string; place: string | null }) {
  const { error } = await supabase.from('memories').update({ title: v.title, caption: v.caption, happened_on: v.happenedOn, place_name: v.place }).eq('id', id);
  return { error };
}

/** Files first, then the memory: if a file cannot be removed the memory stays and nothing is left pointing at nothing. */
export async function deleteMemory(m: MemoryRow) {
  const files = await removeFiles(filesOf(m));
  if (files.error) return { error: files.error };
  const { error } = await supabase.from('memories').delete().eq('id', m.id);
  return { error };
}

export async function setFavourite(memoryId: string, relationshipId: string, userId: string, on: boolean) {
  if (on) {
    const { error } = await supabase.from('memory_favourites').insert({ memory_id: memoryId, relationship_id: relationshipId, user_id: userId });
    return { error: (error as { code?: string } | null)?.code === '23505' ? null : error };
  }
  const { error } = await supabase.from('memory_favourites').delete().eq('memory_id', memoryId).eq('user_id', userId);
  return { error };
}
