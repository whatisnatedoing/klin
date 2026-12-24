import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { fetchMemoriesPage, fetchMemory, searchMemories, signedUrls } from './api';
import { searchTerm, sortedMedia } from './list';

/** The vault, a page at a time. Each page comes with signed links for its thumbnails, fetched together. */
export function useMemories({ relationshipId, meId, favouritesOnly }: { relationshipId: string; meId: string; favouritesOnly: boolean }) {
  const qc = useQueryClient();

  // A change by either of you refreshes the list. Postgres Changes respect row level security, so only this couple's rows arrive.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void qc.invalidateQueries({ queryKey: ['memories', relationshipId] }); void qc.invalidateQueries({ queryKey: ['memory'] }); }, 400);
    };
    const channel = supabase.channel(`memories:${relationshipId}`);
    for (const table of ['memories', 'memory_media', 'memory_favourites']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `relationship_id=eq.${relationshipId}` }, refresh);
    }
    channel.subscribe();
    return () => { if (timer) clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [qc, relationshipId]);

  return useInfiniteQuery({
    queryKey: ['memories', relationshipId, favouritesOnly],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { rows, hasMore, error } = await fetchMemoriesPage(pageParam, { favouritesOnly, meId });
      if (error) throw error;
      const urls = await signedUrls(rows.flatMap((m) => { const first = sortedMedia(m)[0]; return first ? [first.thumb_path ?? first.storage_path] : []; }));
      return { rows, hasMore, urls };
    },
    getNextPageParam: (last, all) => (last.hasMore ? all.length : undefined),
    staleTime: 45 * 60_000,       // the signed links last an hour; refresh before they run out
  });
}

export function useMemory(id: string) {
  return useQuery({
    queryKey: ['memory', id],
    queryFn: async () => {
      const { row, error } = await fetchMemory(id);
      if (error) throw error;
      if (!row) return { row: null, urls: {} as Record<string, string> };
      const urls = await signedUrls(sortedMedia(row).flatMap((x) => (x.kind === 'video' && x.thumb_path ? [x.storage_path, x.thumb_path] : [x.storage_path])));
      return { row, urls };
    },
    staleTime: 45 * 60_000,
  });
}

/** Search as you type, after a short pause. Nothing is sent for fewer than two letters. */
export function useMemorySearch(relationshipId: string, text: string) {
  const [settled, setSettled] = useState('');
  useEffect(() => { const t = setTimeout(() => setSettled(text), 300); return () => clearTimeout(t); }, [text]);
  const term = searchTerm(settled);
  const q = useQuery({
    queryKey: ['memories', relationshipId, 'search', term], enabled: term !== null,
    queryFn: async () => {
      const { rows, error } = await searchMemories(relationshipId, term!);
      if (error) throw error;
      const urls = await signedUrls(rows.flatMap((m) => { const first = sortedMedia(m)[0]; return first ? [first.thumb_path ?? first.storage_path] : []; }));
      return { rows, urls };
    },
    staleTime: 60_000,
  });
  return { q, term, active: term !== null };
}
