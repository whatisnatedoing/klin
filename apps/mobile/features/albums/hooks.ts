import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { signedUrls } from '../memories/api';
import { sortedMedia } from '../memories/list';
import { addToAlbum, createAlbum, deleteAlbum, fetchAlbumMemories, fetchAlbums, fetchPickable, removeFromAlbum, renameAlbum } from './api';
import { memberSet } from './state';

/** Every album, with the ids of what is in each. A change by either of you refreshes it. */
export function useAlbums(relationshipId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!relationshipId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void qc.invalidateQueries({ queryKey: ['albums'] }); }, 400);
    };
    const channel = supabase.channel(`albums:${relationshipId}`);
    for (const table of ['albums', 'album_memories']) channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `relationship_id=eq.${relationshipId}` }, refresh);
    channel.subscribe();
    return () => { if (timer) clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [qc, relationshipId]);
  return useQuery({ queryKey: ['albums', 'all'], enabled: !!relationshipId, queryFn: async () => { const { rows, error } = await fetchAlbums(); if (error) throw error; return rows; } });
}

export function useAlbum(id: string | undefined, relationshipId: string | undefined) {
  const q = useAlbums(relationshipId);
  return { ...q, album: q.data?.find((a) => a.id === id) };
}

/** The memories in an album, with signed links for their thumbnails. */
export function useAlbumMemories(albumId: string, ids: string[]) {
  const key = [...ids].sort().join(',');
  return useQuery({
    queryKey: ['albums', 'memories', albumId, key],
    staleTime: 45 * 60_000,
    queryFn: async () => {
      const { rows, error } = await fetchAlbumMemories(ids);
      if (error) throw error;
      const urls = await signedUrls(rows.flatMap((m) => { const first = sortedMedia(m)[0]; return first ? [first.thumb_path ?? first.storage_path] : []; }));
      return { rows, urls };
    },
  });
}

export function usePickable() {
  return useQuery({ queryKey: ['albums', 'pickable'], queryFn: async () => { const { rows, error } = await fetchPickable(); if (error) throw error; return rows; } });
}

export function useAlbumActions() {
  const qc = useQueryClient();
  const done = () => { void qc.invalidateQueries({ queryKey: ['albums'] }); };
  const wrap = <T,>(f: (a: T) => PromiseLike<{ error: unknown }>) => useMutation({ mutationFn: async (a: T) => { const { error } = await f(a); if (error) throw error; }, onSuccess: done });
  return {
    create: useMutation({ mutationFn: async (a: Parameters<typeof createAlbum>[0]) => { const { id, error } = await createAlbum(a); if (error) throw error; return id; }, onSuccess: done }),
    rename: wrap((a: { id: string; title: string }) => renameAlbum(a.id, a.title)),
    remove: wrap((id: string) => deleteAlbum(id)),
    add: wrap((a: Parameters<typeof addToAlbum>[0]) => addToAlbum(a)),
    take: wrap((a: { albumId: string; memoryId: string }) => removeFromAlbum(a.albumId, a.memoryId)),
  };
}

export { memberSet };
