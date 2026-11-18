import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';
import { clientsKeys, logClientsError } from './use-clients-shared';

/**
 * Client money reads (spec §4, financial-safety rules):
 *
 * - Invoices are raw rows; totals render in EACH invoice's own currency
 *   (invoices default USD — never assumed INR) with no arithmetic.
 * - The outstanding figure comes ONLY from the `get_client_money_summary`
 *   SQL RPC (open invoices minus completed allocations, per currency). A
 *   failed RPC is an ERROR state — never ₹0; an empty result is a legitimate
 *   "no open invoices".
 * - Money actually received: `payment_records` has no client_id, so it is
 *   reached through `payment_allocations` on this client's invoice ids.
 *   One row renders per PAYMENT record (a payment split across invoices is
 *   still one record — never re-summed in JS); amounts show the payment's
 *   own currency.
 */

/** Exactly the columns the client-invoices query selects (keep in sync). */
export const CLIENT_INVOICE_COLUMNS =
  'id,invoice_number,issue_date,due_date,currency,total_amount,status';

export interface ClientInvoiceRow {
  id: string;
  invoice_number: string;
  issue_date: string;
  due_date: string | null;
  currency: string;
  total_amount: string;
  status: string;
}

export function useClientInvoices(organizationId: string | undefined, clientId: string | undefined) {
  return useQuery<ClientInvoiceRow[], Error>({
    queryKey: clientsKeys.invoices(organizationId ?? 'unknown', clientId ?? 'unknown'),
    enabled: organizationId !== undefined && clientId !== undefined,
    queryFn: async () => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('invoices')
          .select(CLIENT_INVOICE_COLUMNS)
          .eq('organization_id', organizationId)
          .eq('client_id', clientId)
          .order('issue_date', { ascending: false });
        if (error) throw error;
        return (data ?? []) as ClientInvoiceRow[];
      } catch (cause) {
        throw logClientsError('client-invoices', cause);
      }
    },
  });
}

/** Row shape of the `get_client_money_summary` RPC (from generated types). */
export type ClientMoneySummaryRow =
  Database['public']['Functions']['get_client_money_summary']['Returns'][number];

export function useClientMoneySummary(
  organizationId: string | undefined,
  clientId: string | undefined,
) {
  return useQuery<ClientMoneySummaryRow[], Error>({
    queryKey: clientsKeys.moneySummary(organizationId ?? 'unknown', clientId ?? 'unknown'),
    enabled: organizationId !== undefined && clientId !== undefined,
    queryFn: async () => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc('get_client_money_summary', {
          p_organization_id: organizationId,
          p_client_id: clientId,
        });
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logClientsError('client-money-summary', cause);
      }
    },
  });
}

export interface ClientPaymentRow {
  id: string;
  amount: string;
  currency: string;
  paymentDate: string;
  description: string | null;
}

export interface ClientPaymentsState {
  /** Completed payments linked to this client's invoices (deduped per payment). */
  rows: ClientPaymentRow[];
  /** Invoice numbers covered by each payment, for traceable row captions. */
  invoiceNumbersByPaymentId: Record<string, string[]>;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/**
 * The chain: invoice ids → allocations → completed payment records. Disabled
 * with placeholder keys until ids are known; `invoiceIds === null` means the
 * invoices query hasn't resolved yet, `[]` means the client provably has no
 * invoices (dependents can never match, so they never fetch).
 */
export function useClientReceivedPayments(
  organizationId: string | undefined,
  clientId: string | undefined,
  invoiceIds: string[] | null,
  invoiceNumberById: Record<string, string>,
): ClientPaymentsState {
  const idsKey = invoiceIds === null ? 'unknown' : invoiceIds.length === 0 ? 'none' : invoiceIds.join(',');

  const allocationsQuery = useQuery<
    Array<{ id: string; payment_id: string; invoice_id: string | null }>,
    Error
  >({
    queryKey: clientsKeys.allocations(organizationId ?? 'unknown', clientId ?? 'unknown', idsKey),
    enabled:
      organizationId !== undefined &&
      clientId !== undefined &&
      invoiceIds !== null &&
      invoiceIds.length > 0,
    queryFn: async () => {
      if (!organizationId || !clientId || invoiceIds === null || invoiceIds.length === 0) {
        throw new Error('Invoices are not loaded yet.');
      }
      try {
        const { data, error } = await supabase
          .from('payment_allocations')
          .select('id,payment_id,invoice_id')
          .eq('organization_id', organizationId)
          .in('invoice_id', invoiceIds);
        if (error) throw error;
        return (data ?? []) as Array<{ id: string; payment_id: string; invoice_id: string | null }>;
      } catch (cause) {
        throw logClientsError('client-allocations', cause);
      }
    },
  });

  const paymentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of allocationsQuery.data ?? []) ids.add(row.payment_id);
    return [...ids].sort();
  }, [allocationsQuery.data]);

  const paymentsKey = paymentIds.length === 0 ? 'none' : paymentIds.join(',');

  const paymentsQuery = useQuery<
    Array<{ id: string; amount: string; currency: string; payment_date: string; description: string | null }>,
    Error
  >({
    queryKey: clientsKeys.payments(organizationId ?? 'unknown', clientId ?? 'unknown', paymentsKey),
    enabled: organizationId !== undefined && paymentIds.length > 0,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('payment_records')
          .select('id,amount,currency,payment_date,description')
          .eq('organization_id', organizationId)
          .eq('status', 'completed')
          .in('id', paymentIds);
        if (error) throw error;
        return (data ?? []) as Array<{
          id: string;
          amount: string;
          currency: string;
          payment_date: string;
          description: string | null;
        }>;
      } catch (cause) {
        throw logClientsError('client-payments', cause);
      }
    },
  });

  const rows = useMemo<ClientPaymentRow[]>(() => {
    const byPayment = new Map<string, ClientPaymentRow>();
    for (const row of paymentsQuery.data ?? []) {
      byPayment.set(row.id, {
        id: row.id,
        amount: row.amount,
        currency: row.currency,
        paymentDate: row.payment_date,
        description: row.description,
      });
    }
    return [...byPayment.values()].sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [paymentsQuery.data]);

  const invoiceNumbersByPaymentId = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const row of allocationsQuery.data ?? []) {
      if (row.invoice_id === null) continue;
      const invoiceNumber = invoiceNumberById[row.invoice_id];
      if (!invoiceNumber) continue;
      const list = map[row.payment_id] ?? [];
      list.push(invoiceNumber);
      map[row.payment_id] = list;
    }
    return map;
  }, [allocationsQuery.data, invoiceNumberById]);

  const paymentsPending =
    paymentIds.length > 0 && paymentsQuery.isPending && paymentsQuery.fetchStatus !== 'idle';

  return {
    rows,
    invoiceNumbersByPaymentId,
    isLoading: allocationsQuery.isLoading || paymentsPending,
    isError: allocationsQuery.isError || paymentsQuery.isError,
    refetch: () => {
      void allocationsQuery.refetch();
      void paymentsQuery.refetch();
    },
  };
}
