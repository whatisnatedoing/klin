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
