import { supabase } from '@/lib/supabase';
import { isVisibility, type DiaryComment, type DiaryEntry, type Visibility } from './state';

const COLS = 'id, author_id, visibility, title, body, entry_on, favourite, created_at';
const ok = (r: DiaryEntry) => isVisibility(r.visibility);

/** Everything you can read: your own entries, and the shared ones from either of you. The database decides which; nothing is filtered here. */
export async function fetchEntries(): Promise<{ rows: DiaryEntry[]; error: unknown }> {
  const { data, error } = await supabase.from('diary_entries').select(COLS).order('entry_on', { ascending: false }).order('created_at', { ascending: false }).limit(600);
  return { rows: ((data ?? []) as DiaryEntry[]).filter(ok), error };
}

export async function fetchEntry(id: string): Promise<{ row: DiaryEntry | null; error: unknown }> {
  const { data, error } = await supabase.from('diary_entries').select(COLS).eq('id', id).maybeSingle();
  return { row: data && ok(data as DiaryEntry) ? (data as DiaryEntry) : null, error };
}

export type SaveEntry = { id: string | null; relationshipId: string; userId: string; title: string; body: string; day: string; visibility: Visibility };
export async function saveEntry(i: SaveEntry): Promise<{ id: string | null; error: unknown }> {
  const title = i.title.trim() || null;
  if (i.id) {
    const { error } = await supabase.from('diary_entries').update({ title, body: i.body.trim(), entry_on: i.day, visibility: i.visibility }).eq('id', i.id);
    return { id: i.id, error };
  }
  const { data, error } = await supabase.from('diary_entries')
    .insert({ relationship_id: i.relationshipId, author_id: i.userId, title, body: i.body.trim(), entry_on: i.day, visibility: i.visibility }).select('id').single();
  return { id: (data as { id: string } | null)?.id ?? null, error };
}

export const setFavourite = (id: string, favourite: boolean) => supabase.from('diary_entries').update({ favourite }).eq('id', id);
export const setVisibility = (id: string, visibility: Visibility) => supabase.from('diary_entries').update({ visibility }).eq('id', id);
export const deleteEntry = (id: string) => supabase.from('diary_entries').delete().eq('id', id);

export async function search(relationshipId: string, q: string): Promise<{ rows: DiaryEntry[]; error: unknown }> {
  const { data, error } = await supabase.rpc('search_diary', { p_relationship: relationshipId, p_query: q });
  return { rows: ((data ?? []) as Omit<DiaryEntry, 'created_at'>[]).map((r) => ({ ...r, created_at: '' })).filter(ok), error };
}

export async function fetchComments(entryId: string): Promise<{ rows: DiaryComment[]; error: unknown }> {
  const { data, error } = await supabase.from('diary_comments').select('id, author_id, body, created_at').eq('entry_id', entryId).order('created_at', { ascending: true });
  return { rows: (data ?? []) as DiaryComment[], error };
}
export const addComment = (i: { entryId: string; relationshipId: string; userId: string; body: string }) =>
  supabase.from('diary_comments').insert({ entry_id: i.entryId, relationship_id: i.relationshipId, author_id: i.userId, body: i.body.trim() });
export const deleteComment = (id: string) => supabase.from('diary_comments').delete().eq('id', id);
