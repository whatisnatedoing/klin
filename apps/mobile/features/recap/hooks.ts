import { useQuery } from '@tanstack/react-query';
import { fetchRecap } from './api';

/** Worked out when you open it, so it is always up to date and nothing is stored. */
export function useRecap(relationshipId: string | undefined, span: { from: string; to: string } | null) {
  return useQuery({
    queryKey: ['recap', relationshipId, span?.from, span?.to],
    enabled: !!relationshipId && !!span,
    staleTime: 60_000,
    queryFn: async () => { const { row, error } = await fetchRecap(relationshipId!, span!.from, span!.to); if (error) throw error; return row; },
  });
}
