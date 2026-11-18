import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const CHUNK_RELOAD_KEY = 'taskmaster:chunk-reload-ts';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { name?: unknown; message?: unknown };
  const name = typeof rec.name === 'string' ? rec.name.toLowerCase() : '';
  const msg = typeof rec.message === 'string' ? rec.message.toLowerCase() : '';
  return (
    name === 'chunkloaderror' ||
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('loading chunk')
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function triggerGuardedReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastTs = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? '0');
    const now = Date.now();
    if (Number.isFinite(lastTs) && now - lastTs < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Resilient wrapper around `React.lazy` for code-split route modules.
 * - Retries transient mobile/network import failures (400ms, 1000ms).
 * - After a fresh Vercel deploy invalidates old hashed chunk URLs on an open tab,
 *   triggers a loop-guarded one-time page reload so the new manifest loads cleanly.
 */
export function lazyWithRetry<T extends ComponentType<unknown>>(
  importer: () => Promise<{ default: T }>,
  retries = 2,
): LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await importer();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await wait(attempt === 0 ? 400 : 1000);
        }
      }
    }

    if (isChunkLoadError(lastError) && triggerGuardedReload()) {
      // Keep Suspense fallback visible while browser reloads cleanly.
      return await new Promise<{ default: T }>(() => {});
    }

    throw lastError;
  });
}
