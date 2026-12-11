import { supabase } from '@/lib/supabase';
import { isPlaceCategory, type Place, type PlaceCategory, type PlaceStatus } from './state';

const COLS = 'id, author_id, name, address, note, category, status, visited_on, created_at';
const tidy = (r: Place): Place => ({ ...r, category: isPlaceCategory(r.category) ? r.category : 'other' });

export async function fetchPlaces(): Promise<{ rows: Place[]; error: unknown }> {
  const { data, error } = await supabase.from('places').select(COLS).order('created_at', { ascending: false }).limit(500);
  return { rows: ((data ?? []) as Place[]).map(tidy), error };
}
export async function fetchPlace(id: string): Promise<{ row: Place | null; error: unknown }> {
  const { data, error } = await supabase.from('places').select(COLS).eq('id', id).maybeSingle();
  return { row: data ? tidy(data as Place) : null, error };
}

export type SavePlace = { id: string | null; relationshipId: string; userId: string; name: string; address: string; note: string; category: PlaceCategory };
export async function savePlace(p: SavePlace): Promise<{ id: string | null; error: unknown }> {
  const address = p.address.trim() || null, note = p.note.trim() || null;
  if (p.id) {
    const { error } = await supabase.from('places').update({ name: p.name.trim(), address, note, category: p.category }).eq('id', p.id);
    return { id: p.id, error };
  }
  const { data, error } = await supabase.from('places').insert({ relationship_id: p.relationshipId, author_id: p.userId, name: p.name.trim(), address, note, category: p.category }).select('id').single();
  return { id: (data as { id: string } | null)?.id ?? null, error };
}
export const setStatus = (id: string, status: PlaceStatus, visitedOn: string | null) => supabase.from('places').update({ status, visited_on: status === 'been' ? visitedOn : null }).eq('id', id);
export const deletePlace = (id: string) => supabase.from('places').delete().eq('id', id);
