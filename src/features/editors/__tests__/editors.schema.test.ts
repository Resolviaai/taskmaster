import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: vi.fn(),
    },
  },
}));

import {
  buildMailtoHref,
  buildTelHref,
  computePayableAllocationProgress,
  createEditorPayableSchema,
  createEditorSchema,
  recordEditorPayoutSchema,
  validatePayoutWithinRemaining,
} from '@/schemas/editors.schema';

const EDITOR_ID = '11111111-1111-4111-8111-111111111111';
const PAYABLE_ID = '22222222-2222-4222-8222-222222222222';
const ACCOUNT_ID = '33333333-3333-4333-8333-333333333333';

describe('editor & payable schema validation (ED-01 & ED-02)', () => {
  it('validates internal editor profiles cleanly', () => {
    const ok = createEditorSchema.parse({
      name: 'Kabir Sharma',
      phone: '+91 98765 43210',
      email: 'kabir@example.com',
      notes: '₹2,500 per short-form reel',
    });
    expect(ok.status).toBe('active');
    expect(ok.email).toBe('kabir@example.com');

    expect(
      createEditorSchema.safeParse({
        name: 'A',
      }).success,
    ).toBe(false);

    expect(
      createEditorSchema.safeParse({
        name: 'Kabir',
        email: 'not-an-email',
      }).success,
    ).toBe(false);
  });

  it('validates editor payables with positive BigInt decimal amount', () => {
    const ok = createEditorPayableSchema.parse({
      editor_id: EDITOR_ID,
      description: '6 reels — BlockEdge Nov batch',
      amount: '15000',
      due_date: '2026-11-25',
    });
    expect(ok.amount).toBe('15000.00');
    expect(ok.currency).toBe('INR');

    expect(
      createEditorPayableSchema.safeParse({
        editor_id: EDITOR_ID,
        description: 'Zero amount',
        amount: '0',
      }).success,
    ).toBe(false);
  });

  it('requires a financial account and valid positive amount for record payout', () => {
    const ok = recordEditorPayoutSchema.parse({
      payable_id: PAYABLE_ID,
      account_id: ACCOUNT_ID,
      amount: '10000',
      payment_date: '2026-11-18',
      payment_method: 'UPI',
    });
    expect(ok.amount).toBe('10000.00');

    expect(
      recordEditorPayoutSchema.safeParse({
        payable_id: PAYABLE_ID,
        account_id: '',
        amount: '10000',
        payment_date: '2026-11-18',
      }).success,
    ).toBe(false);
  });
});

describe('partial → paid BigInt allocation math (ED-02)', () => {
  it('keeps status pending with 0% when no payouts are allocated', () => {
    const res = computePayableAllocationProgress('15000', []);
    expect(res).toEqual({
      payableAmount: '15000.00',
      paidAmount: '0.00',
      remainingAmount: '15000.00',
      progressPercent: 0,
      derivedStatus: 'pending',
    });
  });

  it('transitions pending → partially_paid cleanly on a partial payout', () => {
    const res = computePayableAllocationProgress('15000', ['10000']);
    expect(res).toEqual({
      payableAmount: '15000.00',
      paidAmount: '10000.00',
      remainingAmount: '5000.00',
      progressPercent: 67,
      derivedStatus: 'partially_paid',
    });
  });

  it('transitions partially_paid → paid with exact BigInt paise precision (no float drift)', () => {
    const res = computePayableAllocationProgress('100.30', ['50.10', '50.20']);
    expect(res).toEqual({
      payableAmount: '100.30',
      paidAmount: '100.30',
      remainingAmount: '0.00',
      progressPercent: 100,
      derivedStatus: 'paid',
    });
  });

  it('prevents over-payout beyond remaining balance by even 0.01', () => {
    expect(validatePayoutWithinRemaining('5000.00', '5000.00').valid).toBe(true);
    expect(validatePayoutWithinRemaining('4999.99', '5000.00').valid).toBe(true);
    expect(validatePayoutWithinRemaining('5000.01', '5000.00').valid).toBe(false);
    expect(validatePayoutWithinRemaining('0', '5000.00').valid).toBe(false);
    expect(validatePayoutWithinRemaining('abc', '5000.00').valid).toBe(false);
  });
});

describe('contact quick-action link sanitizers', () => {
  it('builds safe tel: and mailto: hrefs and returns null for empty/invalid values', () => {
    expect(buildTelHref('+91 98765-43210')).toBe('tel:+919876543210');
    expect(buildTelHref('123')).toBeNull();
    expect(buildTelHref(null)).toBeNull();

    expect(buildMailtoHref('  editor@resolvia.in ')).toBe('mailto:editor@resolvia.in');
    expect(buildMailtoHref('javascript:alert(1)')).toBeNull();
    expect(buildMailtoHref('')).toBeNull();
  });
});
