import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
    storage: { from: vi.fn() },
  },
}));

import {
  clientStatusChangeSchema,
  createClientContactSchema,
  createClientNoteSchema,
  createClientRateSchema,
  createClientSchema,
  updateClientSchema,
} from '@/schemas/clients.schema';
import {
  computeClientInvoicedFinancials,
  formatClientRate,
  getClientMonogram,
  sortClients,
} from '@/features/clients/utils';

describe('Clients Zod schemas', () => {
  it('validates fast-capture client creation with default status="prospect"', () => {
    const parsed = createClientSchema.parse({
      name: '  BlockEdge  ',
      company_name: '',
      email: '  ',
      industry: 'Crypto',
    });

    expect(parsed.name).toBe('BlockEdge');
    expect(parsed.status).toBe('prospect');
    expect(parsed.company_name).toBeNull();
    expect(parsed.email).toBeNull();
    expect(parsed.industry).toBe('Crypto');
  });

  it('rejects empty client name and invalid email addresses', () => {
    expect(createClientSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(
      createClientSchema.safeParse({ name: 'Acme', email: 'not-an-email' }).success,
    ).toBe(false);
    expect(
      createClientSchema.safeParse({ name: 'Acme', status: 'pipeline' }).success,
    ).toBe(false);
  });

  it('requires at least one field in updateClientSchema', () => {
    expect(updateClientSchema.safeParse({}).success).toBe(false);
    expect(updateClientSchema.safeParse({ status: 'active' }).success).toBe(true);
  });

  it('validates client contact with default is_primary=false', () => {
    const parsed = createClientContactSchema.parse({
      name: 'Maya Lin',
      email: 'maya@blockedge.io',
      designation: 'Producer',
    });
    expect(parsed.is_primary).toBe(false);
    expect(parsed.email).toBe('maya@blockedge.io');

    const primary = createClientContactSchema.parse({
      name: 'Alex Carter',
      is_primary: true,
    });
    expect(primary.is_primary).toBe(true);

    expect(createClientContactSchema.safeParse({ name: '' }).success).toBe(false);
  });

  it('validates client notes and rejects whitespace-only notes', () => {
    expect(createClientNoteSchema.safeParse({ content: '   ' }).success).toBe(false);
    const parsed = createClientNoteSchema.parse({ content: '  Sent Q4 deck  ' });
    expect(parsed.content).toBe('Sent Q4 deck');
  });

  it('defaults client rate currency to USD and pricing_unit to minute, enforcing amount >= 0', () => {
    const parsed = createClientRateSchema.parse({
      service_name: 'YouTube edit',
      amount: '120',
    });
    expect(parsed.currency).toBe('USD');
    expect(parsed.pricing_unit).toBe('minute');
    expect(parsed.amount).toBe('120');

    const inrRate = createClientRateSchema.parse({
      service_name: 'Short-form reel',
      amount: '2500.50',
      currency: 'inr',
      pricing_unit: 'video',
      effective_from: '2026-11-01',
      effective_until: '2026-12-31',
    });
    expect(inrRate.currency).toBe('INR');

    // Negative amounts rejected
    expect(
      createClientRateSchema.safeParse({ service_name: 'Edit', amount: '-10' }).success,
    ).toBe(false);

    // Non-numeric amount rejected
    expect(
      createClientRateSchema.safeParse({ service_name: 'Edit', amount: '$120' }).success,
    ).toBe(false);

    // effective_until earlier than effective_from rejected
    expect(
      createClientRateSchema.safeParse({
        service_name: 'Edit',
        amount: '100',
        effective_from: '2026-11-20',
        effective_until: '2026-11-10',
      }).success,
    ).toBe(false);
  });

  it('validates client status transitions with optional notes', () => {
    const parsed = clientStatusChangeSchema.parse({
      old_status: 'prospect',
      new_status: 'active',
      notes: 'Signed retainer agreement',
    });
    expect(parsed.old_status).toBe('prospect');
    expect(parsed.new_status).toBe('active');
    expect(parsed.notes).toBe('Signed retainer agreement');

    expect(
      clientStatusChangeSchema.safeParse({ new_status: 'invalid_status' }).success,
    ).toBe(false);
  });
});

describe('Monogram generation, sorting & multi-currency rate formatting', () => {
  it('generates clean monograms matching Reference Screen 3', () => {
    expect(getClientMonogram('BlockEdge')).toBe('BE');
    expect(getClientMonogram('WealthScript')).toBe('WS');
    expect(getClientMonogram('Acme Corp')).toBe('AC');
    expect(getClientMonogram('North Star Media')).toBe('NM');
    expect(getClientMonogram('Stripe')).toBe('ST');
    expect(getClientMonogram('A')).toBe('A');
    expect(getClientMonogram('', 'Resolvia Labs')).toBe('RL');
    expect(getClientMonogram('', '')).toBe('—');
  });

  it('sorts clients by lifecycle priority then alphabetically', () => {
    const sorted = sortClients([
      { name: 'Zeta', status: 'lost' },
      { name: 'Beta', status: 'active' },
      { name: 'Alpha', status: 'active' },
      { name: 'Gamma', status: 'prospect' },
      { name: 'Delta', status: 'paused' },
      { name: 'Omega', status: 'completed' },
    ]);

    expect(sorted.map((c) => c.name)).toEqual([
      'Alpha',
      'Beta',
      'Gamma',
      'Delta',
      'Omega',
      'Zeta',
    ]);
  });

  it('formats client rates using each rate own currency (never assuming INR)', () => {
    expect(formatClientRate({ amount: '120.00', currency: 'USD', pricing_unit: 'minute' })).toBe(
      'USD 120 / minute',
    );
    expect(formatClientRate({ amount: '120.50', currency: 'USD', pricing_unit: 'minute' })).toBe(
      'USD 120.50 / minute',
    );
    expect(formatClientRate({ amount: '250000', currency: 'INR', pricing_unit: 'month' })).toBe(
      'INR 2,50,000 / month',
    );
  });
});

describe('BigInt Outstanding (invoiced) calculation', () => {
  it('computes exact BigInt outstanding balances with zero floating-point drift', () => {
    const result = computeClientInvoicedFinancials(
      [
        { id: 'inv-1', currency: 'USD', status: 'partially_paid', total_amount: '100.30' },
        { id: 'inv-2', currency: 'USD', status: 'overdue', total_amount: '50.00' },
      ],
      [
        { invoice_id: 'inv-1', amount: '0.10', payment_status: 'completed', payment_currency: 'USD' },
        { invoice_id: 'inv-1', amount: '0.20', payment_status: 'completed', payment_currency: 'USD' },
      ],
    );

    // 100.30 - (0.10 + 0.20) = 100.00 exact (no 99.99999999999999 float bug)
    expect(result.byInvoiceId['inv-1']?.allocatedAmount).toBe('0.30');
    expect(result.byInvoiceId['inv-1']?.outstandingAmount).toBe('100.00');
    expect(result.byInvoiceId['inv-2']?.outstandingAmount).toBe('50.00');

    expect(result.outstandingByCurrency).toEqual([
      { currency: 'USD', outstandingAmount: '150.00', openInvoiceCount: 2 },
    ]);
    expect(result.receivedByCurrency).toEqual([{ currency: 'USD', amount: '0.30' }]);
  });

  it('excludes pending, failed, and refunded payments from reducing outstanding', () => {
    const result = computeClientInvoicedFinancials(
      [{ id: 'inv-1', currency: 'INR', status: 'sent', total_amount: '15000.00' }],
      [
        { invoice_id: 'inv-1', amount: '5000.00', payment_status: 'pending', payment_currency: 'INR' },
        { invoice_id: 'inv-1', amount: '5000.00', payment_status: 'failed', payment_currency: 'INR' },
        { invoice_id: 'inv-1', amount: '5000.00', payment_status: 'refunded', payment_currency: 'INR' },
        { invoice_id: 'inv-1', amount: '2500.00', payment_status: 'completed', payment_currency: 'INR' },
      ],
    );

    expect(result.byInvoiceId['inv-1']?.allocatedAmount).toBe('2500.00');
    expect(result.byInvoiceId['inv-1']?.outstandingAmount).toBe('12500.00');
    expect(result.outstandingByCurrency).toEqual([
      { currency: 'INR', outstandingAmount: '12500.00', openInvoiceCount: 1 },
    ]);
  });

  it('excludes draft, paid, and cancelled invoices from Outstanding (invoiced) and separates multi-currency totals', () => {
    const result = computeClientInvoicedFinancials(
      [
        { id: 'inv-draft', currency: 'USD', status: 'draft', total_amount: '999.00' },
        { id: 'inv-cancelled', currency: 'USD', status: 'cancelled', total_amount: '500.00' },
        { id: 'inv-paid', currency: 'INR', status: 'paid', total_amount: '41600.00' },
        { id: 'inv-open-usd', currency: 'USD', status: 'sent', total_amount: '1200.00' },
        { id: 'inv-open-inr', currency: 'INR', status: 'partially_paid', total_amount: '50000.00' },
      ],
      [
        { invoice_id: 'inv-paid', amount: '41600.00', payment_status: 'completed', payment_currency: 'INR' },
        { invoice_id: 'inv-open-inr', amount: '12500.50', payment_status: 'completed', payment_currency: 'INR' },
      ],
    );

    // USD and INR are kept strictly separate — never summed across currencies
    expect(result.outstandingByCurrency).toEqual([
      { currency: 'INR', outstandingAmount: '37499.50', openInvoiceCount: 1 },
      { currency: 'USD', outstandingAmount: '1200.00', openInvoiceCount: 1 },
    ]);
    expect(result.receivedByCurrency).toEqual([{ currency: 'INR', amount: '54100.50' }]);
    expect(result.byInvoiceId['inv-draft']?.isOpen).toBe(false);
    expect(result.byInvoiceId['inv-cancelled']?.outstandingAmount).toBe('0.00');
  });

  it('clamps over-allocated open invoice outstanding at 0.00', () => {
    const result = computeClientInvoicedFinancials(
      [{ id: 'inv-over', currency: 'USD', status: 'sent', total_amount: '100.00' }],
      [{ invoice_id: 'inv-over', amount: '150.00', payment_status: 'completed', payment_currency: 'USD' }],
    );

    expect(result.byInvoiceId['inv-over']?.outstandingAmount).toBe('0.00');
    expect(result.outstandingByCurrency).toEqual([
      { currency: 'USD', outstandingAmount: '0.00', openInvoiceCount: 1 },
    ]);
  });
});
