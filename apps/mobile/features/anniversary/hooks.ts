import { useQuery } from '@tanstack/react-query';
import { fetchAlbumMemories } from '../albums/api';
import { sortedMedia } from '../memories/list';
import { signedUrls } from '../memories/api';
import { fetchOnThisDay } from './api';

/** The memories you made on this day in earlier years, with the pictures they show. */
export function useOnThisDay(relationshipId: string | undefined, on: string | undefined) {
  return useQuery({
    queryKey: ['anniversary', 'on-this-day', relationshipId, on],
    enabled: !!relationshipId && !!on,
    staleTime: 45 * 60_000,
    queryFn: async () => {
      const day = await fetchOnThisDay(relationshipId!, on!);
      if (day.error) throw day.error;
      const { rows, error } = await fetchAlbumMemories(day.ids);
      if (error) throw error;
      const urls = await signedUrls(rows.flatMap((m) => { const first = sortedMedia(m)[0]; return first ? [first.thumb_path ?? first.storage_path] : []; }));
      return { rows, urls };
    },
  });
}
