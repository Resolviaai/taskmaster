import { QueryClient } from '@tanstack/react-query';

/**
 * Shared TanStack Query client.
 * - Reads go through services/ with query keys ['module','scope',orgId,filters].
 * - Mutations invalidate by module prefix.
 * - Retries: 1 (RLS/permission errors fail fast instead of hammering).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: 0,
    },
  },
});
