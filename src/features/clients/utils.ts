import {
  addDecimalStrings,
  compareDecimalStrings,
  subDecimalStrings,
} from '@/lib/api';
import type { ClientStatus } from '@/schemas/enums';

/**
 * Pure domain helpers for Clients CRM:
 * - Monogram generation (Screen 3 dark forest-green tiles)
 * - Canonical directory sorting (`active → prospect → paused → completed → lost`, alphabetical within groups)
 * - Exact BigInt scaled-integer calculation of `"Outstanding (invoiced)"` (ZERO JS floats, multi-currency honest)
 * - Explicit multi-currency rate formatting (never assuming INR)
 */

/** Canonical sort order per `docs/design/pages/clients.md` §8. */
export const CLIENT_STATUS_SORT_ORDER: Record<ClientStatus, number> = {
  active: 0,
  prospect: 1,
  paused: 2,
  completed: 3,
  lost: 4,
};

/**
 * Generates a crisp 1–2 character monogram for client tiles.
 * - Multi-word names: first letter of first and last word ("Acme Corp" → "AC")
 * - Single CamelCase brand names: first two word boundaries ("BlockEdge" → "BE", "WealthScript" → "WS")
 * - Plain single word: first two characters ("Stripe" → "ST")
 * - Empty fallback: "—"
 */
export function getClientMonogram(name?: string | null, companyName?: string | null): string {
  const source = (name?.trim() || companyName?.trim() || '').replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  if (!source) return '—';

  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const first = words[0]![0] ?? '';
    const last = words[words.length - 1]![0] ?? '';
    return `${first}${last}`.toUpperCase();
  }

  const single = words[0]!;
  // Detect CamelCase brand names like "BlockEdge" or "WealthScript"
  const camelSegments = single.match(/[A-Z][a-z0-9]*|[a-z0-9]+/g);
  if (camelSegments && camelSegments.length >= 2) {
    return `${camelSegments[0]![0] ?? ''}${camelSegments[1]![0] ?? ''}`.toUpperCase();
  }

  return single.slice(0, 2).toUpperCase();
}

/** Sorts clients by lifecycle priority then alphabetically by name. */
export function sortClients<T extends { status: string; name: string }>(clients: readonly T[]): T[] {
  return [...clients].sort((a, b) => {
    const rankA = CLIENT_STATUS_SORT_ORDER[a.status as ClientStatus] ?? 99;
    const rankB = CLIENT_STATUS_SORT_ORDER[b.status as ClientStatus] ?? 99;
    if (rankA !== rankB) return rankA - rankB;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}

/**
 * Builds the secondary subtitle for a ClientCard (matching Reference Screen 3:
 * e.g. "Crypto · YouTube" or company + industry).
 */
export function formatClientSubtitle(client: {
  company_name?: string | null;
  industry?: string | null;
  source?: string | null;
  email?: string | null;
  phone?: string | null;
}): string {
  const parts: string[] = [];
  if (client.company_name?.trim()) parts.push(client.company_name.trim());
  if (client.industry?.trim() && !parts.includes(client.industry.trim())) {
    parts.push(client.industry.trim());
  }
  if (parts.length < 2 && client.source?.trim()) {
    parts.push(client.source.trim());
  }
  if (parts.length > 0) return parts.join(' · ');
  if (client.email?.trim()) return client.email.trim();
  if (client.phone?.trim()) return client.phone.trim();
  return 'No company details';
}

/* ========================================================================== */
/* BigInt Financial Calculations — "Outstanding (invoiced)"                   */
/* ========================================================================== */

/** Invoices considered open for "Outstanding (invoiced)" per `clients.md` §4. */
export const OPEN_INVOICE_STATUSES = new Set<string>(['sent', 'partially_paid', 'overdue']);

export interface InvoiceForCalculation {
  id: string;
  currency: string;
  status: string;
  total_amount: string;
}

export interface AllocationWithPaymentForCalculation {
  invoice_id: string | null;
  amount: string;
  payment_status: string;
  payment_currency?: string | null;
}

export interface CurrencyOutstandingSummary {
  currency: string;
  outstandingAmount: string;
  openInvoiceCount: number;
}

export interface CurrencyTotalSummary {
  currency: string;
  amount: string;
}

export interface InvoiceBalanceDetail {
  invoiceId: string;
  allocatedAmount: string;
  outstandingAmount: string;
  isOpen: boolean;
}

export interface ClientInvoicedFinancials {
  /** Per-invoice exact BigInt allocated and remaining balances. */
  byInvoiceId: Record<string, InvoiceBalanceDetail>;
  /**
   * "Outstanding (invoiced)" grouped strictly by currency across open invoices
   * (`sent`, `partially_paid`, `overdue`). Never mixes currencies or uses floats.
   */
  outstandingByCurrency: CurrencyOutstandingSummary[];
  /** Total completed allocated payments grouped by currency. */
  receivedByCurrency: CurrencyTotalSummary[];
}

/**
 * Computes per-invoice allocated totals and `"Outstanding (invoiced)"` grouped
 * strictly by currency using BigInt scaled-integer helpers from `src/lib/api.ts`.
 *
 * Financial safety rules enforced:
 * - Only `payment_status === 'completed'` allocations reduce outstanding balance.
 * - Pending, failed, and refunded/reversed payments are excluded.
 * - Only `sent`, `partially_paid`, and `overdue` invoices contribute to
 *   `"Outstanding (invoiced)"` (draft, paid, and cancelled invoices are excluded).
 * - Over-allocated invoices clamp remaining due to `'0.00'`.
 * - Distinct currencies are NEVER added together.
 */
export function computeClientInvoicedFinancials(
  invoices: readonly InvoiceForCalculation[],
  allocations: readonly AllocationWithPaymentForCalculation[],
): ClientInvoicedFinancials {
  const allocatedByInvoice = new Map<string, string>();
  const invoiceCurrencyById = new Map<string, string>();

  for (const inv of invoices) {
    invoiceCurrencyById.set(inv.id, inv.currency.toUpperCase());
  }

  const receivedMap = new Map<string, string>();

  for (const alloc of allocations) {
    if (alloc.payment_status !== 'completed') continue;
    if (!alloc.invoice_id) continue;
    const invoiceCurrency = invoiceCurrencyById.get(alloc.invoice_id);
    if (!invoiceCurrency) continue;

    const currentInvAlloc = allocatedByInvoice.get(alloc.invoice_id) ?? '0.00';
    allocatedByInvoice.set(alloc.invoice_id, addDecimalStrings(currentInvAlloc, alloc.amount, 2));

    const currencyKey = (alloc.payment_currency ?? invoiceCurrency).toUpperCase();
    const currentReceived = receivedMap.get(currencyKey) ?? '0.00';
    receivedMap.set(currencyKey, addDecimalStrings(currentReceived, alloc.amount, 2));
  }

  const byInvoiceId: Record<string, InvoiceBalanceDetail> = {};
  const outstandingMap = new Map<string, { amount: string; count: number }>();

  for (const inv of invoices) {
    const currency = inv.currency.toUpperCase();
    const allocated = allocatedByInvoice.get(inv.id) ?? '0.00';
    const isOpen = OPEN_INVOICE_STATUSES.has(inv.status);

    let remaining = '0.00';
    if (inv.status !== 'cancelled' && inv.status !== 'paid') {
      const diff = subDecimalStrings(inv.total_amount, allocated, 2);
      remaining = compareDecimalStrings(diff, '0.00') > 0 ? diff : '0.00';
    }

    byInvoiceId[inv.id] = {
      invoiceId: inv.id,
      allocatedAmount: allocated,
      outstandingAmount: remaining,
      isOpen,
    };

    if (isOpen) {
      const existing = outstandingMap.get(currency) ?? { amount: '0.00', count: 0 };
      outstandingMap.set(currency, {
        amount: addDecimalStrings(existing.amount, remaining, 2),
        count: existing.count + 1,
      });
    }
  }

  const outstandingByCurrency: CurrencyOutstandingSummary[] = Array.from(outstandingMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, entry]) => ({
      currency,
      outstandingAmount: entry.amount,
      openInvoiceCount: entry.count,
    }));

  const receivedByCurrency: CurrencyTotalSummary[] = Array.from(receivedMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({
      currency,
      amount,
    }));

  return {
    byInvoiceId,
    outstandingByCurrency,
    receivedByCurrency,
  };
}

/**
 * Formats a `client_rates` amount explicitly with its own ISO currency code
 * and pricing unit, e.g. `"USD 120 / minute"` or `"INR 2,500 / video"`.
 * Never assumes INR and preserves exact decimal digits without float drift.
 */
export function formatClientRate(rate: {
  amount: string;
  currency: string;
  pricing_unit: string;
}): string {
  const currency = rate.currency.trim().toUpperCase() || 'USD';
  const unit = rate.pricing_unit.trim() || 'minute';
  const cleaned = rate.amount.trim();
  const [rawInt = '0', rawFrac = ''] = cleaned.split('.');
  const trimmedFrac = rawFrac.replace(/0+$/, '');

  // Group integer digits safely using BigInt (zero float precision loss)
  let formattedInt = rawInt;
  try {
    const intBig = BigInt(rawInt || '0');
    formattedInt = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US').format(intBig);
  } catch {
    formattedInt = rawInt;
  }

  const formattedNumber = trimmedFrac.length > 0 ? `${formattedInt}.${trimmedFrac.padEnd(2, '0')}` : formattedInt;
  return `${currency} ${formattedNumber} / ${unit}`;
}

/** Formats an ISO date or timestamp string into a concise readable label. */
export function formatShortDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** Formats an ISO timestamp with date and time for audit timelines and notes. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
