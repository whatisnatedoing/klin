import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { deleteItem, fetchIdeas, fetchItem, fetchItems, fetchMemoriesLite, fetchMemoryTitle, saveItem, setDone, setMemory } from './api';

export function useIdeas() {
  return useQuery({ queryKey: ['ideas'], staleTime: 10 * 60_000, queryFn: async () => { const { rows, error } = await fetchIdeas(); if (error) throw error; return rows; } });
}
/** The whole list. Checked again whenever the screen comes back into view, so a tick from your partner shows up when you return. */
export function useItems(enabled: boolean) {
  const q = useQuery({ queryKey: ['bucket', 'all'], enabled, queryFn: async () => { const { rows, error } = await fetchItems(); if (error) throw error; return rows; } });
  useFocusEffect(useCallback(() => { if (enabled && !q.isPending) void q.refetch(); }, [enabled, q.isPending, q.refetch]));
  return q;
}
export function useItem(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['bucket', 'one', id], enabled: !!id, staleTime: 0,
    queryFn: async () => { const { row, error } = await fetchItem(id!); if (error) throw error; return row; },
    initialData: () => qc.getQueryData<Awaited<ReturnType<typeof fetchItems>>['rows']>(['bucket', 'all'])?.find((i) => i.id === id),
  });
}
export function useSaveItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (i: Parameters<typeof saveItem>[0]) => { const r = await saveItem(i); if (r.error) throw r.error; return r.id; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['bucket'] }); },
  });
}
export function useItemActions() {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['bucket'] }); };
  const wrap = <T,>(f: (a: T) => PromiseLike<{ error: unknown }>) => useMutation({ mutationFn: async (a: T) => { const { error } = await f(a); if (error) throw error; }, onSuccess: done });
  return {
    done: wrap((a: { id: string; done: boolean }) => setDone(a.id, a.done)),
    memory: wrap((a: { id: string; memoryId: string | null }) => setMemory(a.id, a.memoryId)),
    remove: wrap((id: string) => deleteItem(id)),
  };
}
export function useMemoriesLite(enabled: boolean) {
  return useQuery({ queryKey: ['bucket', 'memories'], enabled, queryFn: async () => { const { rows, error } = await fetchMemoriesLite(); if (error) throw error; return rows; } });
}
export function useMemoryTitle(id: string | null) {
  return useQuery({ queryKey: ['bucket', 'memory-title', id], enabled: !!id, queryFn: () => fetchMemoryTitle(id as string) });
}
