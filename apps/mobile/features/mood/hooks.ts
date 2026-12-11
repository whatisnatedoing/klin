import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { todayIso } from '../calendar/schedule';
import { fetchDefaultShare, fetchMine, fetchShared, removeEntry, saveDefaultShare, saveEntry } from './api';
import { addDays, type Share } from './state';

/** Your check-ins for the last two months. Checked again whenever the screen comes back into view. */
export function useMine(userId: string | undefined) {
  const today = todayIso();
  const q = useQuery({
    queryKey: ['mood', 'mine', userId, today], enabled: !!userId,
    queryFn: async () => { const { rows, error } = await fetchMine(userId!, addDays(today, -60)); if (error) throw error; return rows; },
  });
  useFocusEffect(useCallback(() => { if (userId && !q.isPending) void q.refetch(); }, [userId, q.isPending, q.refetch]));
  return q;
}

/** The days your partner shared with you. Often empty, and that is fine: it is theirs to share. */
export function useShared(relationshipId: string | undefined) {
  const today = todayIso();
  const q = useQuery({
    queryKey: ['mood', 'shared', relationshipId, today], enabled: !!relationshipId,
    queryFn: async () => { const { rows, error } = await fetchShared(relationshipId!, today); if (error) throw error; return rows; },
  });
  useFocusEffect(useCallback(() => { if (relationshipId && !q.isPending) void q.refetch(); }, [relationshipId, q.isPending, q.refetch]));
  return q;
}

export function useSaveMood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Parameters<typeof saveEntry>[0]) => { const { error } = await saveEntry(input); if (error) throw error; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['mood'] }); },
  });
}
export function useRemoveMood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: { userId: string; day: string }) => { const { error } = await removeEntry(a.userId, a.day); if (error) throw error; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['mood'] }); },
  });
}

export function useDefaultShare(userId: string | undefined) {
  const qc = useQueryClient();
  const key = ['mood', 'default-share', userId];
  const q = useQuery({ queryKey: key, enabled: !!userId, queryFn: () => fetchDefaultShare(userId!) });
  const set = async (v: Share): Promise<boolean> => {
    if (!userId) return false;
    const before = q.data;
    qc.setQueryData(key, v);
    const { error } = await saveDefaultShare(userId, v);
    if (error) { qc.setQueryData(key, before ?? 'private'); return false; }
    return true;
  };
  return { share: q.data ?? 'private', loaded: q.isSuccess, set };
}
