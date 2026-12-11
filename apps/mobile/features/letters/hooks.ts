import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { deleteLetter, fetchLetter, fetchLetters, fetchMarks, markArchived, markOpened, saveLetter, sealLetter, unsealLetter } from './api';

const POLL_MS = 60_000;

/** Letters you can read. A sealed letter arrives by the clock, so the list is checked every minute while it is on screen as well as when it comes back into view. */
export function useLetters(enabled: boolean) {
  const q = useQuery({ queryKey: ['letters', 'all'], enabled, refetchInterval: POLL_MS, queryFn: async () => { const { rows, error } = await fetchLetters(); if (error) throw error; return rows; } });
  useFocusEffect(useCallback(() => { if (enabled && !q.isPending) void q.refetch(); }, [enabled, q.isPending, q.refetch]));
  return q;
}
export function useMarks(enabled: boolean) {
  return useQuery({ queryKey: ['letters', 'marks'], enabled, queryFn: async () => { const { rows, error } = await fetchMarks(); if (error) throw error; return rows; } });
}
export function useLetter(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['letters', 'one', id], enabled: !!id, staleTime: 0,
    queryFn: async () => { const { row, error } = await fetchLetter(id!); if (error) throw error; return row; },
    initialData: () => qc.getQueryData<Awaited<ReturnType<typeof fetchLetters>>['rows']>(['letters', 'all'])?.find((l) => l.id === id),
  });
}

export function useSaveLetter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (i: Parameters<typeof saveLetter>[0]) => { const r = await saveLetter(i); if (r.error) throw r.error; return r.id; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['letters'] }); },
  });
}
export function useLetterActions(userId: string | undefined) {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['letters'] }); };
  const wrap = <T,>(f: (a: T) => PromiseLike<{ error: unknown }>) => useMutation({ mutationFn: async (a: T) => { const { error } = await f(a); if (error) throw error; }, onSuccess: done });
  return {
    seal: wrap((a: { id: string; at: Date | null }) => sealLetter(a.id, a.at)),
    unseal: wrap((id: string) => unsealLetter(id)),
    remove: wrap((id: string) => deleteLetter(id)),
    opened: wrap((id: string) => (userId ? markOpened(id, userId) : Promise.resolve({ error: null }))),
    archive: wrap((a: { id: string; archived: boolean }) => (userId ? markArchived(a.id, userId, a.archived) : Promise.resolve({ error: null }))),
  };
}
