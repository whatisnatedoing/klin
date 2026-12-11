import { useCallback } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { deleteMilestone, fetchMilestone, fetchMilestones, fetchTimeline, saveMilestone } from './api';
import { TIMELINE_PAGE, type Milestone } from './state';

export function useMilestones(enabled: boolean) {
  const q = useQuery({ queryKey: ['milestones', 'all'], enabled, queryFn: async () => { const { rows, error } = await fetchMilestones(); if (error) throw error; return rows; } });
  useFocusEffect(useCallback(() => { if (enabled && !q.isPending) void q.refetch(); }, [enabled, q.isPending, q.refetch]));
  return q;
}
export function useMilestone(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['milestones', 'one', id], enabled: !!id, staleTime: 0,
    queryFn: async () => { const { row, error } = await fetchMilestone(id as string); if (error) throw error; return row; },
    initialData: () => qc.getQueryData<Milestone[]>(['milestones', 'all'])?.find((m) => m.id === id),
  });
}
export function useSaveMilestone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: Parameters<typeof saveMilestone>[0]) => { const r = await saveMilestone(p); if (r.error) throw r.error; return r.id; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['milestones'] }); void qc.invalidateQueries({ queryKey: ['timeline'] }); },
  });
}
export function useDeleteMilestone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { const { error } = await deleteMilestone(id); if (error) throw error; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['milestones'] }); void qc.invalidateQueries({ queryKey: ['timeline'] }); },
  });
}
/** The story so far, a page at a time, newest first. Checked again whenever the screen comes back into view. */
export function useTimeline(relationshipId: string | undefined) {
  const q = useInfiniteQuery({
    queryKey: ['timeline', relationshipId], enabled: !!relationshipId, initialPageParam: 0,
    queryFn: async ({ pageParam }) => { const { rows, error } = await fetchTimeline(relationshipId as string, pageParam); if (error) throw error; return rows; },
    getNextPageParam: (last, all) => (last.length < TIMELINE_PAGE ? undefined : all.length * TIMELINE_PAGE),
  });
  useFocusEffect(useCallback(() => { if (relationshipId && !q.isPending) void q.refetch(); }, [relationshipId, q.isPending, q.refetch]));
  return q;
}
