import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';
import { financeKeys, logFinanceError, monthEndKey, monthStartKey } from './use-finance-shared';

/**
 * Finance ledger reads (docs/design/pages/finance.md §4 TransactionRow, §8).
 *
 * - The list is a month-scoped slice of `payment_records` (append-only ledger,
 *   NO deleted_at — records are corrected via reverse_payment, never edited).
 *   List ≠ aggregate: ALL statuses render, with a chip when ≠ completed.
 * - The detail needs the full row (account, notes, reference, recorded_by),
 *   so the list selects every display column, not just the row's label.
 * - Account rows and profile names are separate best-effort queries merged
 *   client-side (profiles can't be embedded through recorded_by → auth.users).
 */

/** Display shape of a payment_records row (NUMERIC amount stays a string). */
export interface FinanceTransaction {
  id: string;
  paymentType: string;
  amount: string;
  currency: string;
  paymentDate: string;
  status: string;
  description: string | null;
  paymentMethod: string | null;
  transactionReference: string | null;
  accountId: string | null;
  notes: string | null;
  recordedBy: string | null;
  createdAt: string;
}

/** Maps a full payment_records row (list select or write-RPC return). */
export function mapPaymentRecordRow(row: Database['public']['Tables']['payment_records']['Row']): FinanceTransaction {
  return {
    id: row.id,
    paymentType: row.payment_type,
    amount: row.amount,
    currency: row.currency,
    paymentDate: row.payment_date,
    status: row.status,
    description: row.description,
    paymentMethod: row.payment_method,
    transactionReference: row.transaction_reference,
    accountId: row.account_id,
    notes: row.notes,
    recordedBy: row.recorded_by,
    createdAt: row.created_at,
  };
}

/** Exactly the columns the ledger list needs (keep in sync with the type). */
const TRANSACTION_COLUMNS =
  'id,account_id,payment_type,amount,currency,payment_date,payment_method,' +
  'transaction_reference,status,description,notes,recorded_by,created_at';

/**
 * Last 8 ledger rows of the selected month (newest by payment_date, then
 * creation order). Failed aggregate-style reads render errors — a failed LIST
 * read is also an error state, never a fake empty list.
 */
export function useFinanceTransactions(organizationId: string | undefined, month: string) {
  return useQuery<FinanceTransaction[], Error>({
    queryKey: financeKeys.transactions(organizationId ?? 'unknown', month),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('payment_records')
          .select(TRANSACTION_COLUMNS)
          .eq('organization_id', organizationId)
          .gte('payment_date', monthStartKey(month))
          .lte('payment_date', monthEndKey(month))
          .order('payment_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(8);
        if (error) throw error;
        return (data ?? []).map(mapPaymentRecordRow);
      } catch (cause) {
        throw logFinanceError('transactions', cause);
      }
    },
  });
}

/** Earliest payment_date in the ledger ('YYYY-MM-DD') or null when empty. */
export function useFinanceEarliestPaymentDate(organizationId: string | undefined) {
  return useQuery<string | null, Error>({
    queryKey: financeKeys.earliestPayment(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('payment_records')
          .select('payment_date')
          .eq('organization_id', organizationId)
          .order('payment_date', { ascending: true })
          .limit(1);
        if (error) throw error;
        return data?.[0]?.payment_date ?? null;
      } catch (cause) {
        throw logFinanceError('earliest-payment', cause);
      }
    },
  });
}

export interface FinanceAccount {
  id: string;
  name: string;
  accountType: string;
  currency: string;
  isActive: boolean;
}

const ACCOUNT_COLUMNS = 'id,name,account_type,currency,is_active';

/**
 * ALL org accounts (not just active ones) — the add form filters to active,
 * while the detail sheet can still resolve the name of an account that was
 * later deactivated. Accounts have no deleted_at (append-only-ish ledger).
 */
export function useFinanceAccounts(organizationId: string | undefined) {
  return useQuery<FinanceAccount[], Error>({
    queryKey: financeKeys.accounts(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('financial_accounts')
          .select(ACCOUNT_COLUMNS)
          .eq('organization_id', organizationId)
          .order('name', { ascending: true });
        if (error) throw error;
        return (data ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          accountType: row.account_type,
          currency: row.currency,
          isActive: row.is_active,
        }));
      } catch (cause) {
        throw logFinanceError('accounts', cause);
      }
    },
  });
}

/** Stable key input for the recorded-by names query. */
export function useRecordedByIds(
  transactions: readonly { recordedBy: string | null }[] | undefined,
  extraIds: readonly (string | null | undefined)[],
): string[] {
  return useMemo(() => {
    const ids = new Set<string>();
    for (const item of transactions ?? []) {
      if (item.recordedBy) ids.add(item.recordedBy);
    }
    for (const id of extraIds) {
      if (id) ids.add(id);
    }
    return [...ids].sort();
  }, [transactions, extraIds]);
}

/** Maps profile rows into "ready to render" names keyed by user id. */
function profileDisplayName(fullName: string | null, email: string | null): string {
  const name = fullName?.trim();
  if (name !== undefined && name.length > 0) return name;
  return email?.split('@')[0]?.trim() ?? '';
}

/**
 * recorded_by display names for the given user ids (two-query merge: the
 * ledger carries auth-user ids, so profiles cannot be embedded). Names are
 * secondary metadata — a profiles failure degrades the detail sheet to an
 * em-dash, it never blocks the record itself.
 */
export function useFinanceRecordedByNames(organizationId: string | undefined, userIds: string[]) {
  const idsKey = userIds.join(',');
  return useQuery<Map<string, string>, Error>({
    queryKey: financeKeys.profileNames(organizationId ?? 'unknown', idsKey),
    enabled: organizationId !== undefined && userIds.length > 0,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id,full_name,email')
          .in('id', userIds);
        if (error) throw error;
        const names = new Map<string, string>();
        for (const row of data ?? []) {
          const display = profileDisplayName(row.full_name, row.email);
          if (display.length > 0) names.set(row.id, display);
        }
        return names;
      } catch (cause) {
        throw logFinanceError('profile-names', cause);
      }
    },
  });
}
