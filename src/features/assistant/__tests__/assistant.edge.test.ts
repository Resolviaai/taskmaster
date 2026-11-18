import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@/lib/supabase', () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => invokeMock(...args),
    },
  },
}));

import {
  parseEdgeAssistantResponse,
  requestAiTaskPriorityAdvice,
  resetEdgeAiAvailabilityCache,
} from '@/services/assistant.service';

describe('Gemini Edge Function response parsing', () => {
  it('parses a valid Edge Function payload cleanly', () => {
    expect(
      parseEdgeAssistantResponse({
        reply: 'Focus on BlockEdge video delivery first.',
        model: 'gemini-2.5-flash',
        provider: 'gemini-edge',
        inputTokens: 420.4,
        outputTokens: 88.9,
      }),
    ).toEqual({
      reply: 'Focus on BlockEdge video delivery first.',
      model: 'gemini-2.5-flash',
      provider: 'gemini-edge',
      inputTokens: 420,
      outputTokens: 89,
    });
  });

  it('fills safe defaults and rejects empty or malformed payloads', () => {
    expect(parseEdgeAssistantResponse({ reply: '  Ready  ' })).toEqual({
      reply: 'Ready',
      model: 'gemini-2.5-flash',
      provider: 'gemini-edge',
      inputTokens: 0,
      outputTokens: 0,
    });

    expect(parseEdgeAssistantResponse(null)).toBeNull();
    expect(parseEdgeAssistantResponse({ reply: '   ' })).toBeNull();
    expect(parseEdgeAssistantResponse({ error: 'Not configured' })).toBeNull();
  });
});

describe('requestAiTaskPriorityAdvice graceful fallback', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    resetEdgeAiAvailabilityCache();
  });

  it('returns advice when the Edge Function succeeds', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        reply: 'P0 because client delivery is overdue by 4 hours.',
        model: 'gemini-2.5-flash',
        provider: 'gemini-edge',
        inputTokens: 120,
        outputTokens: 25,
      },
      error: null,
    });

    const res = await requestAiTaskPriorityAdvice({
      organizationId: '00000000-0000-0000-0000-000000000001',
      taskContext: { title: 'Deliver BlockEdge edit', score: 92 },
    });

    expect(res).toEqual({
      advice: 'P0 because client delivery is overdue by 4 hours.',
      model: 'gemini-2.5-flash',
    });
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to null and caches permanent unavailability (404/503)', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: {
        name: 'FunctionsHttpError',
        message: 'Edge Function returned a non-2xx status code',
        context: { status: 404 },
      },
    });

    const first = await requestAiTaskPriorityAdvice({
      organizationId: '00000000-0000-0000-0000-000000000001',
      taskContext: { title: 'Test' },
    });
    const second = await requestAiTaskPriorityAdvice({
      organizationId: '00000000-0000-0000-0000-000000000001',
      taskContext: { title: 'Test 2' },
    });

    expect(first).toBeNull();
    expect(second).toBeNull();
    // Second call skips network completely thanks to session capability cache
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });
});
