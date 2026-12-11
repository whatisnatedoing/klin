import { supabase } from '@/lib/supabase';
import type { Recap } from './state';

export async function fetchRecap(relationshipId: string, from: string, to: string) {
  const { data, error } = await supabase.rpc('recap', { p_relationship: relationshipId, p_from: from, p_to: to });
  const row = Array.isArray(data) ? (data[0] as Recap | undefined) : (data as Recap | null);
  return { row: row ?? null, error };
}
