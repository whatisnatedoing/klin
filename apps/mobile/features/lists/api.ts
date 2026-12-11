import { supabase } from '@/lib/supabase';
import type { ListItem, ListRow } from './state';

const ITEM_COLS = 'id, list_id, author_id, body, checked_at, checked_by, created_at';

export async function fetchLists(): Promise<{ rows: ListRow[]; error: unknown }> {
  const { data, error } = await supabase.from('shared_lists').select('id, author_id, title, created_at').order('created_at', { ascending: false }).limit(100);
  return { rows: (data ?? []) as ListRow[], error };
}
/** Only the two columns the summary needs, for every list at once. */
export async function fetchCounts(): Promise<{ rows: { list_id: string; checked_at: string | null }[]; error: unknown }> {
  const { data, error } = await supabase.from('shared_list_items').select('list_id, checked_at').limit(5000);
  return { rows: (data ?? []) as { list_id: string; checked_at: string | null }[], error };
}
export async function fetchListItems(listId: string): Promise<{ rows: ListItem[]; error: unknown }> {
  const { data, error } = await supabase.from('shared_list_items').select(ITEM_COLS).eq('list_id', listId).order('created_at', { ascending: true }).limit(400);
  return { rows: (data ?? []) as ListItem[], error };
}

export async function createList(relationshipId: string, userId: string, title: string): Promise<{ id: string | null; error: unknown }> {
  const { data, error } = await supabase.from('shared_lists').insert({ relationship_id: relationshipId, author_id: userId, title: title.trim() }).select('id').single();
  return { id: (data as { id: string } | null)?.id ?? null, error };
}
export const renameList = (id: string, title: string) => supabase.from('shared_lists').update({ title: title.trim() }).eq('id', id);
export const deleteList = (id: string) => supabase.from('shared_lists').delete().eq('id', id);

export const addItems = (listId: string, relationshipId: string, userId: string, bodies: string[]) =>
  supabase.from('shared_list_items').insert(bodies.map((body) => ({ list_id: listId, relationship_id: relationshipId, author_id: userId, body })));
export const setTicked = (id: string, ticked: boolean) => supabase.from('shared_list_items').update({ checked_at: ticked ? new Date().toISOString() : null }).eq('id', id);
export const editItem = (id: string, body: string) => supabase.from('shared_list_items').update({ body: body.trim() }).eq('id', id);
export const deleteItem = (id: string) => supabase.from('shared_list_items').delete().eq('id', id);
export const clearTicked = (listId: string) => supabase.from('shared_list_items').delete().eq('list_id', listId).not('checked_at', 'is', null);
