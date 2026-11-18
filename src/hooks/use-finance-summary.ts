import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';
import { financeKeys, logFinanceError, monthStartKey } from './use-finance-shared';

/**
 * Finance aggregates (docs/design/pages/finance.md §4 — exact definitions).
 *
 * Financial-safety rules honored here:
 * - Every figure comes from a SQL RPC; NUMERIC values arrive as STRINGS and
 *   are never summed/differenced/percentaged in JS (formatting only).
 * - A failed RPC is an ERROR state — never rendered as ₹0; a successful "0"
 *   is a legitimate ₹0 (fresh workspace).
 * - Flow aggregates (`get_money_summary_for_month`, income series) are
 *   month-scoped; stocks (`get_cash_balances`, receivables) and the goal/
 *   payables read are as-of-today and deliberately NOT month-scoped.
 * - Hero and the two flow tiles share ONE call to get_money_summary_for_month
 *   (same SQL row) so hero/tiles always agree; each still renders its own
 *   loading/error/retry surface.
 */

/** Row shape of get_money_summary_for_month (NUMERIC strings from Postgres). */
export interface MonthSummary {
  incomeReceived: string;
  expensesPaid: string;
  profit: string;
}

export type ActiveMoneyGoal =
  Database['public']['Functions']['get_active_money_goal']['Returns'][number];
export type CashBalanceRow =
  Database['public']['Functions']['get_cash_balances']['Returns'][number];
export type ReceivableRow =
  Database['public']['Functions']['get_org_receivables']['Returns'][number];
export type EditorPayablesRow =
  Database['public']['Functions']['get_editor_payables_outstanding']['Returns'][number];

/**
 * Income received · Expenses paid · Profit (received − paid) for a month —
 * cash basis, completed ledger rows only, month normalized in SQL.
 */
export function useFinanceMonthSummary(organizationId: string | undefined, month: string) {
  return useQuery<MonthSummary, Error>({
    queryKey: financeKeys.monthSummary(organizationId ?? 'unknown', month),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc('get_money_summary_for_month', {
          p_organization_id: organizationId,
          p_month: monthStartKey(month),
        });
        if (error) throw error;
        const row = data?.[0];
        if (!row) throw new Error('get_money_summary_for_month returned no row.');
        return {
          incomeReceived: row.income_received,
          expensesPaid: row.expenses_paid,
          profit: row.profit,
        };
      } catch (cause) {
        throw logFinanceError('month-summary', cause);
      }
    },
  });
}

/** One point per day that had completed income, ordered by day (SQL series). */
export interface IncomeSeriesPoint {
  day: string;
  income: string;
  /** SQL-computed running total — the chart plots this as-is. */
  cumulative: string;
}

export function useFinanceIncomeSeries(organizationId: string | undefined, month: string) {
  return useQuery<IncomeSeriesPoint[], Error>({
    queryKey: financeKeys.incomeSeries(organizationId ?? 'unknown', month),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc('get_month_income_series', {
          p_organization_id: organizationId,
          p_month: monthStartKey(month),
        });
        if (error) throw error;
        return (data ?? []).map((row) => ({
          day: row.day,
          income: row.income,
          cumulative: row.cumulative,
        }));
      } catch (cause) {
        throw logFinanceError('income-series', cause);
      }
    },
  });
}

/** Cash balance per currency — a STOCK ("as of today"), never a flow. */
export function useFinanceCashBalances(organizationId: string | undefined) {
  return useQuery<CashBalanceRow[], Error>({
    queryKey: financeKeys.cashBalances(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc('get_cash_balances', {
          p_organization_id: organizationId,
        });
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logFinanceError('cash-balances', cause);
      }
    },
  });
}

/** Open invoices minus completed allocations — receivables, NEVER income. */
export function useFinanceReceivables(organizationId: string | undefined) {
  return useQuery<ReceivableRow[], Error>({
    queryKey: financeKeys.receivables(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc('get_org_receivables', {
          p_organization_id: organizationId,
        });
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logFinanceError('receivables', cause);
      }
    },
  });
}

/** Editor payables outstanding (pending + partially_paid) per currency. */
export function useFinanceEditorPayables(organizationId: string | undefined) {
  return useQuery<EditorPayablesRow[], Error>({
    queryKey: financeKeys.editorPayables(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc('get_editor_payables_outstanding', {
          p_organization_id: organizationId,
        });
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logFinanceError('editor-payables', cause);
      }
    },
  });
}

/**
 * The single active money goal (progress computed in SQL). An empty result is
 * the legitimate "no active goal"; an RPC failure is an error state — it is
 * never rendered as "no goal" (financial-safety rule).
 */
export function useFinanceActiveGoal(organizationId: string | undefined) {
  return useQuery<ActiveMoneyGoal | null, Error>({
    queryKey: financeKeys.activeGoal(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc('get_active_money_goal', {
          p_organization_id: organizationId,
        });
        if (error) throw error;
        return data?.[0] ?? null;
      } catch (cause) {
        throw logFinanceError('active-goal', cause);
      }
    },
  });
}
