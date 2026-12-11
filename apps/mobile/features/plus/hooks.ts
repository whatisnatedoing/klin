import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchLimits, fetchMyPlan } from './api';
import { identify } from './purchases';

export function useMyPlan(relationshipId: string | undefined) {
  const qc = useQueryClient();
  // Your partner may have bought or cancelled while the app was in the background, so look again whenever it comes back.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void qc.invalidateQueries({ queryKey: ['plan'] }); });
    return () => sub.remove();
  }, [qc]);
  return useQuery({ queryKey: ['plan', relationshipId], enabled: !!relationshipId, staleTime: 30_000, queryFn: async () => { const { plan, error } = await fetchMyPlan(relationshipId!); if (error) throw error; return plan; } });
}

export function useLimits() {
  return useQuery({ queryKey: ['plan', 'limits'], staleTime: 10 * 60_000, queryFn: async () => { const { rows, error } = await fetchLimits(); if (error) throw error; return rows; } });
}

/** Keeps RevenueCat's idea of who you are the same as ours: signed in as you, signed out as nobody. */
export function useStoreIdentity(userId: string | undefined) {
  useEffect(() => { void identify(userId ?? null); }, [userId]);
}
