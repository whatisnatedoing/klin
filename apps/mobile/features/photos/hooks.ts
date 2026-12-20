import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addPhotos, fetchPhotos, removePhoto, signedPhotoUrls, type PhotoRow, type PickedPhoto } from './api';
import type { PhotoKind } from './state';

/** The photos on one entry or item, with short-lived links to show them. */
export function usePhotos(kind: PhotoKind, parentId: string | undefined) {
  return useQuery({
    queryKey: ['photos', kind, parentId], enabled: !!parentId, staleTime: 30 * 60_000,
    queryFn: async () => {
      const { rows, error } = await fetchPhotos(kind, parentId!);
      if (error) throw error;
      return { rows, urls: await signedPhotoUrls(kind, rows.map((r) => r.storage_path)) };
    },
  });
}

export function usePhotoActions(kind: PhotoKind, parentId: string | undefined) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['photos', kind, parentId] });
  return {
    add: async (a: { relationshipId: string; userId: string; taken: number[]; picked: PickedPhoto[] }) => {
      const r = await addPhotos(kind, { ...a, parentId: parentId! });
      await refresh();
      return r;
    },
    remove: async (row: PhotoRow) => { const r = await removePhoto(kind, row); await refresh(); return r; },
  };
}

/**
 * For a write screen: sends the photos picked before the entry or letter existed, once it has an id. Stops at the first problem and says how many
 * went in, so the caller keeps the rest waiting and offers a retry.
 */
export function useAttachWaiting(kind: PhotoKind) {
  const qc = useQueryClient();
  return async (a: { parentId: string; relationshipId: string; userId: string; taken: number[]; picked: PickedPhoto[] }) => {
    const r = await addPhotos(kind, a);
    await qc.invalidateQueries({ queryKey: ['photos', kind, a.parentId] });
    return r;
  };
}
