import { supabase } from '@/lib/supabase';
import { SEARCH_PAGE, type Hit } from './search';

/** One page of messages that contain the words, newest first. `before` is the time of the last one you already have. */
export async function searchMessages(relationshipId: string, query: string, before: string | null) {
  const { data, error } = await supabase.rpc('search_messages', { p_relationship: relationshipId, p_query: query, p_before: before, p_limit: SEARCH_PAGE });
  return { rows: (data ?? []) as Hit[], error };
}

/** A few messages either side of one, oldest first, the message itself included. */
export async function messageContext(messageId: string, span = 3) {
  const { data, error } = await supabase.rpc('message_context', { p_message: messageId, p_span: span });
  return { rows: (data ?? []) as Hit[], error };
}

/** How many of your partner's messages you have not read (up to 100). */
export async function fetchUnread(relationshipId: string) {
  const { data, error } = await supabase.rpc('chat_unread', { p_relationship: relationshipId });
  return { count: typeof data === 'number' ? data : 0, error };
}
