import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { addComment, deleteComment, deleteEntry, fetchComments, fetchEntries, fetchEntry, saveEntry, search, setFavourite, setVisibility } from './api';
import { searchProblem } from './state';

const COMMENT_POLL_MS = 30_000;

/** Every entry you can read. Checked again whenever the screen comes back into view. */
export function useEntries(enabled: boolean) {
  const q = useQuery({ queryKey: ['diary', 'entries'], enabled, queryFn: async () => { const { rows, error } = await fetchEntries(); if (error) throw error; return rows; } });
  useFocusEffect(useCallback(() => { if (enabled && !q.isPending) void q.refetch(); }, [enabled, q.isPending, q.refetch]));
  return q;
}

export function useEntry(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['diary', 'entry', id], enabled: !!id,
    queryFn: async () => { const { row, error } = await fetchEntry(id!); if (error) throw error; return row; },
    initialData: () => qc.getQueryData<Awaited<ReturnType<typeof fetchEntries>>['rows']>(['diary', 'entries'])?.find((e) => e.id === id),
    staleTime: 0,
  });
}

export function useSaveEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Parameters<typeof saveEntry>[0]) => { const r = await saveEntry(input); if (r.error) throw r.error; return r.id; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['diary'] }); },
  });
}
/** Favouriting, sharing and deleting from the reader. Each refreshes the lists behind it. */
export function useEntryActions() {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['diary'] }); };
  const wrap = <T,>(f: (a: T) => PromiseLike<{ error: unknown }>) => useMutation({ mutationFn: async (a: T) => { const { error } = await f(a); if (error) throw error; }, onSuccess: done });
  return {
    favourite: wrap((a: { id: string; value: boolean }) => setFavourite(a.id, a.value)),
    visibility: wrap((a: { id: string; value: 'private' | 'shared' }) => setVisibility(a.id, a.value)),
    remove: wrap((id: string) => deleteEntry(id)),
  };
}

/** Comments on a shared entry. While the page is open they are checked every half minute, so a reply shows up on its own. */
export function useComments(entryId: string | undefined, shared: boolean) {
  const q = useQuery({
    queryKey: ['diary', 'comments', entryId], enabled: !!entryId && shared,
    queryFn: async () => { const { rows, error } = await fetchComments(entryId!); if (error) throw error; return rows; },
    refetchInterval: COMMENT_POLL_MS,
  });
  return q;
}
export function useCommentActions(entryId: string | undefined) {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['diary', 'comments', entryId] }); };
  return {
    add: useMutation({ mutationFn: async (i: Parameters<typeof addComment>[0]) => { const { error } = await addComment(i); if (error) throw error; }, onSuccess: done }),
    remove: useMutation({ mutationFn: async (id: string) => { const { error } = await deleteComment(id); if (error) throw error; }, onSuccess: done }),
  };
}

/** Search as you type, after a short pause. Nothing is sent for fewer than two letters. */
export function useDiarySearch(relationshipId: string | undefined, text: string) {
  const [settled, setSettled] = useState('');
  useEffect(() => { const t = setTimeout(() => setSettled(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const on = !!relationshipId && !searchProblem(settled);
  const q = useQuery({
    queryKey: ['diary', 'search', relationshipId, settled], enabled: on,
    queryFn: async () => { const { rows, error } = await search(relationshipId!, settled); if (error) throw error; return rows; },
  });
  return { q, query: settled, active: on };
}
