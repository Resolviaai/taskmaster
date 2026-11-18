import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import {
  allocatePaymentToInvoice,
  createAccount,
  createCategory,
  createExpense,
  createFounderTransaction,
  createInvoice,
  createJournalEntry,
  getActiveMoneyGoalSummary,
  getEarliestPaymentDate,
  getEditorPayablesSummary,
  getFinanceMonthOverview,
  getInvoiceDetail,
  listAccounts,
  listCategories,
  listExpenses,
  listFounderTransactions,
  listInvoices,
  listJournalEntries,
  listOrgClientsForFinance,
  listOrgFounders,
  listPayments,
  postJournalEntry,
  recordTransaction,
  reverseTransaction,
  transitionPendingPayment,
  updateAccount,
  updateExpenseStatus,
  updateInvoiceStatus,
  type ListPaymentsFilters,
} from '@/services/finance.service';
import type {
  CreateAccountInput,
  CreateCategoryInput,
  CreateExpenseInput,
  CreateFounderTransactionInput,
  CreateInvoiceInput,
  CreateJournalEntryInput,
  CreatePaymentAllocationInput,
  CreateTransactionInput,
  ReverseTransactionInput,
  TransitionPendingPaymentInput,
  UpdateAccountInput,
} from '@/schemas/finance.schema';

/* ========================================================================== */
/* Queries                                                                    */
/* ========================================================================== */

export function useFinanceMonthOverview(params: {
  organizationId: string | undefined;
  monthKey: string;
  timeZone?: string | null;
  defaultCurrency?: string | null;
}) {
  const { organizationId, monthKey, timeZone, defaultCurrency } = params;
  return useQuery({
    queryKey: queryKeys.finance.monthOverview(organizationId ?? 'none', monthKey),
    enabled: Boolean(organizationId),
    queryFn: () =>
      getFinanceMonthOverview({
        organizationId: organizationId!,
        monthKey,
        timeZone,
        defaultCurrency,
      }),
  });
}

export function useEarliestPaymentDate(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['finance', 'earliest-date', organizationId ?? 'none'] as const,
    enabled: Boolean(organizationId),
    queryFn: () => getEarliestPaymentDate(organizationId!),
  });
}

export function useFinanceActiveGoal(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['finance', 'active-goal', organizationId ?? 'none'] as const,
    enabled: Boolean(organizationId),
    queryFn: () => getActiveMoneyGoalSummary(organizationId!),
  });
}

export function useFinanceEditorPayablesSummary(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['finance', 'editor-payables-summary', organizationId ?? 'none'] as const,
    enabled: Boolean(organizationId),
    queryFn: () => getEditorPayablesSummary(organizationId!),
  });
}

export function useFinancePayments(
  organizationId: string | undefined,
  filters: ListPaymentsFilters = {},
) {
  return useQuery({
    queryKey: queryKeys.finance.payments(
      organizationId ?? 'none',
      filters as Record<string, unknown>,
    ),
    enabled: Boolean(organizationId),
    queryFn: () => listPayments(organizationId!, filters),
  });
}

export function useFinanceAccounts(organizationId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.finance.accounts(organizationId ?? 'none'),
    enabled: Boolean(organizationId),
    queryFn: () => listAccounts(organizationId!),
  });
}

export function useFinanceCategories(organizationId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.finance.categories(organizationId ?? 'none'),
    enabled: Boolean(organizationId),
    queryFn: () => listCategories(organizationId!),
  });
}

export function useFinanceInvoices(
  organizationId: string | undefined,
  statusFilter = 'all',
) {
  return useQuery({
    queryKey: queryKeys.finance.invoices(organizationId ?? 'none', { status: statusFilter }),
    enabled: Boolean(organizationId),
    queryFn: () => listInvoices(organizationId!, statusFilter),
  });
}

export function useFinanceInvoiceDetail(
  organizationId: string | undefined,
  invoiceId: string | null,
) {
  return useQuery({
    queryKey: queryKeys.finance.invoiceDetail(organizationId ?? 'none', invoiceId ?? 'none'),
    enabled: Boolean(organizationId && invoiceId),
    queryFn: () => getInvoiceDetail(organizationId!, invoiceId!),
  });
}

export function useFinanceExpenses(
  organizationId: string | undefined,
  statusFilter = 'all',
) {
  return useQuery({
    queryKey: queryKeys.finance.expenses(organizationId ?? 'none', { status: statusFilter }),
    enabled: Boolean(organizationId),
    queryFn: () => listExpenses(organizationId!, statusFilter),
  });
}

export function useFinanceFounderTransactions(
  organizationId: string | undefined,
  founderId = 'all',
) {
  return useQuery({
    queryKey: queryKeys.finance.founderTransactions(organizationId ?? 'none', {
      founderId,
    }),
    enabled: Boolean(organizationId),
    queryFn: () => listFounderTransactions(organizationId!, founderId),
  });
}

export function useFinanceJournalEntries(
  organizationId: string | undefined,
  statusFilter = 'all',
) {
  return useQuery({
    queryKey: queryKeys.finance.journalEntries(organizationId ?? 'none', {
      status: statusFilter,
    }),
    enabled: Boolean(organizationId),
    queryFn: () => listJournalEntries(organizationId!, statusFilter),
  });
}

export function useFinanceFounders(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['finance', 'founders-lookup', organizationId ?? 'none'] as const,
    enabled: Boolean(organizationId),
    queryFn: () => listOrgFounders(organizationId!),
    staleTime: 5 * 60_000,
  });
}

export function useFinanceClients(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['finance', 'clients-lookup', organizationId ?? 'none'] as const,
    enabled: Boolean(organizationId),
    queryFn: () => listOrgClientsForFinance(organizationId!),
    staleTime: 2 * 60_000,
  });
}

/* ========================================================================== */
/* Mutations                                                                  */
/* ========================================================================== */

export function useRecordTransaction(organizationId: string | undefined, userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTransactionInput) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready.');
      return recordTransaction({ organizationId, userId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useTransitionPendingPayment(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TransitionPendingPaymentInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return transitionPendingPayment({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useReverseTransaction(
  organizationId: string | undefined,
  userId: string | undefined,
  timeZone?: string | null,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ReverseTransactionInput) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready.');
      return reverseTransaction({ organizationId, userId, timeZone, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useCreateAccount(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAccountInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return createAccount({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}

export function useUpdateAccount(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateAccountInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return updateAccount({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}

export function useCreateCategory(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCategoryInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return createCategory({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.categories(organizationId ?? 'none') });
    },
  });
}

export function useCreateInvoice(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInvoiceInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return createInvoice({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
      void qc.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useUpdateInvoiceStatus(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { invoiceId: string; status: string }) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return updateInvoiceStatus({
        organizationId,
        invoiceId: vars.invoiceId,
        status: vars.status,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
      void qc.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useAllocatePaymentToInvoice(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePaymentAllocationInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return allocatePaymentToInvoice({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
      void qc.invalidateQueries({ queryKey: queryKeys.clients.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useCreateExpense(organizationId: string | undefined, userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { input: CreateExpenseInput; receiptFile?: File | null }) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready.');
      return createExpense({
        organizationId,
        userId,
        input: vars.input,
        receiptFile: vars.receiptFile,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}

export function useUpdateExpenseStatus(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { expenseId: string; status: string }) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return updateExpenseStatus({
        organizationId,
        expenseId: vars.expenseId,
        status: vars.status,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}

export function useCreateFounderTransaction(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateFounderTransactionInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return createFounderTransaction({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}

export function useCreateJournalEntry(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateJournalEntryInput) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready.');
      return createJournalEntry({ organizationId, userId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}

export function usePostJournalEntry(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (entryId: string) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return postJournalEntry({ organizationId, entryId });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
    },
  });
}
