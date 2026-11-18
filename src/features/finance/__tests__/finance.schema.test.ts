import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: vi.fn(),
    },
  },
}));

import {
  buildDuplicateGuardSignature,
  buildMonthOptions,
  computeInvoiceTotals,
  createAccountSchema,
  createExpenseSchema,
  createFounderTransactionSchema,
  createInvoiceSchema,
  createJournalEntrySchema,
  createPaymentAllocationSchema,
  createTransactionSchema,
  evaluateJournalBalance,
  formatSignedPaymentAmount,
  getMonthWindow,
  getPaymentSignPresentation,
  multiplyDecimalStrings,
  resolveBalanceDirection,
  reverseTransactionSchema,
} from '@/schemas/finance.schema';

const ACC_A = '11111111-1111-4111-8111-111111111111';
const ACC_B = '22222222-2222-4222-8222-222222222222';
const CLIENT_ID = '33333333-3333-4333-8333-333333333333';
const PAYMENT_ID = '44444444-4444-4444-8444-444444444444';
const INVOICE_ID = '55555555-5555-4555-8555-555555555555';
const FOUNDER_ID = '66666666-6666-4666-8666-666666666666';

describe('transaction schema validation (F-02 & F-03)', () => {
  it('accepts a valid positive decimal transaction and normalizes amount to 2 decimals', () => {
    const parsed = createTransactionSchema.parse({
      payment_type: 'client_payment',
      amount: '12200',
      payment_date: '2026-11-15',
      account_id: ACC_A,
      description: 'Client Payment — BlockEdge',
    });

    expect(parsed.amount).toBe('12200.00');
    expect(parsed.currency).toBe('INR');
    expect(parsed.status).toBe('completed');
    expect(parsed.confirm_duplicate).toBe(false);
  });

  it('rejects zero, negative, malformed, or overly precise amounts', () => {
    for (const badAmount of ['0', '0.00', '-500', 'abc', '₹1200', '12.34567', '']) {
      const res = createTransactionSchema.safeParse({
        payment_type: 'company_expense',
        amount: badAmount,
        payment_date: '2026-11-15',
      });
      expect(res.success).toBe(false);
    }
  });

  it('rejects invalid payment types and malformed dates', () => {
    expect(
      createTransactionSchema.safeParse({
        payment_type: 'crypto_airdrop',
        amount: '100',
        payment_date: '2026-11-15',
      }).success,
    ).toBe(false);

    expect(
      createTransactionSchema.safeParse({
        payment_type: 'client_payment',
        amount: '100',
        payment_date: '15-11-2026',
      }).success,
    ).toBe(false);
  });

  it('enforces reversal reason length (at least 3 characters)', () => {
    expect(
      reverseTransactionSchema.safeParse({
        payment_id: PAYMENT_ID,
        reason: 'no',
      }).success,
    ).toBe(false);

    const ok = reverseTransactionSchema.parse({
      payment_id: PAYMENT_ID,
      reason: '  Wrong amount entered  ',
    });
    expect(ok.reason).toBe('Wrong amount entered');
  });
});

describe('duplicate guard signature (F-02)', () => {
  it('normalizes equivalent decimal representations to identical signatures', () => {
    const sigA = buildDuplicateGuardSignature({
      payment_type: 'client_payment',
      amount: '12200',
      payment_date: '2026-11-15',
      account_id: ACC_A,
    });
    const sigB = buildDuplicateGuardSignature({
      payment_type: 'client_payment',
      amount: '12200.00',
      payment_date: '2026-11-15',
      account_id: ACC_A,
    });
    expect(sigA).toBe(sigB);
    expect(sigA).toBe(`client_payment|12200.00|2026-11-15|${ACC_A}`);
  });

  it('distinguishes transactions by type, amount, date, or account', () => {
    const base = buildDuplicateGuardSignature({
      payment_type: 'company_expense',
      amount: '5000',
      payment_date: '2026-11-15',
      account_id: ACC_A,
    });

    expect(
      buildDuplicateGuardSignature({
        payment_type: 'editor_payment',
        amount: '5000',
        payment_date: '2026-11-15',
        account_id: ACC_A,
      }),
    ).not.toBe(base);

    expect(
      buildDuplicateGuardSignature({
        payment_type: 'company_expense',
        amount: '5000.01',
        payment_date: '2026-11-15',
        account_id: ACC_A,
      }),
    ).not.toBe(base);

    expect(
      buildDuplicateGuardSignature({
        payment_type: 'company_expense',
        amount: '5000',
        payment_date: '2026-11-16',
        account_id: ACC_A,
      }),
    ).not.toBe(base);

    expect(
      buildDuplicateGuardSignature({
        payment_type: 'company_expense',
        amount: '5000',
        payment_date: '2026-11-15',
        account_id: null,
      }),
    ).toBe('company_expense|5000.00|2026-11-15|no-account');
  });
});

describe('balanced double-entry journal BigInt validation (F-04)', () => {
  it('validates exact decimal equality without floating-point drift (0.1 + 0.2 === 0.30)', () => {
    const balance = evaluateJournalBalance([
      { debit: '0.1', credit: '0' },
      { debit: '0.2', credit: '0' },
      { debit: '0', credit: '0.30' },
    ]);

    expect(balance.totalDebit).toBe('0.30');
    expect(balance.totalCredit).toBe('0.30');
    expect(balance.difference).toBe('0.00');
    expect(balance.isBalanced).toBe(true);

    const parsed = createJournalEntrySchema.safeParse({
      entry_date: '2026-11-15',
      description: 'Split paise test',
      lines: [
        { account_id: ACC_A, debit: '0.1', credit: '0' },
        { account_id: ACC_A, debit: '0.2', credit: '0' },
        { account_id: ACC_B, debit: '0', credit: '0.30' },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects unbalanced journal entries, zero totals, single lines, and dual debit+credit lines', () => {
    // Unbalanced
    expect(
      createJournalEntrySchema.safeParse({
        entry_date: '2026-11-15',
        description: 'Unbalanced entry',
        lines: [
          { account_id: ACC_A, debit: '1000', credit: '0' },
          { account_id: ACC_B, debit: '0', credit: '999.99' },
        ],
      }).success,
    ).toBe(false);

    // Zero total
    expect(
      evaluateJournalBalance([
        { debit: '0', credit: '0' },
        { debit: '0', credit: '0' },
      ]).isBalanced,
    ).toBe(false);

    // Fewer than 2 lines
    expect(
      createJournalEntrySchema.safeParse({
        entry_date: '2026-11-15',
        description: 'Single line',
        lines: [{ account_id: ACC_A, debit: '500', credit: '0' }],
      }).success,
    ).toBe(false);

    // Both debit and credit on the same line
    expect(
      createJournalEntrySchema.safeParse({
        entry_date: '2026-11-15',
        description: 'Both debit and credit on one line',
        lines: [
          { account_id: ACC_A, debit: '500', credit: '500' },
          { account_id: ACC_B, debit: '0', credit: '0' },
        ],
      }).success,
    ).toBe(false);
  });
});

describe('signed amount formatting rules (finance.md §4 & DESIGN-SYSTEM §2.7)', () => {
  it('renders income types with explicit "+" prefix and positive green tone', () => {
    expect(getPaymentSignPresentation('client_payment')).toEqual({
      signMode: 'positive',
      prefix: '+',
      tone: 'positive',
      iconTint: 'green',
      isFlowIncluded: true,
    });
    expect(formatSignedPaymentAmount('12200', 'INR', 'client_payment')).toBe('+ ₹12,200');
    expect(formatSignedPaymentAmount('8300', 'INR', 'company_income')).toBe('+ ₹8,300');
  });

  it('renders outflow types with explicit "−" minus sign and negative red tone', () => {
    expect(getPaymentSignPresentation('editor_payment')).toEqual({
      signMode: 'negative',
      prefix: '−',
      tone: 'negative',
      iconTint: 'red',
      isFlowIncluded: true,
    });
    expect(formatSignedPaymentAmount('15000', 'INR', 'editor_payment')).toBe('− ₹15,000');
    expect(formatSignedPaymentAmount('33300.50', 'INR', 'company_expense')).toBe('− ₹33,300.50');
  });

  it('renders transfer, founder_transaction, and other unsigned with neutral styling', () => {
    for (const neutralType of ['transfer', 'founder_transaction', 'other'] as const) {
      const pres = getPaymentSignPresentation(neutralType);
      expect(pres.signMode).toBe('none');
      expect(pres.prefix).toBe('');
      expect(pres.tone).toBe('neutral');
      expect(pres.iconTint).toBe('neutral');
      expect(pres.isFlowIncluded).toBe(false);
    }

    const formattedTransfer = formatSignedPaymentAmount('50000', 'INR', 'transfer');
    expect(formattedTransfer).toBe('₹50,000');
    expect(formattedTransfer.startsWith('+')).toBe(false);
    expect(formattedTransfer.startsWith('−')).toBe(false);
    expect(formattedTransfer.startsWith('-')).toBe(false);
  });

  it('respects non-INR currencies honestly without forcing ₹', () => {
    expect(formatSignedPaymentAmount('1250', 'USD', 'client_payment')).toBe('+ $1,250');
    expect(formatSignedPaymentAmount('2500000', 'INR', 'company_income')).toBe('+ ₹25,00,000');
  });

  it('resolves account balance directions accurately', () => {
    expect(resolveBalanceDirection('client_payment')).toBe('inflow');
    expect(resolveBalanceDirection('company_expense')).toBe('outflow');
    expect(resolveBalanceDirection('transfer')).toBe('neutral');
    expect(resolveBalanceDirection('founder_transaction', 'outflow')).toBe('outflow');
    expect(resolveBalanceDirection('founder_transaction', 'inflow')).toBe('inflow');
  });
});

describe('invoices, accounts, expenses, founder tx, and month windows', () => {
  it('multiplies invoice line items and totals purely with BigInt (zero float drift)', () => {
    expect(multiplyDecimalStrings('3', '19.99')).toBe('59.97');
    expect(multiplyDecimalStrings('2.5', '120.50')).toBe('301.25');

    const totals = computeInvoiceTotals(
      [
        { quantity: '4', unit_price: '250.50' },
        { quantity: '1.5', unit_price: '100.00' },
      ],
      '50.00',
      '25.00',
    );
    expect(totals.lineAmounts).toEqual(['1002.00', '150.00']);
    expect(totals.subtotal).toBe('1152.00');
    expect(totals.total_amount).toBe('1177.00');
  });

  it('defaults invoice currency to USD and guards against excessive discount', () => {
    const ok = createInvoiceSchema.parse({
      client_id: CLIENT_ID,
      invoice_number: 'INV-2026-001',
      issue_date: '2026-11-15',
      items: [{ description: 'YouTube edit package', quantity: '4', unit_price: '300' }],
    });
    expect(ok.currency).toBe('USD');

    const badDiscount = createInvoiceSchema.safeParse({
      client_id: CLIENT_ID,
      invoice_number: 'INV-2026-002',
      issue_date: '2026-11-15',
      discount_amount: '500',
      items: [{ description: 'Short edit', quantity: '1', unit_price: '100' }],
    });
    expect(badDiscount.success).toBe(false);
  });

  it('enforces XOR invoice/editor_payable target on payment allocations', () => {
    expect(
      createPaymentAllocationSchema.safeParse({
        payment_id: PAYMENT_ID,
        invoice_id: INVOICE_ID,
        amount: '500',
      }).success,
    ).toBe(true);

    expect(
      createPaymentAllocationSchema.safeParse({
        payment_id: PAYMENT_ID,
        amount: '500',
      }).success,
    ).toBe(false);

    expect(
      createPaymentAllocationSchema.safeParse({
        payment_id: PAYMENT_ID,
        invoice_id: INVOICE_ID,
        editor_payable_id: ACC_B,
        amount: '500',
      }).success,
    ).toBe(false);
  });

  it('validates accounts, expenses, and founder transactions', () => {
    expect(
      createAccountSchema.parse({
        name: 'HDFC Current',
        account_type: 'bank',
        opening_balance: '100000',
      }).opening_balance,
    ).toBe('100000.00');

    expect(
      createExpenseSchema.parse({
        description: 'Adobe CC',
        amount: '4500',
        expense_date: '2026-11-10',
      }).status,
    ).toBe('recorded');

    expect(
      createFounderTransactionSchema.parse({
        founder_id: FOUNDER_ID,
        transaction_type: 'withdrawal',
        amount: '25000',
        transaction_date: '2026-11-12',
      }).amount,
    ).toBe('25000.00');
  });

  it('computes accurate month boundaries and picker options across year rollovers', () => {
    const dec = getMonthWindow('2026-12');
    expect(dec.monthStart).toBe('2026-12-01');
    expect(dec.monthEnd).toBe('2027-01-01');
    expect(dec.daysInMonth).toBe(31);
    expect(dec.shortLabel).toBe('Dec 2026');

    const leapFeb = getMonthWindow('2028-02');
    expect(leapFeb.daysInMonth).toBe(29);

    const opts = buildMonthOptions('2026-11', '2026-08-12');
    expect(opts[0]?.monthKey).toBe('2026-11');
    expect(opts.length).toBeGreaterThanOrEqual(12);
    expect(opts.some((m) => m.monthKey === '2026-08')).toBe(true);
  });
});
