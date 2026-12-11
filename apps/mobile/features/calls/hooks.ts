import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { fetchCall, fetchCalls } from './api';
import { incomingFor, type CallRow } from './state';

/** Recent calls. A change to any call refreshes this and every single-call query. */
export function useCalls(relationshipId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!relationshipId) return;
    const channel = supabase.channel(`calls:${relationshipId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calls', filter: `relationship_id=eq.${relationshipId}` }, () => { void qc.invalidateQueries({ queryKey: ['calls'] }); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [qc, relationshipId]);
  return useQuery({ queryKey: ['calls', 'all'], enabled: !!relationshipId, queryFn: async () => { const { rows, error } = await fetchCalls(); if (error) throw error; return rows; } });
}

export function useCall(id: string | undefined, relationshipId: string | undefined) {
  useCalls(relationshipId);
  return useQuery({ queryKey: ['calls', 'one', id], enabled: !!id && !!relationshipId, queryFn: async () => { const { row, error } = await fetchCall(id!); if (error) throw error; return row; } });
}

/** A clock that ticks once a second while `on`, so ringing times out and talk time counts up without anything else changing. */
export function useNow(on: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

/** The call ringing for you, if the app is open. Used to bring the incoming screen up on its own. */
export function useIncoming(relationshipId: string | undefined, meId: string | undefined): CallRow | null {
  const q = useCalls(relationshipId);
  const rows = q.data;
  const [now, setNow] = useState(() => Date.now());
  const ringing = !!rows && !!meId && incomingFor(rows, meId, now) !== null;
  useEffect(() => { setNow(Date.now()); }, [rows]);
  useEffect(() => {
    if (!ringing) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ringing]);
  return rows && meId ? incomingFor(rows, meId, now) : null;
}
