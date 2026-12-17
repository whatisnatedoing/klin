import { supabase } from '@/lib/supabase';
import type { Kind, Provider } from './parse';

export type PlaylistRow = { id: string; added_by: string | null; provider: Provider; kind: Kind; url: string; title: string | null; created_at: string };

export async function fetchPlaylists(): Promise<{ rows: PlaylistRow[]; error: unknown }> {
  const { data, error } = await supabase.from('playlist_links').select('id, added_by, provider, kind, url, title, created_at').order('created_at', { ascending: false }).limit(50);
  return { rows: (data ?? []) as PlaylistRow[], error };
}
/** The database checks the link again and works out the provider; who added it is whoever is signed in. */
export const addPlaylist = (relationshipId: string, url: string, title: string) =>
  supabase.rpc('add_playlist_link', { p_relationship: relationshipId, p_url: url, p_title: title.trim() === '' ? null : title.trim() });
export const removePlaylist = (id: string) => supabase.rpc('remove_playlist_link', { p_id: id });
