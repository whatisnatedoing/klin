import { supabase } from '@/lib/supabase';

/** Ids of memories kept on this day of the year, in earlier years. */
export async function fetchOnThisDay(relationshipId: string, on: string) {
  const { data, error } = await supabase.rpc('memories_on_day', { p_relationship: relationshipId, p_on: on });
  return { ids: ((data ?? []) as { id: string }[]).map((r) => r.id), error };
}
