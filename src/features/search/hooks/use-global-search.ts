import * as React from 'react';
import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import {
  runGlobalSearch,
  type GlobalRemoteSearchResults,
} from '@/features/search/services/search.service';

/**
 * Debounced TanStack Query hook for Global ⌘K cross-module search.
 */
export function useGlobalSearch(
  organizationId: string | undefined,
  rawQuery: string,
  enabled: boolean,
) {
  const [debouncedQuery, setDebouncedQuery] = React.useState(rawQuery);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(rawQuery.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [rawQuery]);

  const hasQuery = debouncedQuery.length >= 1;

  return useQuery<GlobalRemoteSearchResults, Error>({
    queryKey: queryKeys.search.global(organizationId ?? 'unknown', debouncedQuery),
    enabled: Boolean(enabled && organizationId && hasQuery),
    staleTime: 15_000,
    queryFn: () => runGlobalSearch(organizationId!, debouncedQuery),
  });
}
