import { supabase } from '@/lib/supabase';
import { addDays, isMood, isShare, type Entry, type Share, type Shared } from './state';

const COLS = 'entry_on, mood_key, note, share_mood, share_note';

/** Your own check-ins, newest first. Only yours: the table has no way to read anyone else's. */
export async function fetchMine(userId: string, from: string): Promise<{ rows: Entry[]; error: unknown }> {
  const { data, error } = await supabase.from('mood_entries').select(COLS).eq('user_id', userId).gte('entry_on', from).order('entry_on', { ascending: false }).limit(130);
  return { rows: ((data ?? []) as Entry[]).filter((r) => isMood(r.mood_key)), error };
}

/** What your partner chose to show you. The database returns their note only for days they shared it. */
export async function fetchShared(relationshipId: string, today: string): Promise<{ rows: Shared[]; error: unknown }> {
  const { data, error } = await supabase.rpc('partner_moods', { p_relationship: relationshipId, p_from: addDays(today, -60) });
  return { rows: ((data ?? []) as Shared[]).filter((r) => isMood(r.mood_key)), error };
}

export type SaveInput = { relationshipId: string; userId: string; day: string; mood: string; note: string; share_mood: boolean; share_note: boolean; exists: boolean };

/** One check-in a day: the first save creates it, later ones reword it. */
export async function saveEntry(i: SaveInput) {
  const note = i.note.trim() || null;
  if (i.exists) return supabase.from('mood_entries').update({ mood_key: i.mood, note, share_mood: i.share_mood, share_note: i.share_note }).eq('user_id', i.userId).eq('entry_on', i.day);
  return supabase.from('mood_entries').insert({ relationship_id: i.relationshipId, user_id: i.userId, entry_on: i.day, mood_key: i.mood, note, share_mood: i.share_mood, share_note: i.share_note });
}

export async function removeEntry(userId: string, day: string) {
  return supabase.from('mood_entries').delete().eq('user_id', userId).eq('entry_on', day);
}

export async function fetchDefaultShare(userId: string): Promise<Share> {
  const { data } = await supabase.from('user_preferences').select('mood_share').eq('user_id', userId).maybeSingle();
  const v = (data as { mood_share?: unknown } | null)?.mood_share;
  return isShare(v) ? v : 'private';
}
export async function saveDefaultShare(userId: string, share: Share) {
  return supabase.from('user_preferences').update({ mood_share: share }).eq('user_id', userId);
}
