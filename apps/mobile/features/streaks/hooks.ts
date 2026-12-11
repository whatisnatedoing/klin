import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { todayIso } from '../calendar/schedule';
import { fetchStreak, saveSettings, setOptin, type StreakSettings } from './api';

export function useStreak(relationshipId: string | undefined, enabled = true) {
  const q = useQuery({
    queryKey: ['streak', relationshipId], enabled: enabled && !!relationshipId,
    queryFn: async () => { const { row, error } = await fetchStreak(relationshipId as string, todayIso()); if (error) throw error; return row; },
  });
  useFocusEffect(useCallback(() => { if (enabled && relationshipId && !q.isPending) void q.refetch(); }, [enabled, relationshipId, q.isPending, q.refetch]));
  return q;
}

export function useStreakActions(relationshipId: string | undefined, userId: string | undefined) {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['streak'] }); };
  const optin = useMutation({
    mutationFn: async (on: boolean) => { const { error } = await setOptin(relationshipId as string, userId as string, on); if (error) throw error; },
    onSuccess: done,
  });
  const settings = useMutation({
    mutationFn: async (s: StreakSettings) => { const { error } = await saveSettings(relationshipId as string, s); if (error) throw error; },
    onSuccess: done,
  });
  return { optin, settings };
}
