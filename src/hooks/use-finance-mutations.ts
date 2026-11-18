import { useMutation, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';
import { dashboardKeys } from './use-dashboard-shared';
import { financeKeys, logFinanceError } from './use-finance-shared';

/**
 * Finance write paths (finance.md §5) — ALL through the atomic SQL RPCs:
 * - record_payment: inserts the ledger row and applies the account-balance
 *   delta in ONE transaction (+income/−expense for completed balance-affecting
 *   types; transfers/founder/other = 0 delta). Raises on invalid input — the
 *   PostgrestError message is surfaced verbatim in the form.
 * - reverse_payment: corrections ONLY — inserts a compensating 'refunded' row
 *   referencing the original and applies the inverse delta; the original is
 *   never deleted or edited.
 * - set_payment_status: pending rows only → completed (delta applied) | failed.
 *
 * No optimistic updates on money data: the cache is invalidated on success and
 * every figure re-reads from server truth. Both the 'finance' and 'dashboard'
 * prefixes invalidate (the dashboard income tile + recent transactions).
 */

type PaymentRecordRow = Database['public']['Tables']['payment_records']['Row'];

export interface RecordPaymentInput {
  paymentType: string;
  /** NUMERIC string — passed to SQL verbatim, never parsed as float. */
  amount: string;
  /** 'YYYY-MM-DD' (org-local wall date). */
  paymentDate: string;
  accountId: string | null;
  /** Workspace default currency (form has no currency field). */
  currency: string | null;
  paymentMethod: string | null;
  transactionReference: string | null;
  /** 'completed' | 'pending' — failed/refunded only arise via the RPCs. */
  status: string;
  description: string | null;
  notes: string | null;
}

/** Builds the RPC args object, omitting empty optionals (JSON drops them). */
function buildRecordPaymentArgs(
  organizationId: string,
  userId: string | undefined,
  input: RecordPaymentInput,
): Database['public']['Functions']['record_payment']['Args'] {
  const args: Database['public']['Functions']['record_payment']['Args'] = {
    p_organization_id: organizationId,
    p_payment_type: input.paymentType,
    p_amount: input.amount,
    p_status: input.status,
  };
  if (userId) args.p_recorded_by = userId;
  if (input.paymentDate.length > 0) args.p_payment_date = input.paymentDate;
  if (input.accountId !== null && input.accountId.length > 0) args.p_account_id = input.accountId;
  if (input.currency !== null && input.currency.length > 0) args.p_currency = input.currency;
  if (input.paymentMethod !== null && input.paymentMethod.length > 0) {
    args.p_payment_method = input.paymentMethod;
  }
  if (input.transactionReference !== null && input.transactionReference.length > 0) {
    args.p_transaction_reference = input.transactionReference;
  }
  if (input.description !== null && input.description.length > 0) {
    args.p_description = input.description;
  }
  if (input.notes !== null && input.notes.length > 0) args.p_notes = input.notes;
  return args;
}

export function useRecordPayment(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}) {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();

  return useMutation<PaymentRecordRow, Error, RecordPaymentInput>({
    mutationFn: async (input) => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc(
          'record_payment',
          buildRecordPaymentArgs(organizationId, userId, input),
        );
        if (error) throw error;
        if (!data) throw new Error('record_payment returned no row.');
        return data;
      } catch (cause) {
        throw logFinanceError('record-payment', cause);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: financeKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

/**
 * Correct entry — creates the compensating refunded record (returns it) and
 * applies the inverse balance delta. The original stays untouched.
 */
export function useReversePayment(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}) {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();

  return useMutation<PaymentRecordRow, Error, string>({
    mutationFn: async (paymentId) => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const args: Database['public']['Functions']['reverse_payment']['Args'] = {
          p_organization_id: organizationId,
          p_payment_id: paymentId,
        };
        if (userId) args.p_actor_id = userId;
        const { data, error } = await supabase.rpc('reverse_payment', args);
        if (error) throw error;
        if (!data) throw new Error('reverse_payment returned no row.');
        return data;
      } catch (cause) {
        throw logFinanceError('reverse-payment', cause);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: financeKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export type SettablePaymentStatus = 'completed' | 'failed';

/**
 * Pending records only — completing applies the balance delta (the RPC raises
 * when a balance-affecting record has no account), failing closes the record.
 */
export function useSetPaymentStatus(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}) {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();

  return useMutation<PaymentRecordRow, Error, { paymentId: string; newStatus: SettablePaymentStatus }>({
    mutationFn: async ({ paymentId, newStatus }) => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const args: Database['public']['Functions']['set_payment_status']['Args'] = {
          p_organization_id: organizationId,
          p_payment_id: paymentId,
          p_new_status: newStatus,
        };
        if (userId) args.p_actor_id = userId;
        const { data, error } = await supabase.rpc('set_payment_status', args);
        if (error) throw error;
        if (!data) throw new Error('set_payment_status returned no row.');
        return data;
      } catch (cause) {
        throw logFinanceError('set-payment-status', cause);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: financeKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export interface DuplicateProbe {
  paymentType: string;
  amount: string;
  paymentDate: string;
  accountId: string | null;
}

/**
 * Duplicate guard (finance.md §5): an existing ledger row with the same
 * (payment_type, amount, payment_date, account_id — null matches null) before
 * the record is created. Existence only — no row data is read beyond ids.
 */
export async function findDuplicatePayment(
  organizationId: string,
  probe: DuplicateProbe,
): Promise<boolean> {
  let query = supabase
    .from('payment_records')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('payment_type', probe.paymentType)
    .eq('amount', probe.amount)
    .eq('payment_date', probe.paymentDate);
  query =
    probe.accountId !== null && probe.accountId.length > 0
      ? query.eq('account_id', probe.accountId)
      : query.is('account_id', null);
  const { data, error } = await query.limit(1);
  if (error) throw logFinanceError('duplicate-check', error);
  return (data ?? []).length > 0;
}
