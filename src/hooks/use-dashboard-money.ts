import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { dashboardKeys, logQueryError } from './use-dashboard-shared';

/**
 * Dashboard money reads (dashboard.md §4/§8, §2.7 money colors).
 *
 * Financial-safety rules honored here:
 * - The month aggregate comes from the `get_month_money_summary` SQL RPC
 *   (cash basis: completed payment_records; income = client_payment +
 *   company_income). NUMERIC values arrive as strings and are NEVER summed,
 *   differenced or percentaged in JS — display only (formatInr at render).
 * - An RPC failure is an ERROR state (the income tile must never show ₹0);
 *   an RPC success with "0" is a legitimate ₹0 (fresh workspace).
 * - Recent transactions are raw ledger rows (payment_records is append-only,
 *   no deleted_at). Signs are display labels per type, never arithmetic.
 */

/** Income received this month, as the SQL-provided NUMERIC string. */
export function useDashboardMonthIncome(organizationId: string | undefined) {
  return useQuery<string, Error>({
    queryKey: dashboardKeys.monthIncome(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc('get_month_money_summary', {
          p_organization_id: organizationId,
        });
        if (error) throw error;
        const row = data?.[0];
        if (!row) throw new Error('get_month_money_summary returned no row.');
        return row.income_received;
      } catch (cause) {
        throw logQueryError('income-month', cause);
      }
    },
  });
}

export interface RecentTransaction {
  id: string;
  paymentType: string;
  /** NUMERIC string — formatting only, never arithmetic. */
  amount: string;
  currency: string;
  paymentDate: string;
  status: string;
  description: string | null;
}

/**
 * Latest ledger rows (display list ≠ totals): newest by payment_date, then
 * creation order. Statuses pending/failed/refunded render as badges — they
 * are NOT excluded from the list (list ≠ aggregate, financial-safety rule).
 */
export function useDashboardRecentTransactions(organizationId: string | undefined) {
  return useQuery<RecentTransaction[], Error>({
    queryKey: dashboardKeys.recentTransactions(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('payment_records')
          .select('id,payment_type,amount,currency,payment_date,status,description')
          .eq('organization_id', organizationId)
          .order('payment_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(5); // spec §2.7 / §8: the last 5 records
        if (error) throw error;
        return (data ?? []).map((row) => ({
          id: row.id,
          paymentType: row.payment_type,
          amount: row.amount,
          currency: row.currency,
          paymentDate: row.payment_date,
          status: row.status,
          description: row.description,
        }));
      } catch (cause) {
        throw logQueryError('recent-transactions', cause);
      }
    },
  });
}
