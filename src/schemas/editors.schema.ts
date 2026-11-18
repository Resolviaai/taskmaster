import { z } from 'zod';

import {
  compareDecimalStrings,
  formatDecimalForStorage,
  percentOfDecimalStrings,
  subDecimalStrings,
  sumDecimalStrings,
} from '@/lib/api';
import {
  editorPayableStatusSchema,
  editorStatusSchema,
  type EditorPayableStatus,
} from '@/schemas/enums';
import {
  currencySchema,
  isoDateSchema,
  optionalIsoDateSchema,
  positiveAmountSchema,
} from '@/schemas/finance.schema';

/* ========================================================================== */
/* Shared Primitives                                                          */
/* ========================================================================== */

const optionalEmailSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (!v ? null : v))
  .refine((v) => v === null || z.string().email().safeParse(v).success, {
    message: 'Enter a valid email address.',
  });

const optionalPhoneSchema = z
  .string()
  .trim()
  .max(40, 'Phone number is too long.')
  .optional()
  .nullable()
  .transform((v) => (!v ? null : v));

const optionalNotesSchema = z
  .string()
  .trim()
  .max(2000, 'Notes must be 2,000 characters or fewer.')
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

/* ========================================================================== */
/* Editor Roster Schemas (Internal Records Only — Zero Login/Auth)            */
/* ========================================================================== */

export const createEditorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Editor name must be at least 2 characters.')
    .max(120, 'Editor name is too long.'),
  email: optionalEmailSchema,
  phone: optionalPhoneSchema,
  status: editorStatusSchema.default('active'),
  notes: optionalNotesSchema,
});

export type CreateEditorInput = z.input<typeof createEditorSchema>;

export const updateEditorSchema = createEditorSchema.extend({
  id: z.string().uuid('Invalid editor identifier.'),
});

export type UpdateEditorInput = z.input<typeof updateEditorSchema>;

/* ========================================================================== */
/* Editor Payables & Finance-Linked Payout Schemas                            */
/* ========================================================================== */

export const createEditorPayableSchema = z.object({
  editor_id: z.string().uuid('Select an editor.'),
  project_id: optionalUuidSchema,
  description: z
    .string()
    .trim()
    .min(2, 'Describe the deliverable or editing work.')
    .max(300, 'Description is too long.'),
  amount: positiveAmountSchema,
  currency: currencySchema.default('INR'),
  due_date: optionalIsoDateSchema,
});

export type CreateEditorPayableInput = z.input<typeof createEditorPayableSchema>;

export const updateEditorPayableStatusSchema = z.object({
  payable_id: z.string().uuid('Invalid payable identifier.'),
  status: editorPayableStatusSchema,
});

export const recordEditorPayoutSchema = z.object({
  payable_id: z.string().uuid('Invalid payable identifier.'),
  account_id: z.string().uuid('Select an active financial account to pay from.'),
  amount: positiveAmountSchema,
  payment_date: isoDateSchema,
  payment_method: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => (!v ? null : v)),
  transaction_reference: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .transform((v) => (!v ? null : v)),
  notes: optionalNotesSchema,
});

export type RecordEditorPayoutInput = z.input<typeof recordEditorPayoutSchema>;

/* ========================================================================== */
/* Pure BigInt Allocation Math (Partial → Paid State Machine)                 */
/* ========================================================================== */

export interface PayableAllocationProgress {
  payableAmount: string;
  paidAmount: string;
  remainingAmount: string;
  progressPercent: number;
  derivedStatus: Extract<EditorPayableStatus, 'pending' | 'partially_paid' | 'paid'>;
}

/**
 * Computes exact paid, remaining, progress %, and next status (`pending` →
 * `partially_paid` → `paid`) using pure BigInt decimal helpers (zero floats).
 */
export function computePayableAllocationProgress(
  payableAmount: string,
  allocatedAmounts: readonly string[],
): PayableAllocationProgress {
  const total = formatDecimalForStorage(payableAmount, 2);
  const paid = sumDecimalStrings(allocatedAmounts, 2);
  const rawRemaining = subDecimalStrings(total, paid, 2);
  const remaining = compareDecimalStrings(rawRemaining, '0') > 0 ? rawRemaining : '0.00';

  const cmpPaidTotal = compareDecimalStrings(paid, total);
  const cmpPaidZero = compareDecimalStrings(paid, '0');

  let derivedStatus: PayableAllocationProgress['derivedStatus'] = 'pending';
  if (cmpPaidTotal >= 0 && compareDecimalStrings(total, '0') > 0) {
    derivedStatus = 'paid';
  } else if (cmpPaidZero > 0) {
    derivedStatus = 'partially_paid';
  }

  const rawPercent = percentOfDecimalStrings(paid, total, 0);
  const progressPercent = Math.max(0, Math.min(100, rawPercent));

  return {
    payableAmount: total,
    paidAmount: paid,
    remainingAmount: remaining,
    progressPercent,
    derivedStatus,
  };
}

/**
 * Validates that a payout amount is strictly > 0 and does not exceed the
 * remaining unpaid balance on the editor payable (exact BigInt comparison).
 */
export function validatePayoutWithinRemaining(
  payoutAmount: string,
  remainingAmount: string,
): { valid: boolean; reason?: string } {
  const cleanPayout = payoutAmount.trim();
  if (!/^\d+(?:\.\d{1,4})?$/.test(cleanPayout)) {
    return { valid: false, reason: 'Enter a valid positive payout amount.' };
  }
  if (compareDecimalStrings(cleanPayout, '0') <= 0) {
    return { valid: false, reason: 'Payout amount must be greater than zero.' };
  }
  if (compareDecimalStrings(cleanPayout, remainingAmount) > 0) {
    return {
      valid: false,
      reason: `Payout (${formatDecimalForStorage(cleanPayout, 2)}) cannot exceed remaining balance (${formatDecimalForStorage(remainingAmount, 2)}).`,
    };
  }
  return { valid: true };
}

/** Sanitizes a phone number for `tel:` href links. */
export function buildTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^+\d]/g, '');
  return cleaned.length >= 5 ? `tel:${cleaned}` : null;
}

/** Sanitizes an email address for `mailto:` href links. */
export function buildMailtoHref(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? `mailto:${trimmed}` : null;
}
