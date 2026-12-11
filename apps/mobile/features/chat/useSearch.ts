import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { messageContext, searchMessages } from './searchApi';
import { cleanQuery, nextCursor, type Hit } from './search';

/** Results for what has been typed, asked for 300 ms after the typing stops. More pages load on request. */
export function useChatSearch(relationshipId: string | undefined, text: string) {
  const [settled, setSettled] = useState('');
  useEffect(() => { const t = setTimeout(() => setSettled(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const query = cleanQuery(settled);
  const q = useInfiniteQuery({
    queryKey: ['chat', 'search', relationshipId, query], enabled: !!relationshipId && !!query,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => { const { rows, error } = await searchMessages(relationshipId!, query!, pageParam); if (error) throw error; return rows; },
    getNextPageParam: (last: Hit[]) => nextCursor(last),
  });
  return { q, query: query ?? '', active: !!query, hits: q.data?.pages.flat() ?? [] };
}

/** The lines around one result, loaded when it is opened. */
export function useContext(messageId: string | null) {
  return useQuery({
    queryKey: ['chat', 'context', messageId], enabled: !!messageId, staleTime: 60_000,
    queryFn: async () => { const { rows, error } = await messageContext(messageId!); if (error) throw error; return rows; },
  });
}
