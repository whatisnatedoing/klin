import type { MemoryRow } from '@klin/types';
import { supabase } from '@/lib/supabase';
import { uuidv4 } from '@/lib/uuid';
import { COLS } from '../memories/api';
import type { Album } from './state';

const ALBUM_COLS = 'id, relationship_id, author_id, title, created_at, album_memories ( memory_id )';

export async function fetchAlbums() {
  const { data, error } = await supabase.from('albums').select(ALBUM_COLS).order('created_at', { ascending: false });
  return { rows: (data ?? []) as unknown as Album[], error };
}

export async function createAlbum(a: { relationshipId: string; userId: string; title: string }) {
  const id = uuidv4();
  const { error } = await supabase.from('albums').insert({ id, relationship_id: a.relationshipId, author_id: a.userId, title: a.title.trim() });
  return { id, error };
}
export const renameAlbum = (id: string, title: string) => supabase.from('albums').update({ title: title.trim() }).eq('id', id);
export const deleteAlbum = (id: string) => supabase.from('albums').delete().eq('id', id);

export const addToAlbum = (a: { albumId: string; memoryId: string; relationshipId: string; userId: string }) =>
  supabase.from('album_memories').insert({ album_id: a.albumId, memory_id: a.memoryId, relationship_id: a.relationshipId, added_by: a.userId });
export const removeFromAlbum = (albumId: string, memoryId: string) => supabase.from('album_memories').delete().eq('album_id', albumId).eq('memory_id', memoryId);

/** The memories in one album, newest first, in the same shape the vault uses. */
export async function fetchAlbumMemories(ids: string[]) {
  if (ids.length === 0) return { rows: [] as MemoryRow[], error: null };
  const { data, error } = await supabase.from('memories').select(COLS).in('id', ids)
    .order('happened_on', { ascending: false }).order('created_at', { ascending: false });
  return { rows: (data ?? []) as unknown as MemoryRow[], error };
}

export type MemoryLite = { id: string; title: string | null; caption: string | null; happened_on: string };
/** Every memory, in short, for choosing what goes in an album. */
export async function fetchPickable() {
  const { data, error } = await supabase.from('memories').select('id, title, caption, happened_on')
    .order('happened_on', { ascending: false }).order('created_at', { ascending: false }).limit(200);
  return { rows: (data ?? []) as MemoryLite[], error };
}
