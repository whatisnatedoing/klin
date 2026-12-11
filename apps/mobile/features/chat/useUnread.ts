import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { fetchUnread } from './searchApi';

/** How many messages from your partner you have not read, kept fresh by a live connection and when the app returns. Null while unknown. */
export function useUnread(relationshipId: string | null): number | null {
  const qc = useQueryClient();
  const key = ['chat', 'unread', relationshipId];
  const q = useQuery({
    queryKey: key, enabled: !!relationshipId, staleTime: 30_000,
    queryFn: async () => { const { count, error } = await fetchUnread(relationshipId!); if (error) throw error; return count; },
  });
  useEffect(() => {
    if (!relationshipId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void qc.invalidateQueries({ queryKey: ['chat', 'unread', relationshipId] }); }, 300);
    };
    // New messages arrive, and your own read marker moves when you open the chat. Row-level security applies to both.
    const channel = supabase.channel(`unread:${relationshipId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `relationship_id=eq.${relationshipId}` }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `relationship_id=eq.${relationshipId}` }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversation_members', filter: `relationship_id=eq.${relationshipId}` }, refresh)
      .subscribe();
    return () => { if (timer) clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [qc, relationshipId]);
  return q.data ?? null;
}
