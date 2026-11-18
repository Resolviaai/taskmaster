import { useEffect, useState } from 'react';
import type { PostgrestError } from '@supabase/supabase-js';

import { orgDateKey } from './use-dashboard-day';

/**
 * Shared plumbing for the Finance data hooks (docs/design/pages/finance.md):
 * query keys (module prefix per src/lib/query-client.ts — mutations invalidate
 * the whole 'finance' prefix), org-local month helpers, and error helpers so
 * every section can render its own honest error state — never a fake ₹0.
 *
 * Month keys are plain 'YYYY-MM' strings; the only date arithmetic done here
 * is on calendar keys (never on money).
 */

export const financeKeys = {
  all: ['finance'] as const,
  /** get_money_summary_for_month — feeds the hero + both flow tiles. */
  monthSummary: (orgId: string, month: string) => ['finance', 'month-summary', orgId, month] as const,
  incomeSeries: (orgId: string, month: string) => ['finance', 'income-series', orgId, month] as const,
  /** Stocks ("as of today") — deliberately NOT month-scoped. */
  cashBalances: (orgId: string) => ['finance', 'cash-balances', orgId] as const,
  receivables: (orgId: string) => ['finance', 'receivables', orgId] as const,
  editorPayables: (orgId: string) => ['finance', 'editor-payables', orgId] as const,
  activeGoal: (orgId: string) => ['finance', 'active-goal', orgId] as const,
  /** Month-scoped ledger slice (list ≠ totals). */
  transactions: (orgId: string, month: string) => ['finance', 'transactions', orgId, month] as const,
  earliestPayment: (orgId: string) => ['finance', 'earliest-payment', orgId] as const,
  accounts: (orgId: string) => ['finance', 'accounts', orgId] as const,
  /** Profile display names for recorded_by ids (postgrest can't embed them). */
  profileNames: (orgId: string, userIds: string) => ['finance', 'profile-names', orgId, userIds] as const,
};

/** Logs the failure for diagnostics (message only, never row data). */
export function logFinanceError(scope: string, cause: unknown): Error {
  const message = cause instanceof Error ? cause.message : String(cause);
  console.error(`[finance] ${scope} failed:`, message);
  return cause instanceof Error ? cause : new Error(message);
}

/**
 * User-facing copy for a failed section (DESIGN-SYSTEM.md §7 pattern — never
 * raw driver text; details stay in the console).
 */
export function financeFailureCopy(scope: string): string {
  const labels: Record<string, string> = {
    'month-summary': "This month's income and expense figures",
    'income-series': 'The income chart',
    'cash-balances': 'Cash balances',
    receivables: 'Receivables',
    'editor-payables': 'Editor payments outstanding',
    'active-goal': 'Active money goal',
    transactions: 'Recent transactions',
    accounts: 'The account list',
  };
  const label = labels[scope];
  return label ? `${label} couldn't be loaded.` : 'This section couldn’t be loaded.';
}

/**
 * Maps a thrown cause (usually a PostgrestError from the write RPCs, which
 * RAISE user-appropriate English messages) into display text. The RPC is the
 * authority — its message is surfaced verbatim in form/inline error states.
 */
export function financeActionError(cause: unknown): string {
  const pg = cause as Partial<PostgrestError> | null;
  if (pg && typeof pg === 'object' && typeof pg.message === 'string' && pg.message.trim().length > 0) {
    return pg.message;
  }
  if (cause instanceof Error && cause.message.trim().length > 0) return cause.message;
  return 'Couldn’t complete the action — try again.';
}

/* ------------------------------------------------------------------ */
/* Month helpers — 'YYYY-MM' keys only (no money arithmetic here)       */
/* ------------------------------------------------------------------ */

export function isValidMonthKey(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** Org-local current month key ('YYYY-MM'), derived from the org wall date. */
export function orgMonthKey(timeZone: string): string {
  return orgDateKey(timeZone).slice(0, 7);
}

/** First day of the month as 'YYYY-MM-DD' (RPC p_month takes any day). */
export function monthStartKey(month: string): string {
  return `${month}-01`;
}

/** Last day of the month as 'YYYY-MM-DD' (calendar math, UTC-safe). */
export function monthEndKey(month: string): string {
  if (!isValidMonthKey(month)) return month;
  const [year, monthNumber] = month.split('-').map(Number) as [number, number];
  // Day 0 of the NEXT month = last day of this month.
  return new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
}

/** 'YYYY-MM' shifted by whole months (handles year rollover). */
export function addMonthsKey(month: string, delta: number): string {
  if (!isValidMonthKey(month)) return month;
  const [year, monthNumber] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, monthNumber - 1 + delta, 1)).toISOString().slice(0, 7);
}

/** 'November 2026' for a 'YYYY-MM' key (formatted as-if-UTC). */
export function monthLabel(month: string): string {
  if (!isValidMonthKey(month)) return month;
  const [year, monthNumber] = month.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}

/**
 * Month picker list: from the earliest payment month through the current one,
 * newest first. A missing/unparseable earliest month degrades to just the
 * current month (logged by the caller).
 */
export function buildMonthList(earliestMonth: string | null, currentMonth: string): string[] {
  if (!isValidMonthKey(currentMonth)) return [];
  const start =
    earliestMonth !== null &&
    isValidMonthKey(earliestMonth) &&
    earliestMonth <= currentMonth
      ? earliestMonth
      : currentMonth;
  const months: string[] = [];
  let cursor = start;
  while (isValidMonthKey(cursor) && cursor <= currentMonth && months.length < 600) {
    months.push(cursor);
    cursor = addMonthsKey(cursor, 1);
  }
  if (months.length === 0) months.push(currentMonth);
  return months.reverse();
}

/**
 * Desktop (≥ 1024px) detection for Finance overlays — the spec renders sheets
 * on mobile and dropdown/modal variants on desktop (finance.md §4).
 */
export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window === 'undefined' ? false : window.matchMedia('(min-width: 1024px)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent): void => {
      setIsDesktop(event.matches);
    };
    setIsDesktop(query.matches);
    query.addEventListener('change', onChange);
    return () => {
      query.removeEventListener('change', onChange);
    };
  }, []);

  return isDesktop;
}
