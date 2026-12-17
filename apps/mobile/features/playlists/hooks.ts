import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { addPlaylist, fetchPlaylists, removePlaylist } from './api';

const KEY = ['playlists'] as const;

export function usePlaylists(enabled: boolean) {
  const q = useQuery({ queryKey: KEY, enabled, queryFn: async () => { const { rows, error } = await fetchPlaylists(); if (error) throw error; return rows; } });
  useFocusEffect(useCallback(() => { if (enabled && !q.isPending) void q.refetch(); }, [enabled, q.isPending, q.refetch]));
  return q;
}
export function useAddPlaylist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: { relationshipId: string; url: string; title: string }) => { const { error } = await addPlaylist(a.relationshipId, a.url, a.title); if (error) throw error; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: KEY }); },
  });
}
export function useRemovePlaylist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { const { error } = await removePlaylist(id); if (error) throw error; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: KEY }); },
  });
}
