import { createClient } from '@supabase/supabase-js';

import type { Database } from '@/types/database.types';
import { env } from './env';

const TRANSIENT_HTTP_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const MAX_READ_RETRIES = 2;

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function getRequestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method.toUpperCase();
  if (input instanceof Request) return input.method.toUpperCase();
  return 'GET';
}

function isAbortError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'AbortError' || err.message.toLowerCase().includes('aborted'))
  );
}

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface ResilientFetchOptions {
  baseFetch?: typeof fetch;
  refreshAccessToken: () => Promise<string | null>;
  retryDelaysMs?: readonly number[];
}

/**
 * Resilient fetch wrapper for Supabase read traffic (`GET` / `HEAD` only).
 *
 * Why: on mobile wake-up or flaky cellular connections, browsers frequently drop
 * stale HTTP/2 keep-alive sockets (`Load failed` / `Failed to fetch`) or fire
 * PostgREST queries a moment before `autoRefreshToken` finishes (`401 JWT expired`).
 *
 * Guarantees:
 * - Mutations (`POST` / `PATCH` / `PUT` / `DELETE`) are NEVER retried automatically.
 * - Auth endpoints (`/auth/v1/`) are passed straight through.
 * - `GET` / `HEAD` requests recover from transient network drops & 5xx/429 responses.
 * - A `/rest/v1/` `401` triggers one deduplicated token refresh and replays once.
 */
export function createResilientFetch(options: ResilientFetchOptions): typeof fetch {
  const baseFetch = options.baseFetch ?? globalThis.fetch.bind(globalThis);
  const delays = options.retryDelaysMs ?? [350, 1000];

  return async function resilientFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    const url = getRequestUrl(input);
    const method = getRequestMethod(input, init);
    const isSafeRead = method === 'GET' || method === 'HEAD';
    const isAuthEndpoint = url.includes('/auth/v1/');
    const isRestEndpoint = url.includes('/rest/v1/');
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);

    if (!isSafeRead || isAuthEndpoint) {
      return baseFetch(input, init);
    }

    let currentInit = init;
    let triedTokenRefresh = false;

    for (let attempt = 0; attempt <= MAX_READ_RETRIES; attempt++) {
      try {
        const response = await baseFetch(input, currentInit);

        // If PostgREST rejects with 401 (e.g. JWT just expired before background refresh
        // finished on mobile wake), refresh once (single-flight) and replay this GET.
        if (response.status === 401 && isRestEndpoint && !triedTokenRefresh) {
          triedTokenRefresh = true;
          const freshToken = await options.refreshAccessToken();
          if (freshToken && !signal?.aborted) {
            const headers = new Headers(
              currentInit?.headers ?? (input instanceof Request ? input.headers : undefined),
            );
            headers.set('Authorization', `Bearer ${freshToken}`);
            currentInit = { ...currentInit, headers };
            // Replay immediately without consuming a retry slot
            const replayed = await baseFetch(input, currentInit);
            if (!TRANSIENT_HTTP_STATUSES.has(replayed.status) || attempt === MAX_READ_RETRIES) {
              return replayed;
            }
          } else {
            return response;
          }
        } else if (!TRANSIENT_HTTP_STATUSES.has(response.status) || attempt === MAX_READ_RETRIES) {
          return response;
        }
      } catch (err) {
        if (signal?.aborted || isAbortError(err) || attempt === MAX_READ_RETRIES) {
          throw err;
        }
      }

      const delay = delays[Math.min(attempt, delays.length - 1)] ?? 500;
      await sleep(delay, signal);
    }

    return baseFetch(input, currentInit);
  };
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshSessionSingleFlight(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error || !data.session?.access_token) {
        return null;
      }
      return data.session.access_token;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Singleton Supabase client, typed against `src/types/database.types.ts`,
 * with resilient read-only fetch retry + single-flight JWT refresh recovery.
 */
export const supabase = createClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: {
    flowType: 'pkce',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
  global: {
    fetch: createResilientFetch({
      refreshAccessToken: refreshSessionSingleFlight,
    }),
  },
});
