import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/env', () => ({
  env: {
    VITE_SUPABASE_URL: 'https://example.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'test-anon-key',
  },
}));

import { AppError } from '@/lib/api';
import { isChunkLoadError } from '@/lib/lazy-with-retry';
import { getQueryRetryDelay, shouldRetryQuery } from '@/lib/query-client';
import { createResilientFetch } from '@/lib/supabase';

describe('createResilientFetch', () => {
  it('retries transient GET network drops and succeeds on recovery', async () => {
    const baseFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Load failed'))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: '1' }]), { status: 200 }));

    const resilientFetch = createResilientFetch({
      baseFetch,
      refreshAccessToken: vi.fn().mockResolvedValue(null),
      retryDelaysMs: [1, 1],
    });

    const res = await resilientFetch('https://example.supabase.co/rest/v1/tasks?select=id');
    expect(res.status).toBe(200);
    expect(baseFetch).toHaveBeenCalledTimes(2);
  });

  it('retries transient GET 503 responses and succeeds on retry', async () => {
    const baseFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      .mockResolvedValueOnce(new Response('[]', { status: 200 }));

    const resilientFetch = createResilientFetch({
      baseFetch,
      refreshAccessToken: vi.fn().mockResolvedValue(null),
      retryDelaysMs: [1, 1],
    });

    const res = await resilientFetch('https://example.supabase.co/rest/v1/clients?select=id');
    expect(res.status).toBe(200);
    expect(baseFetch).toHaveBeenCalledTimes(2);
  });

  it('refreshes JWT once on /rest/v1/ GET 401 and replays with updated Authorization header', async () => {
    const baseFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('JWT expired', { status: 401 }))
      .mockResolvedValueOnce(new Response('[]', { status: 200 }));

    const refreshAccessToken = vi.fn().mockResolvedValue('fresh-jwt-token');
    const resilientFetch = createResilientFetch({
      baseFetch,
      refreshAccessToken,
      retryDelaysMs: [1, 1],
    });

    const res = await resilientFetch('https://example.supabase.co/rest/v1/projects?select=id', {
      method: 'GET',
      headers: { Authorization: 'Bearer expired-token' },
    });

    expect(res.status).toBe(200);
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(baseFetch).toHaveBeenCalledTimes(2);

    const replayInit = baseFetch.mock.calls[1]?.[1];
    const replayHeaders = new Headers(replayInit?.headers);
    expect(replayHeaders.get('Authorization')).toBe('Bearer fresh-jwt-token');
  });

  it('NEVER retries POST/PATCH/DELETE mutations even on 503 or network error', async () => {
    const baseFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Service Unavailable', { status: 503 }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const resilientFetch = createResilientFetch({
      baseFetch,
      refreshAccessToken: vi.fn().mockResolvedValue('fresh'),
      retryDelaysMs: [1, 1],
    });

    const postRes = await resilientFetch('https://example.supabase.co/rest/v1/payment_records', {
      method: 'POST',
      body: JSON.stringify({ amount: '1000.00' }),
    });
    expect(postRes.status).toBe(503);

    await expect(
      resilientFetch('https://example.supabase.co/rest/v1/tasks?id=eq.1', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'completed' }),
      }),
    ).rejects.toThrow('Failed to fetch');

    expect(baseFetch).toHaveBeenCalledTimes(2);
  });

  it('passes /auth/v1/ requests straight through without retry', async () => {
    const baseFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }));

    const refreshAccessToken = vi.fn().mockResolvedValue('fresh');
    const resilientFetch = createResilientFetch({
      baseFetch,
      refreshAccessToken,
      retryDelaysMs: [1, 1],
    });

    const res = await resilientFetch('https://example.supabase.co/auth/v1/user');
    expect(res.status).toBe(401);
    expect(baseFetch).toHaveBeenCalledTimes(1);
    expect(refreshAccessToken).not.toHaveBeenCalled();
  });
});

describe('shouldRetryQuery & getQueryRetryDelay', () => {
  it('retries transient network and 5xx errors up to 3 times', () => {
    const netErr = new AppError({ code: 'NETWORK', message: 'Connection issue' });
    const srvErr = { status: 503, message: 'Temporarily unavailable' };

    expect(shouldRetryQuery(0, netErr)).toBe(true);
    expect(shouldRetryQuery(2, netErr)).toBe(true);
    expect(shouldRetryQuery(3, netErr)).toBe(false);
    expect(shouldRetryQuery(0, srvErr)).toBe(true);
    expect(getQueryRetryDelay(0)).toBe(700);
    expect(getQueryRetryDelay(1)).toBe(1400);
    expect(getQueryRetryDelay(5)).toBe(5000);
  });

  it('fails fast on deterministic RLS, validation, conflict, not-found, and schema errors', () => {
    expect(shouldRetryQuery(0, { code: '42501', message: 'RLS denied' })).toBe(false);
    expect(shouldRetryQuery(0, { code: '23505', message: 'duplicate key' })).toBe(false);
    expect(shouldRetryQuery(0, { code: '22P02', message: 'invalid uuid' })).toBe(false);
    expect(shouldRetryQuery(0, { code: 'PGRST116', message: '0 rows' })).toBe(false);
    expect(shouldRetryQuery(0, { code: 'PGRST202', message: 'schema cache' })).toBe(false);
  });

  it('allows one retry on UNAUTHORIZED to cover background token-refresh races', () => {
    expect(shouldRetryQuery(0, { code: 'PGRST301', message: 'JWT expired' })).toBe(true);
    expect(shouldRetryQuery(1, { code: 'PGRST301', message: 'JWT expired' })).toBe(false);
  });
});

describe('isChunkLoadError', () => {
  it('identifies dynamic import and chunk load errors across browsers', () => {
    expect(
      isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/x.js')),
    ).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError({ name: 'ChunkLoadError', message: 'Loading chunk 12 failed' })).toBe(
      true,
    );
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
  });
});
