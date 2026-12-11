import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { addItems, clearTicked, createList, deleteItem, deleteList, editItem, fetchCounts, fetchListItems, fetchLists, renameList, setTicked } from './api';
import { countsOf, withTick, type ListItem } from './state';

/** A tick from your partner shows up while the screen is open. Postgres Changes respect row level security, so only your space's lists ever arrive. */
export function useListsLive(relationshipId: string | null | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!relationshipId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void qc.invalidateQueries({ queryKey: ['lists'] }); }, 250);
    };
    const channel = supabase.channel(`lists:${relationshipId}`);
    for (const table of ['shared_lists', 'shared_list_items']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `relationship_id=eq.${relationshipId}` }, refresh);
    }
    channel.subscribe();
    return () => { if (timer) clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [qc, relationshipId]);
}

export function useLists(enabled: boolean) {
  return useQuery({ queryKey: ['lists', 'all'], enabled, queryFn: async () => { const { rows, error } = await fetchLists(); if (error) throw error; return rows; } });
}
export function useCounts(enabled: boolean) {
  return useQuery({ queryKey: ['lists', 'counts'], enabled, queryFn: async () => { const { rows, error } = await fetchCounts(); if (error) throw error; return countsOf(rows); } });
}
export function useListItems(listId: string | undefined) {
  return useQuery({ queryKey: ['lists', 'items', listId], enabled: !!listId, queryFn: async () => { const { rows, error } = await fetchListItems(listId as string); if (error) throw error; return rows; } });
}

export function useListActions(listId?: string) {
  const qc = useQueryClient();
  const all = () => { void qc.invalidateQueries({ queryKey: ['lists'] }); };
  const wrap = <T,>(f: (a: T) => PromiseLike<{ error: unknown }>) => useMutation({ mutationFn: async (a: T) => { const { error } = await f(a); if (error) throw error; }, onSuccess: all });
  const itemsKey = ['lists', 'items', listId];
  return {
    create: useMutation({ mutationFn: async (a: { relationshipId: string; userId: string; title: string }) => { const r = await createList(a.relationshipId, a.userId, a.title); if (r.error) throw r.error; return r.id; }, onSuccess: all }),
    rename: wrap((a: { id: string; title: string }) => renameList(a.id, a.title)),
    remove: wrap((id: string) => deleteList(id)),
    add: wrap((a: { listId: string; relationshipId: string; userId: string; bodies: string[] }) => addItems(a.listId, a.relationshipId, a.userId, a.bodies)),
    edit: wrap((a: { id: string; body: string }) => editItem(a.id, a.body)),
    drop: wrap((id: string) => deleteItem(id)),
    clear: wrap((id: string) => clearTicked(id)),
    /** Applied on screen first, then sent; put back if the database says no. */
    tick: useMutation({
      mutationFn: async (a: { id: string; ticked: boolean; me: string }) => { const { error } = await setTicked(a.id, a.ticked); if (error) throw error; },
      onMutate: async (a) => {
        await qc.cancelQueries({ queryKey: itemsKey });
        const before = qc.getQueryData<ListItem[]>(itemsKey);
        if (before) qc.setQueryData<ListItem[]>(itemsKey, withTick(before, a.id, a.ticked, a.me, new Date().toISOString()));
        return { before };
      },
      onError: (_e, _a, ctx) => { if (ctx?.before) qc.setQueryData(itemsKey, ctx.before); },
      onSettled: all,
    }),
  };
}
