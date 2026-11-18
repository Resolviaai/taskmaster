import { describe, expect, it } from 'vitest';

import {
  createVaultItemSchema,
  formatVaultActionLabel,
  isVaultItemExpired,
  requiresExplicitReveal,
  updateVaultItemSchema,
  vaultAccessActionSchema,
} from '@/schemas/vault.schema';

describe('vault schemas', () => {
  it('validates vault item creation with default normal sensitivity and blank normalization', () => {
    const parsed = createVaultItemSchema.parse({
      title: '  Company GSTIN & PAN  ',
      content: '  27AAACR0000A1Z5  ',
      category: '   ',
      expires_at: '',
    });

    expect(parsed).toEqual({
      title: 'Company GSTIN & PAN',
      content: '27AAACR0000A1Z5',
      category: null,
      sensitivity: 'normal',
      expires_at: null,
    });
  });

  it('accepts confidential and restricted sensitivities and rejects unknown values', () => {
    expect(
      createVaultItemSchema.parse({
        title: 'Bank Wire Instructions',
        content: 'IFSC: HDFC0001234',
        sensitivity: 'restricted',
        expires_at: '2027-12-31T23:59:59.000Z',
      }).sensitivity,
    ).toBe('restricted');

    expect(
      createVaultItemSchema.safeParse({
        title: 'Test',
        content: 'Val',
        sensitivity: 'top_secret',
      }).success,
    ).toBe(false);

    expect(createVaultItemSchema.safeParse({ title: '', content: 'Val' }).success).toBe(false);
    expect(createVaultItemSchema.safeParse({ title: 'Test', content: '  ' }).success).toBe(false);
    expect(
      updateVaultItemSchema.safeParse({ title: 'Updated', expires_at: 'not-a-date' }).success,
    ).toBe(false);
  });

  it('validates audit log action enum values', () => {
    for (const action of ['created', 'viewed', 'copied', 'updated'] as const) {
      expect(vaultAccessActionSchema.parse(action)).toBe(action);
    }
    expect(vaultAccessActionSchema.safeParse('deleted').success).toBe(false);
  });
});

describe('vault sensitivity gating & expiration helpers', () => {
  it('masks confidential and restricted items while keeping normal visible', () => {
    expect(requiresExplicitReveal('normal')).toBe(false);
    expect(requiresExplicitReveal('confidential')).toBe(true);
    expect(requiresExplicitReveal('restricted')).toBe(true);
    expect(requiresExplicitReveal(null)).toBe(false);
  });

  it('detects expired vault items accurately', () => {
    const now = Date.parse('2026-11-18T12:00:00.000Z');
    expect(isVaultItemExpired('2026-11-18T11:59:59.000Z', now)).toBe(true);
    expect(isVaultItemExpired('2026-11-19T00:00:00.000Z', now)).toBe(false);
    expect(isVaultItemExpired(null, now)).toBe(false);
  });

  it('formats known and fallback vault access actions', () => {
    expect(formatVaultActionLabel('viewed')).toBe('Revealed / Viewed');
    expect(formatVaultActionLabel('copied')).toBe('Copied');
    expect(formatVaultActionLabel('custom_event')).toBe('Custom Event');
  });
});
