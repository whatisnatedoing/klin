import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { deleteSurprise, fetchSurprises, scheduleSurprise } from './api';

const POLL_MS = 60_000;

/** Surprises arrive by the clock, so the list is checked every minute while it is on screen, and when it comes back into view. */
export function useSurprises(enabled: boolean) {
  const q = useQuery({ queryKey: ['surprises'], enabled, refetchInterval: POLL_MS, queryFn: async () => { const { rows, error } = await fetchSurprises(); if (error) throw error; return rows; } });
  useFocusEffect(useCallback(() => { if (enabled && !q.isPending) void q.refetch(); }, [enabled, q.isPending, q.refetch]));
  return q;
}

export function useSurpriseActions() {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['surprises'] }); };
  return {
    schedule: useMutation({
      mutationFn: async (a: { relationshipId: string; forMe: boolean; body: string; at: Date }) => { const { error } = await scheduleSurprise(a.relationshipId, a.forMe, a.body, a.at); if (error) throw error; },
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: async (id: string) => { const { error } = await deleteSurprise(id); if (error) throw error; }, onSuccess: done }),
  };
}
