import { supabase } from '@/lib/supabase';

/** The day the couple got together, or null to clear it. Either partner can change it; row level security checks they belong to the space. */
export function setTogetherSince(spaceId: string, isoDate: string | null) {
  return supabase.from('relationships').update({ started_on: isoDate }).eq('id', spaceId).select('id, started_on').maybeSingle();
}

/** The newest message that still exists, for Home. Row level security means only this couple's rows can come back. */
export async function fetchLastMessage(relationshipId: string) {
  const { data, error } = await supabase.from('messages').select('id, sender_id, body, created_at')
    .eq('relationship_id', relationshipId).is('deleted_at', null).not('body', 'is', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  return { row: (data as { id: string; sender_id: string | null; body: string | null; created_at: string } | null) ?? null, error };
}

/** Turns long-distance mode on or off for the space. Either partner can; row level security checks they belong to it. */
export function setLongDistance(spaceId: string, on: boolean) {
  return supabase.from('relationships').update({ long_distance_mode: on }).eq('id', spaceId).select('id, long_distance_mode').maybeSingle();
}
