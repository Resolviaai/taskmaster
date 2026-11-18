import { z } from 'zod';

import {
  addDecimalStrings,
  compareDecimalStrings,
  formatDecimalForStorage,
  subDecimalStrings,
  sumDecimalStrings,
} from '@/lib/api';
import {
  companyExpenseStatusSchema,
  financialAccountTypeSchema,
  financialCategoryTypeSchema,
  founderTransactionTypeSchema,
  invoiceStatusSchema,
  paymentStatusSchema,
  paymentTypeSchema,
  type PaymentStatus,
  type PaymentType,
} from '@/schemas/enums';

/* ========================================================================== */
/* Reusable Primitives & BigInt Decimal Helpers                               */
/* ========================================================================== */

const POSITIVE_DECIMAL_REGEX = /^\d+(?:\.\d{1,4})?$/;
const SIGNED_DECIMAL_REGEX = /^-?\d+(?:\.\d{1,4})?$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;

export const COMMON_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'] as const;

export const PAYMENT_METHODS = [
  'Bank transfer',
  'UPI',
  'Wire / SWIFT',
  'Wise / Payoneer',
  'Cash',
  'Card',
  'Cheque',
  'Other',
] as const;

export const BALANCE_DIRECTIONS = ['inflow', 'outflow', 'neutral'] as const;
export const balanceDirectionSchema = z.enum(BALANCE_DIRECTIONS);
export type BalanceDirection = z.infer<typeof balanceDirectionSchema>;

/** Validates a strictly positive decimal string (> 0) without JS float parsing. */
export const positiveAmountSchema = z
  .string()
  .trim()
  .superRefine((v, ctx) => {
    if (!POSITIVE_DECIMAL_REGEX.test(v)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid positive amount (up to 4 decimal places).',
      });
      return;
    }
    if (compareDecimalStrings(v, '0') <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Amount must be greater than zero.',
      });
    }
  })
  .transform((v) => formatDecimalForStorage(v, 2));

/** Validates a non-negative decimal string (>= 0). */
export const nonNegativeAmountSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || POSITIVE_DECIMAL_REGEX.test(v), {
    message: 'Enter a valid non-negative amount (up to 4 decimal places).',
  })
  .transform((v) => (v === '' ? '0.00' : formatDecimalForStorage(v, 2)));

/** Validates a signed decimal string (for account opening balances, e.g., credit cards). */
export const signedAmountSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || SIGNED_DECIMAL_REGEX.test(v), {
    message: 'Enter a valid numeric balance (up to 4 decimal places).',
  })
  .transform((v) => (v === '' ? '0.00' : formatDecimalForStorage(v, 2)));

/** Validates a positive quantity string (> 0, supports fractional units like hours/minutes). */
export const positiveQuantitySchema = z
  .string()
  .trim()
  .superRefine((v, ctx) => {
    if (!POSITIVE_DECIMAL_REGEX.test(v)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Quantity must be a positive number.',
      });
      return;
    }
    if (compareDecimalStrings(v, '0') <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Quantity must be greater than zero.',
      });
    }
  });

export const isoDateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_REGEX, 'Date must be in YYYY-MM-DD format.');

export const optionalIsoDateSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (!v ? null : v))
  .refine((v) => v === null || ISO_DATE_REGEX.test(v), {
    message: 'Date must be in YYYY-MM-DD format.',
  });

export const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(CURRENCY_REGEX, 'Currency must be a 3-letter ISO code (e.g. INR, USD).');

const optionalTextSchema = z
  .string()
  .trim()
  .max(1000, 'Text is too long.')
  .optional()
  .nullable()
  .transform((v) => (!v ? null : v));

const optionalUuidSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (!v ? null : v))
  .refine((v) => v === null || z.string().uuid().safeParse(v).success, {
    message: 'Invalid reference identifier.',
  });

/**
 * Exact BigInt multiplication of two decimal strings (zero IEEE-754 float math).
 * Used for invoice line items (`quantity * unit_price`).
 */
export function multiplyDecimalStrings(a: string, b: string, scale = 2): string {
  const parseParts = (raw: string): { value: bigint; scale: number } => {
    const clean = raw.trim().replace(/\u2212/g, '-');
    const match = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(clean);
    if (!match) {
      throw new Error(`Invalid decimal string: "${raw}"`);
    }
    const sign = match[1] === '-' ? -1n : 1n;
    const intPart = match[2] ?? '0';
    const fracPart = match[3] ?? match[4] ?? '';
    const mag = BigInt(`${intPart}${fracPart}`);
    return { value: mag === 0n ? 0n : sign * mag, scale: fracPart.length };
  };

  const pa = parseParts(a);
  const pb = parseParts(b);
  const product = pa.value * pb.value;
  const prodScale = pa.scale + pb.scale;

  let rescaled: bigint;
  if (prodScale === scale) {
    rescaled = product;
  } else if (prodScale < scale) {
    rescaled = product * 10n ** BigInt(scale - prodScale);
  } else {
    const divisor = 10n ** BigInt(prodScale - scale);
    const half = divisor / 2n;
    const negative = product < 0n;
    const absProd = negative ? -product : product;
    const rounded = (absProd + half) / divisor;
    rescaled = rounded === 0n ? 0n : negative ? -rounded : rounded;
  }

  const negative = rescaled < 0n;
  const absVal = negative ? -rescaled : rescaled;
  const prefix = negative && absVal > 0n ? '-' : '';
  if (scale === 0) return `${prefix}${absVal.toString()}`;

  const digits = absVal.toString().padStart(scale + 1, '0');
  const splitIdx = digits.length - scale;
  return `${prefix}${digits.slice(0, splitIdx)}.${digits.slice(splitIdx)}`;
}

/* ========================================================================== */
/* Financial Presentation & Guard Helpers (Pure, Zero Float Math)             */
/* ========================================================================== */

export interface PaymentSignPresentation {
  /** Sign mode for `<Money sign={...} />`. */
  signMode: 'positive' | 'negative' | 'none';
  /** Explicit sign prefix (`+`, `−`, or empty string for neutral/transfer). */
  prefix: '+' | '−' | '';
  /** Semantic visual tone. */
  tone: 'positive' | 'negative' | 'neutral';
  /** IconTile tint per finance.md §4. */
  iconTint: 'green' | 'red' | 'neutral';
  /** Whether this payment_type counts toward monthly income or paid expenses. */
  isFlowIncluded: boolean;
}

/**
 * Canonical sign & tint rules per `docs/design/pages/finance.md` §4:
 * - `client_payment` / `company_income` → `+` green
 * - `company_expense` / `editor_payment` → `−` red
 * - `transfer` / `founder_transaction` / `other` → NO sign, neutral styling
 */
export function getPaymentSignPresentation(
  paymentType: PaymentType | string,
  _status?: PaymentStatus | string,
): PaymentSignPresentation {
  switch (paymentType) {
    case 'client_payment':
    case 'company_income':
      return {
        signMode: 'positive',
        prefix: '+',
        tone: 'positive',
        iconTint: 'green',
        isFlowIncluded: true,
      };
    case 'company_expense':
    case 'editor_payment':
      return {
        signMode: 'negative',
        prefix: '−',
        tone: 'negative',
        iconTint: 'red',
        isFlowIncluded: true,
      };
    default:
      return {
        signMode: 'none',
        prefix: '',
        tone: 'neutral',
        iconTint: 'neutral',
        isFlowIncluded: false,
      };
  }
}

/**
 * Formats a ledger amount with its canonical sign prefix (`+ ₹12,200`,
 * `− ₹15,000`, or unsigned `₹5,000` for transfers) respecting each row's
 * own currency. Parsing is strictly for `Intl.NumberFormat` display only.
 */
export function formatSignedPaymentAmount(
  amount: string,
  currency: string,
  paymentType: PaymentType | string,
): string {
  const cleanCurrency = currency.trim().toUpperCase() || 'INR';
  const normalized = formatDecimalForStorage(amount, 2);
  const hasCents = !normalized.endsWith('.00');
  const displayValue = Number.parseFloat(normalized);
  if (!Number.isFinite(displayValue)) return '—';

  const locale = cleanCurrency === 'INR' ? 'en-IN' : 'en-US';
  const magnitude = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: cleanCurrency,
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(Math.abs(displayValue));

  const { prefix } = getPaymentSignPresentation(paymentType);
  return prefix ? `${prefix} ${magnitude}` : magnitude;
}

/**
 * Canonical duplicate-guard key for `(payment_type, amount, payment_date, account_id)`.
 * Normalizes amount to fixed 2-decimal BigInt string so `"12200"` and `"12200.00"` match.
 */
export function buildDuplicateGuardSignature(input: {
  payment_type: string;
  amount: string;
  payment_date: string;
  account_id?: string | null;
}): string {
  const normalizedAmount = formatDecimalForStorage(input.amount, 2);
  const accountKey = input.account_id?.trim() || 'no-account';
  return `${input.payment_type}|${normalizedAmount}|${input.payment_date.trim()}|${accountKey}`;
}

/**
 * Computes balance delta sign for an account given a payment type and optional
 * explicit balance direction (used for `founder_transaction`/`other`).
 */
export function resolveBalanceDirection(
  paymentType: PaymentType | string,
  explicitDirection?: BalanceDirection | null,
): BalanceDirection {
  if (paymentType === 'client_payment' || paymentType === 'company_income') return 'inflow';
  if (paymentType === 'company_expense' || paymentType === 'editor_payment') return 'outflow';
  if (explicitDirection === 'inflow' || explicitDirection === 'outflow') return explicitDirection;
  return 'neutral';
}

/* ========================================================================== */
/* Asia/Kolkata Month Window Utilities                                        */
/* ========================================================================== */

export interface MonthWindow {
  /** 'YYYY-MM' */
  monthKey: string;
  /** 'YYYY-MM-01' (inclusive start) */
  monthStart: string;
  /** 'YYYY-MM-01' of next month (exclusive end) */
  monthEnd: string;
  /** Number of calendar days in this month */
  daysInMonth: number;
  /** e.g. 'November 2026' */
  label: string;
  /** e.g. 'Nov 2026' */
  shortLabel: string;
}

export function getMonthWindow(monthKey: string): MonthWindow {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  const now = new Date();
  const year = match ? Number.parseInt(match[1]!, 10) : now.getUTCFullYear();
  const month = match ? Number.parseInt(match[2]!, 10) : now.getUTCMonth() + 1;

  const clampedMonth = Math.max(1, Math.min(12, month));
  const paddedMonth = String(clampedMonth).padStart(2, '0');
  const nextYear = clampedMonth === 12 ? year + 1 : year;
  const nextMonth = clampedMonth === 12 ? 1 : clampedMonth + 1;
  const paddedNextMonth = String(nextMonth).padStart(2, '0');

  const daysInMonth = new Date(Date.UTC(year, clampedMonth, 0)).getUTCDate();
  const anchor = new Date(Date.UTC(year, clampedMonth - 1, 15));

  const label = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(anchor);

  const shortLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    year: 'numeric',
  }).format(anchor);

  return {
    monthKey: `${year}-${paddedMonth}`,
    monthStart: `${year}-${paddedMonth}-01`,
    monthEnd: `${nextYear}-${paddedNextMonth}-01`,
    daysInMonth,
    label,
    shortLabel,
  };
}

/**
 * Generates descending month options from `currentMonthKey` back to
 * `earliestDateKey` (or 12 months back when no historical records exist).
 */
export function buildMonthOptions(
  currentMonthKey: string,
  earliestDateKey?: string | null,
): MonthWindow[] {
  const curMatch = /^(\d{4})-(\d{2})$/.exec(currentMonthKey);
  if (!curMatch) return [getMonthWindow(currentMonthKey)];

  const curYear = Number.parseInt(curMatch[1]!, 10);
  const curMonth = Number.parseInt(curMatch[2]!, 10);

  let startYear = curYear;
  let startMonth = curMonth - 11;
  while (startMonth <= 0) {
    startMonth += 12;
    startYear -= 1;
  }

  if (earliestDateKey) {
    const earlyMatch = /^(\d{4})-(\d{2})/.exec(earliestDateKey);
    if (earlyMatch) {
      const ey = Number.parseInt(earlyMatch[1]!, 10);
      const em = Number.parseInt(earlyMatch[2]!, 10);
      if (ey < startYear || (ey === startYear && em < startMonth)) {
        startYear = ey;
        startMonth = em;
      }
    }
  }

  const options: MonthWindow[] = [];
  let y = curYear;
  let m = curMonth;
  let guard = 0;
  while ((y > startYear || (y === startYear && m >= startMonth)) && guard < 120) {
    options.push(getMonthWindow(`${y}-${String(m).padStart(2, '0')}`));
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
    guard += 1;
  }
  return options;
}

/* ========================================================================== */
/* 1. Payment / Transaction Schemas                                           */
/* ========================================================================== */

export const createTransactionSchema = z.object({
  payment_type: paymentTypeSchema,
  amount: positiveAmountSchema,
  currency: currencySchema.default('INR'),
  payment_date: isoDateSchema,
  account_id: optionalUuidSchema,
  payment_method: optionalTextSchema,
  transaction_reference: optionalTextSchema,
  status: paymentStatusSchema.default('completed'),
  description: optionalTextSchema,
  notes: optionalTextSchema,
  balance_direction: balanceDirectionSchema.optional().nullable(),
  /** Explicitly true when the user acknowledged a duplicate warning. */
  confirm_duplicate: z.boolean().optional().default(false),
});

export type CreateTransactionInput = z.input<typeof createTransactionSchema>;
export type ValidatedTransactionInput = z.output<typeof createTransactionSchema>;

export const reverseTransactionSchema = z.object({
  payment_id: z.string().uuid('Invalid payment identifier.'),
  reason: z
    .string()
    .trim()
    .min(3, 'Enter a reversal reason (at least 3 characters).')
    .max(500, 'Reversal reason must be 500 characters or fewer.'),
});

export type ReverseTransactionInput = z.input<typeof reverseTransactionSchema>;

export const transitionPendingPaymentSchema = z.object({
  payment_id: z.string().uuid('Invalid payment identifier.'),
  next_status: z.enum(['completed', 'failed']),
  balance_direction: balanceDirectionSchema.optional().nullable(),
});

export type TransitionPendingPaymentInput = z.input<typeof transitionPendingPaymentSchema>;

/* ========================================================================== */
/* 2. Financial Accounts & Categories Schemas                                 */
/* ========================================================================== */

export const createAccountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Account name must be at least 2 characters.')
    .max(120, 'Account name is too long.'),
  account_type: financialAccountTypeSchema,
  currency: currencySchema.default('INR'),
  opening_balance: signedAmountSchema.default('0.00'),
  is_active: z.boolean().default(true),
});

export type CreateAccountInput = z.input<typeof createAccountSchema>;

export const updateAccountSchema = z.object({
  id: z.string().uuid(),
  name: z
    .string()
    .trim()
    .min(2, 'Account name must be at least 2 characters.')
    .max(120, 'Account name is too long.'),
  account_type: financialAccountTypeSchema,
  is_active: z.boolean(),
});

export type UpdateAccountInput = z.input<typeof updateAccountSchema>;

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Category name must be at least 2 characters.')
    .max(80, 'Category name is too long.'),
  category_type: financialCategoryTypeSchema,
  description: optionalTextSchema,
  parent_category_id: optionalUuidSchema,
});

export type CreateCategoryInput = z.input<typeof createCategorySchema>;

/* ========================================================================== */
/* 3. Invoices, Line Items & Payment Allocations                              */
/* ========================================================================== */

export const invoiceItemInputSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, 'Line item description is required.')
    .max(300, 'Description is too long.'),
  quantity: positiveQuantitySchema,
  unit_price: nonNegativeAmountSchema,
});

export type InvoiceItemInput = z.input<typeof invoiceItemInputSchema>;

export const createInvoiceSchema = z
  .object({
    client_id: z.string().uuid('Select a client for this invoice.'),
    invoice_number: z
      .string()
      .trim()
      .min(2, 'Invoice number is required.')
      .max(60, 'Invoice number is too long.'),
    issue_date: isoDateSchema,
    due_date: optionalIsoDateSchema,
    currency: currencySchema.default('USD'),
    tax_amount: nonNegativeAmountSchema.default('0.00'),
    discount_amount: nonNegativeAmountSchema.default('0.00'),
    status: invoiceStatusSchema.default('draft'),
    notes: optionalTextSchema,
    items: z.array(invoiceItemInputSchema).min(1, 'Add at least one invoice line item.'),
  })
  .superRefine((data, ctx) => {
    const { total_amount } = computeInvoiceTotals(
      data.items,
      data.tax_amount,
      data.discount_amount,
    );
    if (compareDecimalStrings(total_amount, '0') < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discount_amount'],
        message: 'Discount cannot exceed subtotal plus tax.',
      });
    }
  });

export type CreateInvoiceInput = z.input<typeof createInvoiceSchema>;
export type ValidatedInvoiceInput = z.output<typeof createInvoiceSchema>;

export interface ComputedInvoiceTotals {
  lineAmounts: string[];
  subtotal: string;
  tax_amount: string;
  discount_amount: string;
  total_amount: string;
}

/** Pure BigInt invoice total calculation — never uses JS floating point. */
export function computeInvoiceTotals(
  items: readonly { quantity: string; unit_price: string }[],
  taxAmount = '0.00',
  discountAmount = '0.00',
): ComputedInvoiceTotals {
  const lineAmounts = items.map((item) => {
    const qty = item.quantity.trim() || '0';
    const price = item.unit_price.trim() || '0';
    return multiplyDecimalStrings(qty, price, 2);
  });
  const subtotal = sumDecimalStrings(lineAmounts, 2);
  const tax = formatDecimalForStorage(taxAmount.trim() || '0', 2);
  const discount = formatDecimalForStorage(discountAmount.trim() || '0', 2);
  const gross = addDecimalStrings(subtotal, tax, 2);
  const total = subDecimalStrings(gross, discount, 2);

  return {
    lineAmounts,
    subtotal,
    tax_amount: tax,
    discount_amount: discount,
    total_amount: total,
  };
}

export const updateInvoiceStatusSchema = z.object({
  invoice_id: z.string().uuid(),
  status: invoiceStatusSchema,
});

export const createPaymentAllocationSchema = z
  .object({
    payment_id: z.string().uuid('Select a completed payment.'),
    invoice_id: optionalUuidSchema,
    editor_payable_id: optionalUuidSchema,
    amount: positiveAmountSchema,
  })
  .superRefine((val, ctx) => {
    const hasInvoice = Boolean(val.invoice_id);
    const hasPayable = Boolean(val.editor_payable_id);
    if (hasInvoice === hasPayable) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['invoice_id'],
        message: 'Allocation must target either an invoice or an editor payable.',
      });
    }
  });

export type CreatePaymentAllocationInput = z.input<typeof createPaymentAllocationSchema>;

/* ========================================================================== */
/* 4. Company Expenses (Categorized Log, Receipt Upload)                      */
/* ========================================================================== */

export const createExpenseSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, 'Expense description is required.')
    .max(300, 'Description is too long.'),
  amount: positiveAmountSchema,
  currency: currencySchema.default('INR'),
  expense_date: isoDateSchema,
  category_id: optionalUuidSchema,
  account_id: optionalUuidSchema,
  payment_id: optionalUuidSchema,
  status: companyExpenseStatusSchema.default('recorded'),
  receipt_storage_path: z.string().trim().optional().nullable().transform((v) => (!v ? null : v)),
  notes: optionalTextSchema,
});

export type CreateExpenseInput = z.input<typeof createExpenseSchema>;

export const updateExpenseStatusSchema = z.object({
  expense_id: z.string().uuid(),
  status: companyExpenseStatusSchema,
});

/* ========================================================================== */
/* 5. Founder Transactions                                                    */
/* ========================================================================== */

export const createFounderTransactionSchema = z.object({
  founder_id: z.string().uuid('Select a founder.'),
  transaction_type: founderTransactionTypeSchema,
  amount: positiveAmountSchema,
  currency: currencySchema.default('INR'),
  transaction_date: isoDateSchema,
  account_id: optionalUuidSchema,
  payment_id: optionalUuidSchema,
  description: optionalTextSchema,
  notes: optionalTextSchema,
});

export type CreateFounderTransactionInput = z.input<typeof createFounderTransactionSchema>;

/* ========================================================================== */
/* 6. Double-Entry Journal Entries & Lines                                    */
/* ========================================================================== */

export const journalLineInputSchema = z
  .object({
    account_id: z.string().uuid('Select an account for every journal line.'),
    description: optionalTextSchema,
    debit: nonNegativeAmountSchema.default('0.00'),
    credit: nonNegativeAmountSchema.default('0.00'),
  })
  .superRefine((line, ctx) => {
    const hasDebit = compareDecimalStrings(line.debit, '0') > 0;
    const hasCredit = compareDecimalStrings(line.credit, '0') > 0;
    if (hasDebit && hasCredit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['credit'],
        message: 'A journal line cannot have both debit and credit greater than zero.',
      });
    }
    if (!hasDebit && !hasCredit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['debit'],
        message: 'Enter either a debit or a credit amount greater than zero.',
      });
    }
  });

export type JournalLineInput = z.input<typeof journalLineInputSchema>;

export interface JournalBalanceSummary {
  totalDebit: string;
  totalCredit: string;
  difference: string;
  isBalanced: boolean;
}

/** Pure BigInt double-entry balance check: `SUM(debit) === SUM(credit) > 0`. */
export function evaluateJournalBalance(
  lines: readonly { debit: string; credit: string }[],
): JournalBalanceSummary {
  const safeVal = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed || !POSITIVE_DECIMAL_REGEX.test(trimmed)) return '0.00';
    return formatDecimalForStorage(trimmed, 2);
  };
  const totalDebit = sumDecimalStrings(
    lines.map((l) => safeVal(l.debit)),
    2,
  );
  const totalCredit = sumDecimalStrings(
    lines.map((l) => safeVal(l.credit)),
    2,
  );
  const difference = subDecimalStrings(totalDebit, totalCredit, 2);
  const isBalanced =
    lines.length >= 2 &&
    compareDecimalStrings(totalDebit, '0') > 0 &&
    compareDecimalStrings(totalDebit, totalCredit) === 0;

  return { totalDebit, totalCredit, difference, isBalanced };
}

export const createJournalEntrySchema = z
  .object({
    entry_date: isoDateSchema,
    description: z
      .string()
      .trim()
      .min(2, 'Journal entry description is required.')
      .max(400, 'Description is too long.'),
    lines: z
      .array(journalLineInputSchema)
      .min(2, 'Double-entry journal requires at least 2 lines.'),
  })
  .superRefine((entry, ctx) => {
    const { totalDebit, totalCredit, isBalanced } = evaluateJournalBalance(entry.lines);
    if (!isBalanced) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lines'],
        message: `Journal entry must balance: total debits (${totalDebit}) must equal total credits (${totalCredit}) and be greater than 0.`,
      });
    }
  });

export type CreateJournalEntryInput = z.input<typeof createJournalEntrySchema>;
