import { describe, expect, it } from 'vitest';
import { createApiKeySchema } from '../schemas/api-keys.schema';

describe('API Keys Schema', () => {
  it('validates a valid API key creation input', () => {
    const input = {
      name: 'Claude Desktop Agent',
      scope: 'read_write' as const,
    };
    const result = createApiKeySchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  it('rejects an empty or too short key name', () => {
    const input = {
      name: 'a',
      scope: 'read_write' as const,
    };
    const result = createApiKeySchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it('rejects a key name exceeding 50 characters', () => {
    const input = {
      name: 'a'.repeat(51),
      scope: 'read_write' as const,
    };
    const result = createApiKeySchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});
