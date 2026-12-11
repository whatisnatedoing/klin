import { supabase } from '@/lib/supabase';
import type { Song } from './state';

const COLS = 'id, author_id, title, artist, link, note, ours, created_at';

export async function fetchSongs(): Promise<{ rows: Song[]; error: unknown }> {
  const { data, error } = await supabase.from('songs').select(COLS).order('created_at', { ascending: false }).limit(500);
  return { rows: (data ?? []) as Song[], error };
}
export async function fetchSong(id: string): Promise<{ row: Song | null; error: unknown }> {
  const { data, error } = await supabase.from('songs').select(COLS).eq('id', id).maybeSingle();
  return { row: (data as Song | null) ?? null, error };
}
export type SaveSong = { id: string | null; relationshipId: string; userId: string; title: string; artist: string; link: string; note: string };
export async function saveSong(s: SaveSong): Promise<{ id: string | null; error: unknown }> {
  const artist = s.artist.trim() || null, link = s.link.trim() || null, note = s.note.trim() || null;
  if (s.id) {
    const { error } = await supabase.from('songs').update({ title: s.title.trim(), artist, link, note }).eq('id', s.id);
    return { id: s.id, error };
  }
  const { data, error } = await supabase.from('songs').insert({ relationship_id: s.relationshipId, author_id: s.userId, title: s.title.trim(), artist, link, note }).select('id').single();
  return { id: (data as { id: string } | null)?.id ?? null, error };
}
export const setOurs = (id: string, ours: boolean) => supabase.rpc('set_song_ours', { p_song: id, p_ours: ours });
export const deleteSong = (id: string) => supabase.from('songs').delete().eq('id', id);
