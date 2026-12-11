import { supabase } from '@/lib/supabase';

/** The id makes a retry safe: sending the same thank-you twice stores it once. */
export async function sendThanks(id: string, relationshipId: string, body: string) {
  const { error } = await supabase.rpc('send_appreciation', { p_id: id, p_relationship: relationshipId, p_body: body });
  return { error };
}
