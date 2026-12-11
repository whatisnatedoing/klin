import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { fetchEvent, fetchEvents } from './api';

/** One live subscription for the whole calendar, mounted once by the tab bar. A change by either of you refreshes whatever is on screen. Postgres Changes respect row level security, so a private event of your partner never arrives. */
export function useCalendarLive(relationshipId: string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!relationshipId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void qc.invalidateQueries({ queryKey: ['events', relationshipId] }); void qc.invalidateQueries({ queryKey: ['event'] }); }, 400);
    };
    const channel = supabase.channel(`calendar:${relationshipId}`);
    for (const table of ['calendar_events', 'event_responses']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `relationship_id=eq.${relationshipId}` }, refresh);
    }
    channel.subscribe();
    return () => { if (timer) clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [qc, relationshipId]);
}

export function useEvents(relationshipId: string, from: string, to: string) {
  return useQuery({
    queryKey: ['events', relationshipId, from, to],
    queryFn: async () => { const { rows, error } = await fetchEvents(from, to); if (error) throw error; return rows; },
    staleTime: 60_000,
  });
}

export function useEvent(id: string) {
  return useQuery({
    queryKey: ['event', id],
    queryFn: async () => { const { row, error } = await fetchEvent(id); if (error) throw error; return row; },
    staleTime: 60_000,
  });
}
