import type { BadgeProps } from '@/components/ui/badge';
import { formatInr } from '@/lib/format';

/**
 * Presentation-only Finance display helpers (DESIGN-SYSTEM.md §2.7 money
 * colors, §4 TransactionRow). Everything here formats SQL-provided NUMERIC
 * strings — no sums, deltas or percentages are ever computed client-side.
 */

export type MoneyTone = 'positive' | 'negative' | 'neutral';

/** Type label for a payment_record row (description overrides at call site). */
export const PAYMENT_TYPE_LABELS: Record<string, string> = {
  client_payment: 'Client payment',
  editor_payment: 'Editor payment',
  company_income: 'Company income',
  company_expense: 'Company expense',
  founder_transaction: 'Founder transaction',
  transfer: 'Transfer',
  other: 'Other',
};

export function paymentTypeLabel(paymentType: string): string {
  return PAYMENT_TYPE_LABELS[paymentType] ?? 'Other';
}

/** Ledger types whose completed rows move an account balance (RPC delta ≠ 0). */
export const BALANCE_AFFECTING_TYPES: readonly string[] = [
  'client_payment',
  'company_income',
  'company_expense',
  'editor_payment',
];

export function isBalanceAffecting(paymentType: string): boolean {
  return BALANCE_AFFECTING_TYPES.includes(paymentType);
}

/** Display-only sign per §2.7 — transfers/founder/other stay neutral. */
export function moneyToneFor(paymentType: string): MoneyTone {
  switch (paymentType) {
    case 'client_payment':
    case 'company_income':
      return 'positive';
    case 'company_expense':
    case 'editor_payment':
      return 'negative';
    default:
      return 'neutral';
  }
}

/**
 * Formats a NUMERIC string in the row's own currency — never assumes INR:
 * INR renders with the ₹ formatter, every other currency renders raw with its
 * code (no conversion, per finance.md §8).
 */
export function moneyAmount(amount: string, currency: string): string {
  return currency.trim().toUpperCase() === 'INR'
    ? formatInr(amount)
    : `${amount.trim()} ${currency.trim()}`;
}

/** +/− signed display per §2.7 (sign always present; never arithmetic). */
export function signedMoneyAmount(tone: MoneyTone, amount: string, currency: string): string {
  switch (tone) {
    case 'positive':
      return `+ ${moneyAmount(amount, currency)}`;
    case 'negative':
      return `− ${moneyAmount(amount, currency)}`;
    default:
      return moneyAmount(amount, currency);
  }
}

/** §2.7 money colors — sign carries the meaning; color is reinforcement. */
export function amountClassFor(tone: MoneyTone): string {
  switch (tone) {
    case 'positive':
      return 'text-green-600 dark:text-green-300';
    case 'negative':
      return 'text-red-600 dark:text-pill-danger-text';
    default:
      return 'text-foreground';
  }
}

/** Status chip mapping — completed rows carry no chip in lists (§4). */
export function paymentStatusBadge(
  status: string,
): { variant: NonNullable<BadgeProps['variant']>; label: string } | null {
  switch (status) {
    case 'pending':
      return { variant: 'warn', label: 'Pending' };
    case 'failed':
      return { variant: 'danger', label: 'Failed' };
    case 'refunded':
      return { variant: 'muted', label: 'Refunded' };
    default:
      return null;
  }
}

/** Detail-sheet status pill (completed is explicit there). */
export function paymentStatusPill(status: string): {
  variant: NonNullable<BadgeProps['variant']>;
  label: string;
} {
  switch (status) {
    case 'pending':
      return { variant: 'warn', label: 'Pending' };
    case 'failed':
      return { variant: 'danger', label: 'Failed' };
    case 'refunded':
      return { variant: 'muted', label: 'Refunded' };
    default:
      return { variant: 'success', label: 'Completed' };
  }
}

/** '13 Nov' for a date-only column value (payment_date), UTC-safe. */
export function formatDayLabel(dateKey: string): string {
  const instant = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(instant.getTime())) return dateKey;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(instant);
}

/** '13 Nov 2026' for the detail sheet (date-only columns), UTC-safe. */
export function formatFullDate(dateKey: string): string {
  const instant = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(instant.getTime())) return dateKey;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(instant);
}

/** '13 Nov 2026' for a timestamptz instant, rendered in the org timezone. */
export function formatInstant(iso: string, timeZone: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(instant);
  } catch {
    return iso;
  }
}

/** "Rohit Bag" → "Rohit"; falls back to the email local part. */
export function firstNameOf(fullName: string | null, email: string | null): string {
  const source = fullName?.trim() || email?.split('@')[0] || '';
  return source.split(/\s+/)[0] ?? '';
}

/** Deterministic per-currency row order: INR first, then by currency code. */
export function sortCurrencyRows<T extends { currency: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const aInr = a.currency.trim().toUpperCase() === 'INR' ? 0 : 1;
    const bInr = b.currency.trim().toUpperCase() === 'INR' ? 0 : 1;
    if (aInr !== bInr) return aInr - bInr;
    return a.currency.localeCompare(b.currency);
  });
}
