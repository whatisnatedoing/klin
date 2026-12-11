import { supabase } from '@/lib/supabase';
import { isCategory, type Category, type Idea, type Item } from './state';

const ITEM_COLS = 'id, author_id, title, description, category, target_on, date_idea_id, completed_at, completion_memory_id, created_at';
const tidy = (r: Item): Item => ({ ...r, category: isCategory(r.category) ? r.category : 'other' });

export async function fetchIdeas(): Promise<{ rows: Idea[]; error: unknown }> {
  const { data, error } = await supabase.from('date_ideas').select('id, title, description, category, long_distance_friendly').order('category').order('title');
  return { rows: (data ?? []) as Idea[], error };
}
export async function fetchItems(): Promise<{ rows: Item[]; error: unknown }> {
  const { data, error } = await supabase.from('bucket_list_items').select(ITEM_COLS).order('created_at', { ascending: false }).limit(500);
  return { rows: ((data ?? []) as Item[]).map(tidy), error };
}
export async function fetchItem(id: string): Promise<{ row: Item | null; error: unknown }> {
  const { data, error } = await supabase.from('bucket_list_items').select(ITEM_COLS).eq('id', id).maybeSingle();
  return { row: data ? tidy(data as Item) : null, error };
}

export type SaveItem = { id: string | null; relationshipId: string; userId: string; title: string; description: string; category: Category; target_on: string | null; date_idea_id?: string | null };
export async function saveItem(i: SaveItem): Promise<{ id: string | null; error: unknown }> {
  const description = i.description.trim() || null;
  if (i.id) {
    const { error } = await supabase.from('bucket_list_items').update({ title: i.title.trim(), description, category: i.category, target_on: i.target_on }).eq('id', i.id);
    return { id: i.id, error };
  }
  const { data, error } = await supabase.from('bucket_list_items')
    .insert({ relationship_id: i.relationshipId, author_id: i.userId, title: i.title.trim(), description, category: i.category, target_on: i.target_on, date_idea_id: i.date_idea_id ?? null }).select('id').single();
  return { id: (data as { id: string } | null)?.id ?? null, error };
}
export const setDone = (id: string, done: boolean) => supabase.from('bucket_list_items').update({ completed_at: done ? new Date().toISOString() : null }).eq('id', id);
export const setMemory = (id: string, memoryId: string | null) => supabase.from('bucket_list_items').update({ completion_memory_id: memoryId }).eq('id', id);
export const deleteItem = (id: string) => supabase.from('bucket_list_items').delete().eq('id', id);

export type MemoryLite = { id: string; title: string | null; happened_on: string };
export async function fetchMemoriesLite(): Promise<{ rows: MemoryLite[]; error: unknown }> {
  const { data, error } = await supabase.from('memories').select('id, title, happened_on').order('happened_on', { ascending: false }).limit(60);
  return { rows: (data ?? []) as MemoryLite[], error };
}
export async function fetchMemoryTitle(id: string): Promise<string | null> {
  const { data } = await supabase.from('memories').select('title').eq('id', id).maybeSingle();
  return (data as { title: string | null } | null)?.title ?? null;
}
