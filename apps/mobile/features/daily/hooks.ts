import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { todayIso } from '../calendar/schedule';
import { fetchAnswers, fetchHistory, fetchToday, saveAnswer } from './api';
import { toHistory } from './state';

const WAIT_POLL_MS = 20_000;

/**
 * Today's question for the couple. It checks again whenever the screen comes back into view. With `poll`, which only the question screen
 * uses, it also checks every twenty seconds while your partner has not answered, so their answer arrives while you are looking at it.
 */
export function useToday(relationshipId: string | undefined, poll = false) {
  const day = todayIso();
  const q = useQuery({
    queryKey: ['daily', 'today', relationshipId, day],
    enabled: !!relationshipId,
    queryFn: async () => { const { row, error } = await fetchToday(relationshipId!, day); if (error) throw error; return row; },
    refetchInterval: (query) => (poll && query.state.data && !query.state.data.partner_answered ? WAIT_POLL_MS : false),
  });
  useFocusEffect(useCallback(() => { if (relationshipId && !q.isPending) void q.refetch(); }, [relationshipId, q.isPending, q.refetch]));
  return q;
}

/** Both answers once they can be seen, otherwise just yours. */
export function useAnswers(promptId: string | undefined, version: string) {
  return useQuery({
    queryKey: ['daily', 'answers', promptId, version],
    enabled: !!promptId,
    queryFn: async () => { const { rows, error } = await fetchAnswers(promptId!); if (error) throw error; return rows; },
  });
}

export function useSaveAnswer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Parameters<typeof saveAnswer>[0]) => { const { error } = await saveAnswer(input); if (error) throw error; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['daily'] }); },
  });
}

export function useHistory(meId: string | undefined) {
  return useQuery({
    queryKey: ['daily', 'history', meId],
    enabled: !!meId,
    queryFn: async () => { const { rows, error } = await fetchHistory(); if (error) throw error; return toHistory(rows, meId!, todayIso()); },
  });
}

/** The reveal plays once per question, the first time you open it with both answers in. Remembered on this phone only. */
export function useRevealSeen(promptId: string | undefined) {
  const key = promptId ? `klin.daily.seen.${promptId}` : null;
  const [seen, setSeen] = useState<boolean | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    SecureStore.getItemAsync(key).then((v) => { if (live) setSeen(v === '1'); }, () => { if (live) setSeen(true); });
    return () => { live = false; };
  }, [key]);
  const mark = useCallback(() => { if (key) { setSeen(true); SecureStore.setItemAsync(key, '1').catch(() => undefined); } }, [key]);
  return { seen, mark };
}
