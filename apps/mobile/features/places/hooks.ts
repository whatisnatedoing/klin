import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { deletePlace, fetchPlace, fetchPlaces, savePlace, setStatus } from './api';
import type { Place } from './state';

export function usePlaces(enabled: boolean) {
  const q = useQuery({ queryKey: ['places', 'all'], enabled, queryFn: async () => { const { rows, error } = await fetchPlaces(); if (error) throw error; return rows; } });
  useFocusEffect(useCallback(() => { if (enabled && !q.isPending) void q.refetch(); }, [enabled, q.isPending, q.refetch]));
  return q;
}
export function usePlace(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['places', 'one', id], enabled: !!id, staleTime: 0,
    queryFn: async () => { const { row, error } = await fetchPlace(id as string); if (error) throw error; return row; },
    initialData: () => qc.getQueryData<Place[]>(['places', 'all'])?.find((p) => p.id === id),
  });
}
export function useSavePlace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: Parameters<typeof savePlace>[0]) => { const r = await savePlace(p); if (r.error) throw r.error; return r.id; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['places'] }); },
  });
}
export function usePlaceActions() {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['places'] }); };
  return {
    status: useMutation({ mutationFn: async (a: { id: string; status: 'want' | 'been'; visitedOn: string | null }) => { const { error } = await setStatus(a.id, a.status, a.visitedOn); if (error) throw error; }, onSuccess: done }),
    remove: useMutation({ mutationFn: async (id: string) => { const { error } = await deletePlace(id); if (error) throw error; }, onSuccess: done }),
  };
}
