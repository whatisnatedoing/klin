import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { fetchLatestMemory, signedUrls } from '../memories/api';
import { sortedMedia } from '../memories/list';
import { fetchLastMessage } from './api';

/** Fetch again whenever Home comes back into view, so it never shows yesterday's last message after you have been chatting. */
function useRefreshOnFocus(refetch: () => unknown, ready: boolean) {
  useFocusEffect(useCallback(() => { if (ready) void refetch(); }, [refetch, ready]));
}

export function useLastMessage(relationshipId: string) {
  const q = useQuery({
    queryKey: ['home', 'last-message', relationshipId],
    queryFn: async () => { const { row, error } = await fetchLastMessage(relationshipId); if (error) throw error; return row; },
  });
  useRefreshOnFocus(q.refetch, !q.isPending);
  return q;
}

export function useLatestMemory(relationshipId: string) {
  const q = useQuery({
    queryKey: ['home', 'latest-memory', relationshipId],
    queryFn: async () => {
      const { row, error } = await fetchLatestMemory();
      if (error) throw error;
      if (!row) return { row: null, uri: null as string | null };
      const first = sortedMedia(row)[0];
      const path = first ? (first.thumb_path ?? first.storage_path) : null;
      const urls = path ? await signedUrls([path]) : {};
      return { row, uri: path ? (urls[path] ?? null) : null };
    },
    staleTime: 45 * 60_000,
  });
  useRefreshOnFocus(q.refetch, !q.isPending);
  return q;
}
