import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { deleteSong, fetchSong, fetchSongs, saveSong, setOurs } from './api';
import type { Song } from './state';

export function useSongs(enabled: boolean) {
  const q = useQuery({ queryKey: ['songs', 'all'], enabled, queryFn: async () => { const { rows, error } = await fetchSongs(); if (error) throw error; return rows; } });
  useFocusEffect(useCallback(() => { if (enabled && !q.isPending) void q.refetch(); }, [enabled, q.isPending, q.refetch]));
  return q;
}
export function useSong(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['songs', 'one', id], enabled: !!id, staleTime: 0,
    queryFn: async () => { const { row, error } = await fetchSong(id as string); if (error) throw error; return row; },
    initialData: () => qc.getQueryData<Song[]>(['songs', 'all'])?.find((s) => s.id === id),
  });
}
export function useSaveSong() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: Parameters<typeof saveSong>[0]) => { const r = await saveSong(s); if (r.error) throw r.error; return r.id; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['songs'] }); },
  });
}
export function useSongActions() {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['songs'] }); };
  return {
    ours: useMutation({ mutationFn: async (a: { id: string; ours: boolean }) => { const { error } = await setOurs(a.id, a.ours); if (error) throw error; }, onSuccess: done }),
    remove: useMutation({ mutationFn: async (id: string) => { const { error } = await deleteSong(id); if (error) throw error; }, onSuccess: done }),
  };
}
