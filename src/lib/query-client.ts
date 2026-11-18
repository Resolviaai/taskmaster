import { QueryClient } from '@tanstack/react-query';

import { normalizeSupabaseError } from '@/lib/api';

const NON_RETRYABLE_CODES = new Set([
  'FORBIDDEN',
  'VALIDATION',
  'NOT_FOUND',
  'CONFLICT',
  'SCHEMA_MISMATCH',
]);

/**
 * Retries transient read failures (mobile socket drops, lock timeouts, 5xx/429,
 * or brief JWT refresh races) up to 3 times while failing fast on deterministic
 * RLS/validation/schema errors.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 3) return false;
  const normalized = normalizeSupabaseError(error);
  if (NON_RETRYABLE_CODES.has(normalized.code)) {
    return false;
  }
  // Allow 1 quick retry on UNAUTHORIZED in case a background token refresh just landed.
  if (normalized.code === 'UNAUTHORIZED') {
    return failureCount < 1;
  }
  return true;
}

export function getQueryRetryDelay(attemptIndex: number): number {
  return Math.min(700 * 2 ** attemptIndex, 5_000);
}

/**
 * Shared TanStack Query client.
 * - Reads go through services/ with query keys ['module','scope',orgId,filters].
 * - Mutations invalidate by module prefix and NEVER auto-retry (zero duplicate writes).
 * - `refetchOnWindowFocus: false` prevents aggressive wake-up request storms from
 *   wiping loaded screens with `isError` on mobile; SessionProvider handles gentle
 *   stale/error recovery after token refresh, reconnect, and long idle returns.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 45_000,
      retry: shouldRetryQuery,
      retryDelay: getQueryRetryDelay,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 0,
    },
  },
});
