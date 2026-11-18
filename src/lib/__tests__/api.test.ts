import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: vi.fn(),
    },
  },
}));

import {
  absDecimalString,
  addDecimalStrings,
  AppError,
  buildOrgStoragePath,
  compareDecimalStrings,
  formatDecimalForStorage,
  isMissingSchemaError,
  isNegativeDecimalString,
  isZeroDecimalString,
  normalizeSupabaseError,
  nowIso,
  percentOfDecimalStrings,
  queryKeys,
  sanitizeFileName,
  STORAGE_BUCKETS,
  subDecimalStrings,
  sumDecimalStrings,
  validateInput,
  validateStorageFile,
} from '@/lib/api';

describe('decimal-safe BigInt money arithmetic', () => {
  it('avoids IEEE-754 floating-point errors on 0.1 + 0.2 and paise math', () => {
    expect(addDecimalStrings('0.1', '0.2')).toBe('0.30');
    expect(subDecimalStrings('100.00', '99.99')).toBe('0.01');
    expect(addDecimalStrings('19.99', '0.01')).toBe('20.00');
    expect(addDecimalStrings('0.005', '0.005')).toBe('0.010');
    expect(addDecimalStrings('0.005', '0.005', 2)).toBe('0.01');
  });

  it('handles negatives, Unicode minus, and never produces "-0.00"', () => {
    expect(subDecimalStrings('10.00', '25.50')).toBe('-15.50');
    expect(addDecimalStrings('-10.25', '10.25')).toBe('0.00');
    expect(addDecimalStrings('-0.05', '-0.05')).toBe('-0.10');
    expect(subDecimalStrings('0.05', '0.10')).toBe('-0.05');
    expect(addDecimalStrings('\u221215.50', '5.50')).toBe('-10.00');
    expect(absDecimalString('-1500.75')).toBe('1500.75');
    expect(isNegativeDecimalString('-0.01')).toBe(true);
    expect(isNegativeDecimalString('0.00')).toBe(false);
    expect(isZeroDecimalString('-0.00')).toBe(true);
  });

  it('handles huge monetary values beyond Number.MAX_SAFE_INTEGER losslessly', () => {
    expect(addDecimalStrings('99999999999999999.99', '0.01')).toBe('100000000000000000.00');
    expect(subDecimalStrings('100000000000000000.00', '0.01')).toBe('99999999999999999.99');
  });

  it('sums arrays accurately and returns 0.00 for empty lists', () => {
    expect(sumDecimalStrings([])).toBe('0.00');
    expect(sumDecimalStrings(['12200', '8300.50', '41600.25', '-15000.75'])).toBe('47100.00');
  });

  it('compares decimal strings across differing precision and signs', () => {
    expect(compareDecimalStrings('10.5', '10.50')).toBe(0);
    expect(compareDecimalStrings('-5.00', '2.00')).toBe(-1);
    expect(compareDecimalStrings('100.01', '100.009')).toBe(1);
    expect(compareDecimalStrings('-0.00', '0')).toBe(0);
  });

  it('computes exact percentages without float drift and guards divide-by-zero', () => {
    expect(percentOfDecimalStrings('500000', '2500000')).toBe(20);
    expect(percentOfDecimalStrings('1', '3', 2)).toBe(33.33);
    expect(percentOfDecimalStrings('2', '3', 2)).toBe(66.67);
    expect(percentOfDecimalStrings('500', '0')).toBe(0);
    expect(percentOfDecimalStrings('3000000', '2500000')).toBe(120);
  });

  it('normalizes strings for storage and rejects malformed decimals', () => {
    expect(formatDecimalForStorage(' 41600 ')).toBe('41600.00');
    expect(formatDecimalForStorage('.5')).toBe('0.50');
    expect(formatDecimalForStorage('12.345', 2)).toBe('12.35');

    for (const bad of ['', 'abc', '12.3.4', 'NaN', 'Infinity', '₹100']) {
      expect(() => addDecimalStrings(bad, '1')).toThrow(AppError);
    }
  });
});

describe('normalizeSupabaseError & isMissingSchemaError', () => {
  it('passes through existing AppError instances unchanged', () => {
    const err = new AppError({ code: 'CONFLICT', message: 'Already exists.' });
    expect(normalizeSupabaseError(err)).toBe(err);
  });

  it('maps Postgres RLS (42501) to FORBIDDEN without leaking internals', () => {
    const normalized = normalizeSupabaseError({
      code: '42501',
      message: 'new row violates row-level security policy for table "payment_records"',
    });
    expect(normalized).toBeInstanceOf(AppError);
    expect(normalized.code).toBe('FORBIDDEN');
    expect(normalized.status).toBe(403);
    expect(normalized.isRetryable).toBe(false);
    expect(normalized.message).not.toContain('payment_records');
  });

  it('maps duplicate key (23505) to CONFLICT', () => {
    const normalized = normalizeSupabaseError({
      code: '23505',
      message: 'duplicate key value violates unique constraint "invoices_org_number_key"',
    });
    expect(normalized.code).toBe('CONFLICT');
    expect(normalized.status).toBe(409);
  });

  it('maps FK (23503), CHECK (23514), and invalid UUID (22P02) to VALIDATION', () => {
    expect(normalizeSupabaseError({ code: '23503', message: 'fk' }).code).toBe('VALIDATION');
    expect(normalizeSupabaseError({ code: '23514', message: 'check' }).code).toBe('VALIDATION');
    expect(normalizeSupabaseError({ code: '22P02', message: 'uuid' }).code).toBe('VALIDATION');
  });

  it('maps PGRST116 to NOT_FOUND', () => {
    const normalized = normalizeSupabaseError({ code: 'PGRST116', message: '0 rows' });
    expect(normalized.code).toBe('NOT_FOUND');
    expect(normalized.status).toBe(404);
  });

  it('detects missing optional migration columns/RPCs via SCHEMA_MISMATCH', () => {
    for (const code of ['42703', '42P01', '42883', 'PGRST202', 'PGRST204', 'PGRST205']) {
      const normalized = normalizeSupabaseError({ code, message: 'missing object' });
      expect(normalized.code).toBe('SCHEMA_MISMATCH');
      expect(isMissingSchemaError({ code })).toBe(true);
    }
    expect(isMissingSchemaError({ code: '42501' })).toBe(false);
  });

  it('maps expired JWT / 401 to UNAUTHORIZED', () => {
    const normalized = normalizeSupabaseError({ code: 'PGRST301', message: 'JWT expired' });
    expect(normalized.code).toBe('UNAUTHORIZED');
    expect(normalized.status).toBe(401);
  });

  it('maps fetch/network failures to retryable NETWORK errors', () => {
    const normalized = normalizeSupabaseError(new TypeError('Failed to fetch'));
    expect(normalized.code).toBe('NETWORK');
    expect(normalized.isRetryable).toBe(true);
  });

  it('marks 5xx errors as retryable UNKNOWN without leaking internals', () => {
    const normalized = normalizeSupabaseError({ status: 503, message: 'upstream postgres timeout' });
    expect(normalized.code).toBe('UNKNOWN');
    expect(normalized.isRetryable).toBe(true);
    expect(normalized.message).not.toContain('postgres');
  });
});

describe('validateInput, nowIso, queryKeys & storage helpers', () => {
  it('validates input with Zod and throws structured fieldErrors on failure', () => {
    const schema = z.object({
      title: z.string().min(2, 'Title is too short'),
      amount: z.string().min(1),
    });

    expect(validateInput(schema, { title: 'Invoice #1', amount: '500.00' })).toEqual({
      title: 'Invoice #1',
      amount: '500.00',
    });

    try {
      validateInput(schema, { title: 'A', amount: '' });
      expect.fail('Expected validation error');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      const appErr = err as AppError;
      expect(appErr.code).toBe('VALIDATION');
      expect(appErr.fieldErrors?.title).toContain('Title is too short');
      expect(appErr.fieldErrors?.amount).toBeDefined();
    }
  });

  it('returns valid UTC ISO timestamp from nowIso()', () => {
    const ts = nowIso();
    expect(ts).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('sanitizes file names and builds RLS-compliant org storage paths', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('Client Brief (Final) v2.pdf')).toBe('Client-Brief-Final-v2.pdf');

    const orgId = '676acfbf-0f5f-4319-98ea-b275038c5984';
    const path = buildOrgStoragePath(orgId, '../receipts/2026', 'My Receipt.png', 'abc-123');
    expect(path).toBe(`${orgId}/receipts/2026/abc-123-My-Receipt.png`);

    expect(() => buildOrgStoragePath('not-a-uuid', 'receipts', 'test.png')).toThrow(AppError);
  });

  it('enforces MIME types and max byte limits matching 0003_storage_buckets.sql', () => {
    // Valid voice note with browser codec suffix
    expect(() =>
      validateStorageFile('voice-notes', {
        name: 'note.webm',
        size: 1024,
        type: 'audio/webm;codecs=opus',
      }),
    ).not.toThrow();

    // Oversized receipt (> 10 MB)
    expect(() =>
      validateStorageFile('receipts', {
        name: 'huge.pdf',
        size: STORAGE_BUCKETS.receipts.maxBytes + 1,
        type: 'application/pdf',
      }),
    ).toThrow(AppError);

    // Disallowed executable MIME in attachments
    expect(() =>
      validateStorageFile('attachments', {
        name: 'malware.exe',
        size: 1024,
        type: 'application/x-msdownload',
      }),
    ).toThrow(AppError);

    // Empty file rejected
    expect(() =>
      validateStorageFile('receipts', {
        name: 'empty.png',
        size: 0,
        type: 'image/png',
      }),
    ).toThrow(AppError);
  });

  it('exposes consistent org-scoped queryKeys across all 18 modules', () => {
    const orgId = 'org-resolvia';
    expect(queryKeys.tasks.list(orgId, { status: 'todo' })).toEqual([
      'tasks',
      'list',
      orgId,
      { status: 'todo' },
    ]);
    expect(queryKeys.finance.monthOverview(orgId, '2026-11')).toEqual([
      'finance',
      'month-overview',
      orgId,
      '2026-11',
    ]);
    expect(queryKeys.workflows.templates(orgId)[1]).toBe('templates');
    expect(queryKeys.workflows.runs(orgId)[1]).toBe('runs');
    expect(queryKeys.voiceNotes.all).toEqual(['voice-notes']);
    expect(queryKeys.vault.accessLogs(orgId, 'v1')).toEqual(['vault', 'access-logs', orgId, 'v1']);
  });
});
