import { supabase } from '@/lib/supabase';
import type { Surprise } from './state';

/** Everything you can read: what you wrote, and what has arrived for you. The database decides which; nothing is filtered here. */
export async function fetchSurprises(): Promise<{ rows: Surprise[]; error: unknown }> {
  const { data, error } = await supabase.from('surprises').select('id, author_id, recipient_id, body, deliver_at, created_at').order('deliver_at', { ascending: false }).limit(300);
  return { rows: (data ?? []) as Surprise[], error };
}
/** forMe makes a reminder for yourself; otherwise it is a note for your partner. The database clock decides what counts as "later". */
export const scheduleSurprise = (relationshipId: string, forMe: boolean, body: string, at: Date) =>
  supabase.rpc('schedule_surprise', { p_relationship: relationshipId, p_for_me: forMe, p_body: body.trim(), p_at: at.toISOString() });
export const deleteSurprise = (id: string) => supabase.from('surprises').delete().eq('id', id);
