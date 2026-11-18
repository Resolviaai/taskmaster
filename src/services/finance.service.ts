import {
  addDecimalStrings,
  AppError,
  compareDecimalStrings,
  createSignedFileUrl,
  formatDecimalForStorage,
  isMissingSchemaError,
  normalizeSupabaseError,
  nowIso,
  percentOfDecimalStrings,
  subDecimalStrings,
  sumDecimalStrings,
  uploadOrgFile,
  validateInput,
} from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { orgDateKey, safeTimeZone } from '@/hooks/use-dashboard-day';
import {
  buildDuplicateGuardSignature,
  computeInvoiceTotals,
  createAccountSchema,
  createCategorySchema,
  createExpenseSchema,
  createFounderTransactionSchema,
  createInvoiceSchema,
  createJournalEntrySchema,
  createPaymentAllocationSchema,
  createTransactionSchema,
  evaluateJournalBalance,
  getMonthWindow,
  resolveBalanceDirection,
  reverseTransactionSchema,
  transitionPendingPaymentSchema,
  updateAccountSchema,
  updateExpenseStatusSchema,
  updateInvoiceStatusSchema,
  type CreateAccountInput,
  type CreateCategoryInput,
  type CreateExpenseInput,
  type CreateFounderTransactionInput,
  type CreateInvoiceInput,
  type CreateJournalEntryInput,
  type CreatePaymentAllocationInput,
  type CreateTransactionInput,
  type ReverseTransactionInput,
  type TransitionPendingPaymentInput,
  type UpdateAccountInput,
} from '@/schemas/finance.schema';
import type { Tables } from '@/types/database.types';

/* ========================================================================== */
/* Public Return Types                                                        */
/* ========================================================================== */

export type FinancialAccountRow = Tables<'financial_accounts'>;
export type FinancialCategoryRow = Tables<'financial_categories'>;
export type PaymentRecordRow = Tables<'payment_records'>;
export type InvoiceRow = Tables<'invoices'>;
export type InvoiceItemRow = Tables<'invoice_items'>;
export type PaymentAllocationRow = Tables<'payment_allocations'>;
export type CompanyExpenseRow = Tables<'company_expenses'>;
export type FounderTransactionRow = Tables<'founder_transactions'>;
export type JournalEntryRow = Tables<'journal_entries'>;
export type JournalLineRow = Tables<'journal_lines'>;

export interface CurrencyTotal {
  currency: string;
  amount: string;
}

export interface DailyIncomePoint {
  day: number;
  dateKey: string;
  dailyAmount: string;
  cumulativeAmount: string;
}

export interface FinanceMonthOverview {
  monthKey: string;
  monthStart: string;
  monthEnd: string;
  defaultCurrency: string;
  incomeReceived: string;
  companyExpensesPaid: string;
  editorPaymentsPaid: string;
  totalExpensesPaid: string;
  profit: string;
  totalCashBalance: string;
  outstandingReceivables: string;
  outstandingPayables: string;
  incomeByCurrency: CurrencyTotal[];
  expensesByCurrency: CurrencyTotal[];
  cashBalanceByCurrency: CurrencyTotal[];
  receivablesByCurrency: CurrencyTotal[];
  payablesByCurrency: CurrencyTotal[];
  dailyCumulativeIncome: DailyIncomePoint[];
  source: 'rpc' | 'fallback';
}

export interface ActiveMoneyGoalSummary {
  id: string;
  title: string;
  target_amount: string;
  contributed_amount: string;
  progress_percent: number;
  currency: string;
  target_date: string | null;
}

export interface EditorPayablesSummary {
  pendingCount: number;
  partiallyPaidCount: number;
  totalOpenCount: number;
  totalsByCurrency: CurrencyTotal[];
}

export interface FinanceFounderOption {
  id: string;
  full_name: string | null;
  email: string | null;
}

export interface FinanceClientOption {
  id: string;
  name: string;
  company_name: string | null;
  status: string;
}

export interface DuplicatePaymentMatch {
  id: string;
  payment_type: string;
  amount: string;
  currency: string;
  payment_date: string;
  account_id: string | null;
  description: string | null;
  status: string;
}

export interface RecordTransactionResult {
  payment: PaymentRecordRow;
  balanceWarning?: string;
}

export interface ReverseTransactionResult {
  originalId: string;
  compensatingId?: string;
  newAccountBalance: string | null;
  balanceWarning?: string;
}

export interface EnrichedInvoice extends InvoiceRow {
  clientName: string;
  allocatedAmount: string;
  outstandingAmount: string;
}

export interface InvoiceDetailData {
  invoice: EnrichedInvoice;
  items: InvoiceItemRow[];
  allocations: (PaymentAllocationRow & {
    paymentDate?: string;
    paymentCurrency?: string;
    paymentStatus?: string;
    paymentDescription?: string | null;
  })[];
}

export interface EnrichedJournalEntry extends JournalEntryRow {
  lines: (JournalLineRow & { accountName: string; accountCurrency: string })[];
  totalDebit: string;
  totalCredit: string;
  isBalanced: boolean;
}

/* ========================================================================== */
/* Internal BigInt Grouping Helpers                                           */
/* ========================================================================== */

function groupAmountsByCurrency(
  rows: readonly { currency: string; amount: string }[],
): CurrencyTotal[] {
  const map = new Map<string, string[]>();
  for (const row of rows) {
    const code = (row.currency || 'INR').trim().toUpperCase();
    const list = map.get(code) ?? [];
    list.push(row.amount);
    map.set(code, list);
  }

  return Array.from(map.entries())
    .map(([currency, amounts]) => ({
      currency,
      amount: sumDecimalStrings(amounts, 2),
    }))
    .sort((a, b) => (a.currency === 'INR' ? -1 : b.currency === 'INR' ? 1 : a.currency.localeCompare(b.currency)));
}

function buildDailyCumulativeSeries(
  monthKey: string,
  daysInMonth: number,
  incomeRows: readonly { payment_date: string; amount: string }[],
): DailyIncomePoint[] {
  const byDate = new Map<string, string[]>();
  for (const row of incomeRows) {
    const list = byDate.get(row.payment_date) ?? [];
    list.push(row.amount);
    byDate.set(row.payment_date, list);
  }

  const points: DailyIncomePoint[] = [];
  let running = '0.00';

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${monthKey}-${String(day).padStart(2, '0')}`;
    const dayAmounts = byDate.get(dateKey);
    const dailyAmount = dayAmounts ? sumDecimalStrings(dayAmounts, 2) : '0.00';
    running = addDecimalStrings(running, dailyAmount, 2);
    points.push({
      day,
      dateKey,
      dailyAmount,
      cumulativeAmount: running,
    });
  }

  return points;
}

/**
 * Applies a BigInt balance delta to `financial_accounts.current_balance`
 * (fallback path when Migration 0005 atomic RPCs are not yet deployed).
 */
async function applyAccountBalanceDeltaFallback(params: {
  organizationId: string;
  accountId: string;
  amount: string;
  direction: 'inflow' | 'outflow' | 'neutral';
}): Promise<{ newBalance: string | null; warning?: string }> {
  const { organizationId, accountId, amount, direction } = params;
  if (direction === 'neutral') return { newBalance: null };

  try {
    const { data: account, error: fetchErr } = await supabase
      .from('financial_accounts')
      .select('id,current_balance')
      .eq('organization_id', organizationId)
      .eq('id', accountId)
      .single();

    if (fetchErr || !account) {
      return {
        newBalance: null,
        warning:
          'Ledger record saved, but the linked account balance could not be fetched for automatic update. Please reconcile the account.',
      };
    }

    const nextBalance =
      direction === 'inflow'
        ? addDecimalStrings(account.current_balance, amount, 2)
        : subDecimalStrings(account.current_balance, amount, 2);

    const { error: updateErr } = await supabase
      .from('financial_accounts')
      .update({ current_balance: nextBalance, updated_at: nowIso() })
      .eq('organization_id', organizationId)
      .eq('id', accountId);

    if (updateErr) {
      return {
        newBalance: null,
        warning:
          'Ledger record saved, but updating the account balance failed. Please verify the account balance manually.',
      };
    }

    return { newBalance: nextBalance };
  } catch {
    return {
      newBalance: null,
      warning:
        'Ledger record saved, but updating the account balance encountered an error. Please verify the account balance.',
    };
  }
}

/* ========================================================================== */
/* 1. Monthly Overview & Summary Reads                                        */
/* ========================================================================== */

/**
 * Caches whether Migration 0005's `get_finance_month_overview` RPC is present in
 * the connected Supabase project so missing-RPC 404s aren't re-fired on every
 * render or month switch.
 */
let supportsFinance0005Rpc: boolean | null = null;

export async function getFinanceMonthOverview(params: {
  organizationId: string;
  monthKey: string;
  timeZone?: string | null;
  defaultCurrency?: string | null;
}): Promise<FinanceMonthOverview> {
  const { organizationId, monthKey } = params;
  const tz = safeTimeZone(params.timeZone ?? 'Asia/Kolkata');
  const defaultCurrency = (params.defaultCurrency ?? 'INR').trim().toUpperCase();
  const window = getMonthWindow(monthKey);
  const currentMonthKey = orgDateKey(tz).slice(0, 7);

  // Fetch month completed payment_records + active accounts + open invoices/payables
  // so we always have daily cumulative income points and multi-currency breakdowns.
  const [rpcRes, monthPaymentsRes, accountsRes, openInvoicesRes, openPayablesRes] =
    await Promise.all([
      supportsFinance0005Rpc === false
        ? Promise.resolve({ data: null, error: null })
        : supabase.rpc('get_finance_month_overview', {
            p_organization_id: organizationId,
            p_month_start: window.monthStart,
          }),
      supabase
        .from('payment_records')
        .select('id,payment_type,amount,currency,payment_date,status')
        .eq('organization_id', organizationId)
        .eq('status', 'completed')
        .gte('payment_date', window.monthStart)
        .lt('payment_date', window.monthEnd)
        .order('payment_date', { ascending: true }),
      supabase
        .from('financial_accounts')
        .select('id,currency,current_balance,is_active')
        .eq('organization_id', organizationId)
        .eq('is_active', true),
      supabase
        .from('invoices')
        .select('id,currency,total_amount,status')
        .eq('organization_id', organizationId)
        .in('status', ['sent', 'partially_paid', 'overdue']),
      supabase
        .from('editor_payables')
        .select('id,currency,amount,status')
        .eq('organization_id', organizationId)
        .in('status', ['pending', 'partially_paid']),
    ]);

  if (monthPaymentsRes.error) throw normalizeSupabaseError(monthPaymentsRes.error);
  if (accountsRes.error) throw normalizeSupabaseError(accountsRes.error);
  if (openInvoicesRes.error) throw normalizeSupabaseError(openInvoicesRes.error);
  if (openPayablesRes.error) throw normalizeSupabaseError(openPayablesRes.error);

  const monthPayments = monthPaymentsRes.data ?? [];
  const activeAccounts = accountsRes.data ?? [];
  const openInvoices = openInvoicesRes.data ?? [];
  const openPayables = openPayablesRes.data ?? [];

  // Batch-load completed payment allocations for open invoices and open payables (no N+1)
  const invoiceIds = openInvoices.map((i) => i.id);
  const payableIds = openPayables.map((p) => p.id);

  let invoiceAllocations: { invoice_id: string | null; amount: string; payment_id: string }[] = [];
  let payableAllocations: { editor_payable_id: string | null; amount: string; payment_id: string }[] =
    [];

  const allocQueries: Promise<void>[] = [];
  if (invoiceIds.length > 0) {
    allocQueries.push(
      (async () => {
        const { data, error } = await supabase
          .from('payment_allocations')
          .select('invoice_id,amount,payment_id')
          .eq('organization_id', organizationId)
          .in('invoice_id', invoiceIds);
        if (error) throw normalizeSupabaseError(error);
        invoiceAllocations = data ?? [];
      })(),
    );
  }
  if (payableIds.length > 0) {
    allocQueries.push(
      (async () => {
        const { data, error } = await supabase
          .from('payment_allocations')
          .select('editor_payable_id,amount,payment_id')
          .eq('organization_id', organizationId)
          .in('editor_payable_id', payableIds);
        if (error) throw normalizeSupabaseError(error);
        payableAllocations = data ?? [];
      })(),
    );
  }
  await Promise.all(allocQueries);

  // Filter allocations to only completed payment_records in one batched query
  const allAllocPaymentIds = Array.from(
    new Set([
      ...invoiceAllocations.map((a) => a.payment_id),
      ...payableAllocations.map((a) => a.payment_id),
    ]),
  );
  const completedPaymentIdSet = new Set<string>();
  if (allAllocPaymentIds.length > 0) {
    const { data: allocPayments, error: allocPayErr } = await supabase
      .from('payment_records')
      .select('id,status')
      .eq('organization_id', organizationId)
      .eq('status', 'completed')
      .in('id', allAllocPaymentIds);
    if (allocPayErr) throw normalizeSupabaseError(allocPayErr);
    for (const row of allocPayments ?? []) {
      completedPaymentIdSet.add(row.id);
    }
  }

  // Build per-invoice and per-payable remaining amounts via BigInt
  const paidByInvoice = new Map<string, string[]>();
  for (const alloc of invoiceAllocations) {
    if (!alloc.invoice_id || !completedPaymentIdSet.has(alloc.payment_id)) continue;
    const list = paidByInvoice.get(alloc.invoice_id) ?? [];
    list.push(alloc.amount);
    paidByInvoice.set(alloc.invoice_id, list);
  }

  const remainingInvoiceRows = openInvoices.map((inv) => {
    const paid = sumDecimalStrings(paidByInvoice.get(inv.id) ?? [], 2);
    const diff = subDecimalStrings(inv.total_amount, paid, 2);
    const remaining = compareDecimalStrings(diff, '0') > 0 ? diff : '0.00';
    return { currency: inv.currency, amount: remaining };
  });

  const paidByPayable = new Map<string, string[]>();
  for (const alloc of payableAllocations) {
    if (!alloc.editor_payable_id || !completedPaymentIdSet.has(alloc.payment_id)) continue;
    const list = paidByPayable.get(alloc.editor_payable_id) ?? [];
    list.push(alloc.amount);
    paidByPayable.set(alloc.editor_payable_id, list);
  }

  const remainingPayableRows = openPayables.map((ep) => {
    const paid = sumDecimalStrings(paidByPayable.get(ep.id) ?? [], 2);
    const diff = subDecimalStrings(ep.amount, paid, 2);
    const remaining = compareDecimalStrings(diff, '0') > 0 ? diff : '0.00';
    return { currency: ep.currency, amount: remaining };
  });

  const incomeRows = monthPayments.filter(
    (p) => p.payment_type === 'client_payment' || p.payment_type === 'company_income',
  );
  const compExpRows = monthPayments.filter((p) => p.payment_type === 'company_expense');
  const editorExpRows = monthPayments.filter((p) => p.payment_type === 'editor_payment');

  const incomeByCurrency = groupAmountsByCurrency(incomeRows);
  const expensesByCurrency = groupAmountsByCurrency([...compExpRows, ...editorExpRows]);
  const cashBalanceByCurrency = groupAmountsByCurrency(
    activeAccounts.map((a) => ({ currency: a.currency, amount: a.current_balance })),
  );
  const receivablesByCurrency = groupAmountsByCurrency(remainingInvoiceRows);
  const payablesByCurrency = groupAmountsByCurrency(remainingPayableRows);

  // Build daily cumulative chart from primary currency (or all rows if single currency)
  const primaryIncomeRows =
    incomeByCurrency.length <= 1
      ? incomeRows
      : incomeRows.filter((r) => (r.currency || 'INR').toUpperCase() === defaultCurrency);
  const dailyCumulativeIncome = buildDailyCumulativeSeries(
    window.monthKey,
    window.daysInMonth,
    primaryIncomeRows,
  );

  // Path A: Migration 0005 RPC succeeded
  if (!rpcRes.error && rpcRes.data && rpcRes.data[0]) {
    supportsFinance0005Rpc = true;
    const row = rpcRes.data[0];
    return {
      monthKey: window.monthKey,
      monthStart: row.month_start,
      monthEnd: row.month_end,
      defaultCurrency,
      incomeReceived: formatDecimalForStorage(row.income_received, 2),
      companyExpensesPaid: formatDecimalForStorage(row.company_expenses_paid, 2),
      editorPaymentsPaid: formatDecimalForStorage(row.editor_payments_paid, 2),
      totalExpensesPaid: formatDecimalForStorage(row.total_expenses_paid, 2),
      profit: formatDecimalForStorage(row.profit, 2),
      totalCashBalance: formatDecimalForStorage(row.total_cash_balance, 2),
      outstandingReceivables: formatDecimalForStorage(row.outstanding_receivables, 2),
      outstandingPayables: formatDecimalForStorage(row.outstanding_payables, 2),
      incomeByCurrency,
      expensesByCurrency,
      cashBalanceByCurrency,
      receivablesByCurrency,
      payablesByCurrency,
      dailyCumulativeIncome,
      source: 'rpc',
    };
  }

  // If the RPC failed for a non-schema reason (e.g. network / RLS), surface the error honestly!
  if (rpcRes.error) {
    if (!isMissingSchemaError(rpcRes.error)) {
      throw normalizeSupabaseError(rpcRes.error);
    }
    supportsFinance0005Rpc = false;
  }

  // Path B: Graceful fallback when 0005 RPC is not yet pushed.
  // For the current month, prefer live SQL `get_month_money_summary` for income/expenses/profit.
  let incomeReceived = sumDecimalStrings(
    incomeRows.map((r) => r.amount),
    2,
  );
  const companyExpensesPaid = sumDecimalStrings(
    compExpRows.map((r) => r.amount),
    2,
  );
  const editorPaymentsPaid = sumDecimalStrings(
    editorExpRows.map((r) => r.amount),
    2,
  );
  let totalExpensesPaid = addDecimalStrings(companyExpensesPaid, editorPaymentsPaid, 2);
  let profit = subDecimalStrings(incomeReceived, totalExpensesPaid, 2);

  if (window.monthKey === currentMonthKey) {
    const { data: liveSummary, error: liveErr } = await supabase.rpc('get_month_money_summary', {
      p_organization_id: organizationId,
    });
    if (liveErr && !isMissingSchemaError(liveErr)) {
      throw normalizeSupabaseError(liveErr);
    }
    if (!liveErr && liveSummary && liveSummary[0]) {
      incomeReceived = formatDecimalForStorage(liveSummary[0].income_received, 2);
      totalExpensesPaid = formatDecimalForStorage(liveSummary[0].expenses_paid, 2);
      profit = formatDecimalForStorage(liveSummary[0].profit, 2);
    }
  }

  const totalCashBalance = sumDecimalStrings(
    activeAccounts.map((a) => a.current_balance),
    2,
  );
  const outstandingReceivables = sumDecimalStrings(
    remainingInvoiceRows.map((r) => r.amount),
    2,
  );
  const outstandingPayables = sumDecimalStrings(
    remainingPayableRows.map((r) => r.amount),
    2,
  );

  return {
    monthKey: window.monthKey,
    monthStart: window.monthStart,
    monthEnd: window.monthEnd,
    defaultCurrency,
    incomeReceived,
    companyExpensesPaid,
    editorPaymentsPaid,
    totalExpensesPaid,
    profit,
    totalCashBalance,
    outstandingReceivables,
    outstandingPayables,
    incomeByCurrency,
    expensesByCurrency,
    cashBalanceByCurrency,
    receivablesByCurrency,
    payablesByCurrency,
    dailyCumulativeIncome,
    source: 'fallback',
  };
}

export async function getEarliestPaymentDate(organizationId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('payment_records')
    .select('payment_date')
    .eq('organization_id', organizationId)
    .order('payment_date', { ascending: true })
    .limit(1);

  if (error) throw normalizeSupabaseError(error);
  return data?.[0]?.payment_date ?? null;
}

export async function getActiveMoneyGoalSummary(
  organizationId: string,
): Promise<ActiveMoneyGoalSummary | null> {
  const { data, error } = await supabase.rpc('get_active_money_goal', {
    p_organization_id: organizationId,
  });

  if (!error) {
    return data?.[0] ?? null;
  }
  if (!isMissingSchemaError(error)) {
    throw normalizeSupabaseError(error);
  }

  // Fallback if RPC missing
  const { data: goals, error: goalErr } = await supabase
    .from('money_goals')
    .select('id,title,target_amount,currency,target_date')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .order('target_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
    .limit(1);

  if (goalErr) throw normalizeSupabaseError(goalErr);
  const goal = goals?.[0];
  if (!goal) return null;

  const { data: contribs, error: contribErr } = await supabase
    .from('money_goal_contributions')
    .select('amount')
    .eq('organization_id', organizationId)
    .eq('goal_id', goal.id);
  if (contribErr) throw normalizeSupabaseError(contribErr);

  const contributed = sumDecimalStrings(
    (contribs ?? []).map((c) => c.amount),
    2,
  );
  return {
    id: goal.id,
    title: goal.title,
    target_amount: formatDecimalForStorage(goal.target_amount, 2),
    contributed_amount: contributed,
    progress_percent: percentOfDecimalStrings(contributed, goal.target_amount, 0),
    currency: goal.currency,
    target_date: goal.target_date,
  };
}

export async function getEditorPayablesSummary(
  organizationId: string,
): Promise<EditorPayablesSummary> {
  const { data: payables, error } = await supabase
    .from('editor_payables')
    .select('id,amount,currency,status')
    .eq('organization_id', organizationId)
    .in('status', ['pending', 'partially_paid']);

  if (error) throw normalizeSupabaseError(error);
  const rows = payables ?? [];

  if (rows.length === 0) {
    return {
      pendingCount: 0,
      partiallyPaidCount: 0,
      totalOpenCount: 0,
      totalsByCurrency: [],
    };
  }

  const payableIds = rows.map((r) => r.id);
  const { data: allocs, error: allocErr } = await supabase
    .from('payment_allocations')
    .select('editor_payable_id,amount,payment_id')
    .eq('organization_id', organizationId)
    .in('editor_payable_id', payableIds);
  if (allocErr) throw normalizeSupabaseError(allocErr);

  const paymentIds = Array.from(new Set((allocs ?? []).map((a) => a.payment_id)));
  const completedSet = new Set<string>();
  if (paymentIds.length > 0) {
    const { data: completedPays, error: payErr } = await supabase
      .from('payment_records')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('status', 'completed')
      .in('id', paymentIds);
    if (payErr) throw normalizeSupabaseError(payErr);
    for (const p of completedPays ?? []) completedSet.add(p.id);
  }

  const paidMap = new Map<string, string[]>();
  for (const a of allocs ?? []) {
    if (!a.editor_payable_id || !completedSet.has(a.payment_id)) continue;
    const list = paidMap.get(a.editor_payable_id) ?? [];
    list.push(a.amount);
    paidMap.set(a.editor_payable_id, list);
  }

  const outstandingRows = rows.map((row) => {
    const paid = sumDecimalStrings(paidMap.get(row.id) ?? [], 2);
    const rem = subDecimalStrings(row.amount, paid, 2);
    return {
      currency: row.currency,
      amount: compareDecimalStrings(rem, '0') > 0 ? rem : '0.00',
    };
  });

  return {
    pendingCount: rows.filter((r) => r.status === 'pending').length,
    partiallyPaidCount: rows.filter((r) => r.status === 'partially_paid').length,
    totalOpenCount: rows.length,
    totalsByCurrency: groupAmountsByCurrency(outstandingRows),
  };
}

/* ========================================================================== */
/* 2. Payments Ledger (List, Duplicate Guard, Record, Reverse, Transition)    */
/* ========================================================================== */

export interface ListPaymentsFilters {
  monthKey?: string;
  paymentType?: string;
  status?: string;
  search?: string;
  limit?: number;
}

export async function listPayments(
  organizationId: string,
  filters: ListPaymentsFilters = {},
): Promise<PaymentRecordRow[]> {
  let query = supabase
    .from('payment_records')
    .select(
      'id,organization_id,account_id,payment_type,amount,currency,payment_date,payment_method,transaction_reference,status,description,notes,recorded_by,created_at,updated_at',
    )
    .eq('organization_id', organizationId)
    .order('payment_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(filters.limit ?? 100);

  if (filters.monthKey && filters.monthKey !== 'all') {
    const window = getMonthWindow(filters.monthKey);
    query = query.gte('payment_date', window.monthStart).lt('payment_date', window.monthEnd);
  }

  if (filters.paymentType && filters.paymentType !== 'all') {
    query = query.eq('payment_type', filters.paymentType);
  }

  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }

  const { data, error } = await query;
  if (error) throw normalizeSupabaseError(error);

  const rows = data ?? [];
  const term = filters.search?.trim().toLowerCase();
  if (!term) return rows;

  return rows.filter((row) => {
    const haystack = [
      row.description ?? '',
      row.transaction_reference ?? '',
      row.payment_method ?? '',
      row.notes ?? '',
      row.payment_type,
      row.amount,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(term);
  });
}

export async function checkDuplicatePayment(
  organizationId: string,
  candidate: {
    payment_type: string;
    amount: string;
    payment_date: string;
    account_id?: string | null;
  },
): Promise<DuplicatePaymentMatch | null> {
  const targetSig = buildDuplicateGuardSignature(candidate);

  let query = supabase
    .from('payment_records')
    .select('id,payment_type,amount,currency,payment_date,account_id,description,status')
    .eq('organization_id', organizationId)
    .eq('payment_type', candidate.payment_type)
    .eq('payment_date', candidate.payment_date)
    .neq('status', 'refunded')
    .limit(20);

  if (candidate.account_id) {
    query = query.eq('account_id', candidate.account_id);
  } else {
    query = query.is('account_id', null);
  }

  const { data, error } = await query;
  if (error) throw normalizeSupabaseError(error);

  for (const row of data ?? []) {
    const rowSig = buildDuplicateGuardSignature({
      payment_type: row.payment_type,
      amount: row.amount,
      payment_date: row.payment_date,
      account_id: row.account_id,
    });
    if (rowSig === targetSig) {
      return row;
    }
  }
  return null;
}

export async function recordTransaction(params: {
  organizationId: string;
  userId: string;
  input: CreateTransactionInput;
}): Promise<RecordTransactionResult> {
  const { organizationId, userId } = params;
  const validated = validateInput(createTransactionSchema, params.input);

  // Duplicate guard (unless user explicitly confirmed override)
  if (!validated.confirm_duplicate) {
    const dup = await checkDuplicatePayment(organizationId, {
      payment_type: validated.payment_type,
      amount: validated.amount,
      payment_date: validated.payment_date,
      account_id: validated.account_id,
    });
    if (dup) {
      throw new AppError({
        code: 'CONFLICT',
        message:
          'A matching transaction with the same type, amount, date, and account already exists. Confirm to record it anyway.',
        status: 409,
        cause: dup,
      });
    }
  }

  const direction = resolveBalanceDirection(validated.payment_type, validated.balance_direction);

  // Attempt atomic RPC from Migration 0005
  const rpcRes = await supabase.rpc('record_payment_with_balance', {
    p_organization_id: organizationId,
    p_payment_type: validated.payment_type,
    p_amount: validated.amount,
    p_currency: validated.currency,
    p_payment_date: validated.payment_date,
    p_account_id: validated.account_id ?? null,
    p_payment_method: validated.payment_method ?? null,
    p_transaction_reference: validated.transaction_reference ?? null,
    p_status: validated.status,
    p_description: validated.description ?? null,
    p_notes: validated.notes ?? null,
    p_balance_direction: direction,
  });

  if (!rpcRes.error && rpcRes.data && rpcRes.data[0]) {
    const createdId = rpcRes.data[0].id;
    const { data: fullRow, error: fetchErr } = await supabase
      .from('payment_records')
      .select(
        'id,organization_id,account_id,payment_type,amount,currency,payment_date,payment_method,transaction_reference,status,description,notes,recorded_by,created_at,updated_at',
      )
      .eq('organization_id', organizationId)
      .eq('id', createdId)
      .single();

    if (!fetchErr && fullRow) {
      return { payment: fullRow };
    }
    const r = rpcRes.data[0];
    return {
      payment: {
        id: r.id,
        organization_id: r.organization_id,
        account_id: r.account_id,
        payment_type: r.payment_type,
        amount: r.amount,
        currency: r.currency,
        payment_date: r.payment_date,
        payment_method: validated.payment_method ?? null,
        transaction_reference: validated.transaction_reference ?? null,
        status: r.status,
        description: r.description,
        notes: validated.notes ?? null,
        recorded_by: userId,
        created_at: r.created_at,
        updated_at: r.created_at,
      },
    };
  }

  if (rpcRes.error && !isMissingSchemaError(rpcRes.error)) {
    throw normalizeSupabaseError(rpcRes.error);
  }

  // Graceful fallback when 0005 RPC is not yet applied
  const now = nowIso();
  const { data: inserted, error: insertErr } = await supabase
    .from('payment_records')
    .insert({
      organization_id: organizationId,
      account_id: validated.account_id ?? null,
      payment_type: validated.payment_type,
      amount: validated.amount,
      currency: validated.currency,
      payment_date: validated.payment_date,
      payment_method: validated.payment_method ?? null,
      transaction_reference: validated.transaction_reference ?? null,
      status: validated.status,
      description: validated.description ?? null,
      notes: validated.notes ?? null,
      recorded_by: userId,
      created_at: now,
      updated_at: now,
    })
    .select(
      'id,organization_id,account_id,payment_type,amount,currency,payment_date,payment_method,transaction_reference,status,description,notes,recorded_by,created_at,updated_at',
    )
    .single();

  if (insertErr || !inserted) {
    throw normalizeSupabaseError(insertErr ?? new Error('Unable to save transaction.'));
  }

  let balanceWarning: string | undefined;
  if (inserted.status === 'completed' && inserted.account_id && direction !== 'neutral') {
    const balRes = await applyAccountBalanceDeltaFallback({
      organizationId,
      accountId: inserted.account_id,
      amount: inserted.amount,
      direction,
    });
    balanceWarning = balRes.warning;
  }

  return { payment: inserted, balanceWarning };
}

export async function transitionPendingPayment(params: {
  organizationId: string;
  input: TransitionPendingPaymentInput;
}): Promise<RecordTransactionResult> {
  const { organizationId } = params;
  const validated = validateInput(transitionPendingPaymentSchema, params.input);

  const { data: existing, error: fetchErr } = await supabase
    .from('payment_records')
    .select(
      'id,organization_id,account_id,payment_type,amount,currency,payment_date,payment_method,transaction_reference,status,description,notes,recorded_by,created_at,updated_at',
    )
    .eq('organization_id', organizationId)
    .eq('id', validated.payment_id)
    .single();

  if (fetchErr || !existing) {
    throw normalizeSupabaseError(fetchErr ?? new Error('Transaction not found.'));
  }
  if (existing.status !== 'pending') {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Only pending transactions can be marked completed or failed.',
      status: 400,
    });
  }

  const { data: updated, error: updateErr } = await supabase
    .from('payment_records')
    .update({ status: validated.next_status, updated_at: nowIso() })
    .eq('organization_id', organizationId)
    .eq('id', validated.payment_id)
    .select(
      'id,organization_id,account_id,payment_type,amount,currency,payment_date,payment_method,transaction_reference,status,description,notes,recorded_by,created_at,updated_at',
    )
    .single();

  if (updateErr || !updated) {
    throw normalizeSupabaseError(updateErr ?? new Error('Unable to update transaction status.'));
  }

  let balanceWarning: string | undefined;
  if (validated.next_status === 'completed' && updated.account_id) {
    const direction = resolveBalanceDirection(updated.payment_type, validated.balance_direction);
    if (direction !== 'neutral') {
      const balRes = await applyAccountBalanceDeltaFallback({
        organizationId,
        accountId: updated.account_id,
        amount: updated.amount,
        direction,
      });
      balanceWarning = balRes.warning;
    }
  }

  return { payment: updated, balanceWarning };
}

/**
 * Reversal-only correction: NEVER deletes a payment record.
 * Tries Migration 0005 atomic `reverse_payment_with_balance` RPC (exact 3-arg
 * signature), falling back gracefully to marking original `'refunded'`,
 * inserting a linked compensating audit row (`status='refunded'`,
 * `payment_type='other'`, never double-counted in completed flows), and
 * applying the exact BigInt inverse account balance delta.
 */
export async function reverseTransaction(params: {
  organizationId: string;
  userId: string;
  timeZone?: string | null;
  input: ReverseTransactionInput;
}): Promise<ReverseTransactionResult> {
  const { organizationId, userId } = params;
  const validated = validateInput(reverseTransactionSchema, params.input);

  // Pass ONLY the 3 args defined in 0005 SQL so PostgREST resolves the function cleanly
  const rpcRes = await supabase.rpc('reverse_payment_with_balance', {
    p_organization_id: organizationId,
    p_payment_id: validated.payment_id,
    p_reason: validated.reason,
  });

  if (!rpcRes.error && rpcRes.data && rpcRes.data[0]) {
    const row = rpcRes.data[0];
    return {
      originalId: row.id,
      newAccountBalance: row.new_account_balance,
    };
  }

  if (rpcRes.error && !isMissingSchemaError(rpcRes.error)) {
    throw normalizeSupabaseError(rpcRes.error);
  }

  // Fallback path when 0005 RPC is not yet deployed
  const { data: original, error: fetchErr } = await supabase
    .from('payment_records')
    .select(
      'id,organization_id,account_id,payment_type,amount,currency,payment_date,payment_method,transaction_reference,status,description,notes',
    )
    .eq('organization_id', organizationId)
    .eq('id', validated.payment_id)
    .single();

  if (fetchErr || !original) {
    throw normalizeSupabaseError(fetchErr ?? new Error('Transaction not found.'));
  }
  if (original.status !== 'completed') {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Only completed transactions can be reversed.',
      status: 400,
    });
  }

  const now = nowIso();
  const auditLine = `[REVERSED ${now} by ${userId}]: ${validated.reason}`;
  const updatedNotes = original.notes?.trim()
    ? `${original.notes.trim()}\n${auditLine}`
    : auditLine;

  const { error: markErr } = await supabase
    .from('payment_records')
    .update({ status: 'refunded', notes: updatedNotes, updated_at: now })
    .eq('organization_id', organizationId)
    .eq('id', original.id);

  if (markErr) throw normalizeSupabaseError(markErr);

  // Insert linked compensating audit record (status='refunded', payment_type='other' so
  // completed income/expense totals are never distorted while both rows stay traceable)
  const todayKey = orgDateKey(safeTimeZone(params.timeZone ?? 'Asia/Kolkata'));
  const refCode = `REV-${original.id.slice(0, 8).toUpperCase()}`;
  const { data: compRow, error: compErr } = await supabase
    .from('payment_records')
    .insert({
      organization_id: organizationId,
      account_id: original.account_id,
      payment_type: 'other',
      amount: original.amount,
      currency: original.currency,
      payment_date: todayKey,
      payment_method: original.payment_method,
      transaction_reference: refCode,
      status: 'refunded',
      description: `Reversal — ${original.description || original.payment_type}`,
      notes: `Compensating reversal for payment ${original.id}. Reason: ${validated.reason}`,
      recorded_by: userId,
      created_at: now,
      updated_at: now,
    })
    .select('id')
    .single();

  if (compErr) {
    // Non-fatal if original was already marked refunded, but report clearly
    console.error('[finance] compensating reversal row failed:', compErr.message);
  }

  let newAccountBalance: string | null = null;
  let balanceWarning: string | undefined;

  if (original.account_id) {
    const origDir = resolveBalanceDirection(original.payment_type);
    const inverseDir =
      origDir === 'inflow' ? 'outflow' : origDir === 'outflow' ? 'inflow' : 'neutral';
    if (inverseDir !== 'neutral') {
      const balRes = await applyAccountBalanceDeltaFallback({
        organizationId,
        accountId: original.account_id,
        amount: original.amount,
        direction: inverseDir,
      });
      newAccountBalance = balRes.newBalance;
      balanceWarning = balRes.warning;
    }
  }

  return {
    originalId: original.id,
    compensatingId: compRow?.id,
    newAccountBalance,
    balanceWarning,
  };
}

/* ========================================================================== */
/* 3. Financial Accounts & Categories (No Delete!)                            */
/* ========================================================================== */

export async function listAccounts(organizationId: string): Promise<FinancialAccountRow[]> {
  const { data, error } = await supabase
    .from('financial_accounts')
    .select(
      'id,organization_id,name,account_type,currency,opening_balance,current_balance,is_active,created_at,updated_at',
    )
    .eq('organization_id', organizationId)
    .order('is_active', { ascending: false })
    .order('name', { ascending: true });

  if (error) throw normalizeSupabaseError(error);
  return data ?? [];
}

export async function createAccount(params: {
  organizationId: string;
  input: CreateAccountInput;
}): Promise<FinancialAccountRow> {
  const validated = validateInput(createAccountSchema, params.input);
  const now = nowIso();

  const { data, error } = await supabase
    .from('financial_accounts')
    .insert({
      organization_id: params.organizationId,
      name: validated.name,
      account_type: validated.account_type,
      currency: validated.currency,
      opening_balance: validated.opening_balance,
      current_balance: validated.opening_balance,
      is_active: validated.is_active,
      created_at: now,
      updated_at: now,
    })
    .select(
      'id,organization_id,name,account_type,currency,opening_balance,current_balance,is_active,created_at,updated_at',
    )
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to create account.'));
  return data;
}

export async function updateAccount(params: {
  organizationId: string;
  input: UpdateAccountInput;
}): Promise<FinancialAccountRow> {
  const validated = validateInput(updateAccountSchema, params.input);

  const { data, error } = await supabase
    .from('financial_accounts')
    .update({
      name: validated.name,
      account_type: validated.account_type,
      is_active: validated.is_active,
      updated_at: nowIso(),
    })
    .eq('organization_id', params.organizationId)
    .eq('id', validated.id)
    .select(
      'id,organization_id,name,account_type,currency,opening_balance,current_balance,is_active,created_at,updated_at',
    )
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to update account.'));
  return data;
}

export async function listCategories(organizationId: string): Promise<FinancialCategoryRow[]> {
  const { data, error } = await supabase
    .from('financial_categories')
    .select('id,organization_id,name,category_type,description,parent_category_id,created_at')
    .eq('organization_id', organizationId)
    .order('category_type', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw normalizeSupabaseError(error);
  return data ?? [];
}

export async function createCategory(params: {
  organizationId: string;
  input: CreateCategoryInput;
}): Promise<FinancialCategoryRow> {
  const validated = validateInput(createCategorySchema, params.input);

  const { data, error } = await supabase
    .from('financial_categories')
    .insert({
      organization_id: params.organizationId,
      name: validated.name,
      category_type: validated.category_type,
      description: validated.description ?? null,
      parent_category_id: validated.parent_category_id ?? null,
      created_at: nowIso(),
    })
    .select('id,organization_id,name,category_type,description,parent_category_id,created_at')
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to create category.'));
  return data;
}

/* ========================================================================== */
/* 4. Invoices, Invoice Items & Payment Allocations (Multi-currency, No Del)  */
/* ========================================================================== */

export async function listInvoices(
  organizationId: string,
  statusFilter?: string,
): Promise<EnrichedInvoice[]> {
  let query = supabase
    .from('invoices')
    .select(
      'id,organization_id,client_id,invoice_number,issue_date,due_date,currency,subtotal,tax_amount,discount_amount,total_amount,status,notes,created_at,updated_at',
    )
    .eq('organization_id', organizationId)
    .order('issue_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100);

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter);
  }

  const { data: invoices, error } = await query;
  if (error) throw normalizeSupabaseError(error);
  const rows = invoices ?? [];
  if (rows.length === 0) return [];

  const clientIds = Array.from(new Set(rows.map((r) => r.client_id)));
  const invoiceIds = rows.map((r) => r.id);

  const [clientsRes, allocsRes] = await Promise.all([
    supabase
      .from('clients')
      .select('id,name,company_name')
      .eq('organization_id', organizationId)
      .in('id', clientIds),
    supabase
      .from('payment_allocations')
      .select('invoice_id,amount,payment_id')
      .eq('organization_id', organizationId)
      .in('invoice_id', invoiceIds),
  ]);

  if (clientsRes.error) throw normalizeSupabaseError(clientsRes.error);
  if (allocsRes.error) throw normalizeSupabaseError(allocsRes.error);

  const clientMap = new Map<string, string>();
  for (const c of clientsRes.data ?? []) {
    clientMap.set(c.id, c.company_name ? `${c.name} (${c.company_name})` : c.name);
  }

  const allocs = allocsRes.data ?? [];
  const paymentIds = Array.from(new Set(allocs.map((a) => a.payment_id)));
  const completedSet = new Set<string>();
  if (paymentIds.length > 0) {
    const { data: pays, error: payErr } = await supabase
      .from('payment_records')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('status', 'completed')
      .in('id', paymentIds);
    if (payErr) throw normalizeSupabaseError(payErr);
    for (const p of pays ?? []) completedSet.add(p.id);
  }

  const allocatedByInv = new Map<string, string[]>();
  for (const a of allocs) {
    if (!a.invoice_id || !completedSet.has(a.payment_id)) continue;
    const list = allocatedByInv.get(a.invoice_id) ?? [];
    list.push(a.amount);
    allocatedByInv.set(a.invoice_id, list);
  }

  return rows.map((inv) => {
    const allocatedAmount = sumDecimalStrings(allocatedByInv.get(inv.id) ?? [], 2);
    const diff = subDecimalStrings(inv.total_amount, allocatedAmount, 2);
    const outstandingAmount =
      inv.status === 'cancelled' || compareDecimalStrings(diff, '0') < 0 ? '0.00' : diff;
    return {
      ...inv,
      clientName: clientMap.get(inv.client_id) ?? 'Unknown client',
      allocatedAmount,
      outstandingAmount,
    };
  });
}

export async function getInvoiceDetail(
  organizationId: string,
  invoiceId: string,
): Promise<InvoiceDetailData> {
  const [invRes, itemsRes, allocsRes] = await Promise.all([
    supabase
      .from('invoices')
      .select(
        'id,organization_id,client_id,invoice_number,issue_date,due_date,currency,subtotal,tax_amount,discount_amount,total_amount,status,notes,created_at,updated_at',
      )
      .eq('organization_id', organizationId)
      .eq('id', invoiceId)
      .single(),
    supabase
      .from('invoice_items')
      .select('id,organization_id,invoice_id,description,quantity,unit_price,amount,created_at')
      .eq('organization_id', organizationId)
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: true }),
    supabase
      .from('payment_allocations')
      .select('id,organization_id,payment_id,invoice_id,editor_payable_id,amount,created_at')
      .eq('organization_id', organizationId)
      .eq('invoice_id', invoiceId)
      .order('created_at', { ascending: false }),
  ]);

  if (invRes.error || !invRes.data) {
    throw normalizeSupabaseError(invRes.error ?? new Error('Invoice not found.'));
  }
  if (itemsRes.error) throw normalizeSupabaseError(itemsRes.error);
  if (allocsRes.error) throw normalizeSupabaseError(allocsRes.error);

  const inv = invRes.data;
  const items = itemsRes.data ?? [];
  const allocs = allocsRes.data ?? [];

  const [clientRes, paymentsRes] = await Promise.all([
    supabase
      .from('clients')
      .select('id,name,company_name')
      .eq('organization_id', organizationId)
      .eq('id', inv.client_id)
      .maybeSingle(),
    allocs.length > 0
      ? supabase
          .from('payment_records')
          .select('id,payment_date,currency,status,description')
          .eq('organization_id', organizationId)
          .in(
            'id',
            Array.from(new Set(allocs.map((a) => a.payment_id))),
          )
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (clientRes.error) throw normalizeSupabaseError(clientRes.error);
  if (paymentsRes.error) throw normalizeSupabaseError(paymentsRes.error);

  const payMap = new Map(
    (paymentsRes.data ?? []).map((p) => [p.id, p]),
  );

  const enrichedAllocs = allocs.map((a) => {
    const p = payMap.get(a.payment_id);
    return {
      ...a,
      paymentDate: p?.payment_date,
      paymentCurrency: p?.currency,
      paymentStatus: p?.status,
      paymentDescription: p?.description ?? null,
    };
  });

  const completedAllocated = sumDecimalStrings(
    enrichedAllocs.filter((a) => a.paymentStatus === 'completed').map((a) => a.amount),
    2,
  );
  const diff = subDecimalStrings(inv.total_amount, completedAllocated, 2);
  const outstandingAmount =
    inv.status === 'cancelled' || compareDecimalStrings(diff, '0') < 0 ? '0.00' : diff;

  const clientName = clientRes.data
    ? clientRes.data.company_name
      ? `${clientRes.data.name} (${clientRes.data.company_name})`
      : clientRes.data.name
    : 'Unknown client';

  return {
    invoice: {
      ...inv,
      clientName,
      allocatedAmount: completedAllocated,
      outstandingAmount,
    },
    items,
    allocations: enrichedAllocs,
  };
}

export async function createInvoice(params: {
  organizationId: string;
  input: CreateInvoiceInput;
}): Promise<InvoiceRow> {
  const validated = validateInput(createInvoiceSchema, params.input);
  const totals = computeInvoiceTotals(
    validated.items,
    validated.tax_amount,
    validated.discount_amount,
  );
  const now = nowIso();

  const { data: invoice, error: invErr } = await supabase
    .from('invoices')
    .insert({
      organization_id: params.organizationId,
      client_id: validated.client_id,
      invoice_number: validated.invoice_number,
      issue_date: validated.issue_date,
      due_date: validated.due_date ?? null,
      currency: validated.currency,
      subtotal: totals.subtotal,
      tax_amount: totals.tax_amount,
      discount_amount: totals.discount_amount,
      total_amount: totals.total_amount,
      status: validated.status,
      notes: validated.notes ?? null,
      created_at: now,
      updated_at: now,
    })
    .select(
      'id,organization_id,client_id,invoice_number,issue_date,due_date,currency,subtotal,tax_amount,discount_amount,total_amount,status,notes,created_at,updated_at',
    )
    .single();

  if (invErr || !invoice) {
    throw normalizeSupabaseError(invErr ?? new Error('Unable to create invoice.'));
  }

  const itemPayloads = validated.items.map((item, idx) => ({
    organization_id: params.organizationId,
    invoice_id: invoice.id,
    description: item.description,
    quantity: item.quantity,
    unit_price: item.unit_price,
    amount: totals.lineAmounts[idx] ?? '0.00',
    created_at: now,
  }));

  const { error: itemsErr } = await supabase.from('invoice_items').insert(itemPayloads);
  if (itemsErr) {
    throw normalizeSupabaseError(itemsErr);
  }

  return invoice;
}

export async function updateInvoiceStatus(params: {
  organizationId: string;
  invoiceId: string;
  status: string;
}): Promise<InvoiceRow> {
  const validated = validateInput(updateInvoiceStatusSchema, {
    invoice_id: params.invoiceId,
    status: params.status,
  });

  const { data, error } = await supabase
    .from('invoices')
    .update({ status: validated.status, updated_at: nowIso() })
    .eq('organization_id', params.organizationId)
    .eq('id', validated.invoice_id)
    .select(
      'id,organization_id,client_id,invoice_number,issue_date,due_date,currency,subtotal,tax_amount,discount_amount,total_amount,status,notes,created_at,updated_at',
    )
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to update invoice.'));
  return data;
}

export async function allocatePaymentToInvoice(params: {
  organizationId: string;
  input: CreatePaymentAllocationInput;
}): Promise<PaymentAllocationRow> {
  const { organizationId } = params;
  const validated = validateInput(createPaymentAllocationSchema, params.input);
  if (!validated.invoice_id) {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Invoice identifier is required for invoice allocation.',
      status: 400,
    });
  }

  // Verify the linked payment is completed
  const { data: payment, error: payErr } = await supabase
    .from('payment_records')
    .select('id,amount,status')
    .eq('organization_id', organizationId)
    .eq('id', validated.payment_id)
    .single();

  if (payErr || !payment) {
    throw normalizeSupabaseError(payErr ?? new Error('Selected payment could not be found.'));
  }
  if (payment.status !== 'completed') {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Only completed payments can be allocated to an invoice.',
      status: 400,
    });
  }

  const { data: alloc, error: allocErr } = await supabase
    .from('payment_allocations')
    .insert({
      organization_id: organizationId,
      payment_id: validated.payment_id,
      invoice_id: validated.invoice_id,
      editor_payable_id: null,
      amount: validated.amount,
      created_at: nowIso(),
    })
    .select('id,organization_id,payment_id,invoice_id,editor_payable_id,amount,created_at')
    .single();

  if (allocErr || !alloc) {
    throw normalizeSupabaseError(allocErr ?? new Error('Unable to allocate payment.'));
  }

  // Recompute allocated total via BigInt and update invoice status cleanly
  const detail = await getInvoiceDetail(organizationId, validated.invoice_id);
  const cmp = compareDecimalStrings(detail.invoice.allocatedAmount, detail.invoice.total_amount);
  const nextStatus =
    cmp >= 0
      ? 'paid'
      : compareDecimalStrings(detail.invoice.allocatedAmount, '0') > 0
        ? 'partially_paid'
        : detail.invoice.status;

  if (nextStatus !== detail.invoice.status && detail.invoice.status !== 'cancelled') {
    await updateInvoiceStatus({
      organizationId,
      invoiceId: validated.invoice_id,
      status: nextStatus,
    });
  }

  return alloc;
}

/* ========================================================================== */
/* 5. Company Expenses (Categorized Log + Private Receipts Bucket)            */
/* ========================================================================== */

export async function listExpenses(
  organizationId: string,
  statusFilter?: string,
): Promise<CompanyExpenseRow[]> {
  let query = supabase
    .from('company_expenses')
    .select(
      'id,organization_id,category_id,payment_id,account_id,description,amount,currency,expense_date,status,receipt_storage_path,notes,recorded_by,created_at,updated_at',
    )
    .eq('organization_id', organizationId)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100);

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter);
  }

  const { data, error } = await query;
  if (error) throw normalizeSupabaseError(error);
  return data ?? [];
}

export async function uploadExpenseReceipt(params: {
  organizationId: string;
  file: File;
}): Promise<string> {
  const uploaded = await uploadOrgFile({
    bucket: 'receipts',
    organizationId: params.organizationId,
    folder: 'expenses',
    file: params.file,
  });
  return uploaded.path;
}

export async function getExpenseReceiptUrl(receiptStoragePath: string): Promise<string> {
  return createSignedFileUrl('receipts', receiptStoragePath, 3600);
}

export async function createExpense(params: {
  organizationId: string;
  userId: string;
  input: CreateExpenseInput;
  receiptFile?: File | null;
}): Promise<CompanyExpenseRow> {
  let receiptPath = params.input.receipt_storage_path ?? null;
  if (params.receiptFile) {
    receiptPath = await uploadExpenseReceipt({
      organizationId: params.organizationId,
      file: params.receiptFile,
    });
  }

  const validated = validateInput(createExpenseSchema, {
    ...params.input,
    receipt_storage_path: receiptPath,
  });
  const now = nowIso();

  const { data, error } = await supabase
    .from('company_expenses')
    .insert({
      organization_id: params.organizationId,
      category_id: validated.category_id ?? null,
      payment_id: validated.payment_id ?? null,
      account_id: validated.account_id ?? null,
      description: validated.description,
      amount: validated.amount,
      currency: validated.currency,
      expense_date: validated.expense_date,
      status: validated.status,
      receipt_storage_path: validated.receipt_storage_path ?? null,
      notes: validated.notes ?? null,
      recorded_by: params.userId,
      created_at: now,
      updated_at: now,
    })
    .select(
      'id,organization_id,category_id,payment_id,account_id,description,amount,currency,expense_date,status,receipt_storage_path,notes,recorded_by,created_at,updated_at',
    )
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to record expense.'));
  return data;
}

export async function updateExpenseStatus(params: {
  organizationId: string;
  expenseId: string;
  status: string;
}): Promise<CompanyExpenseRow> {
  const validated = validateInput(updateExpenseStatusSchema, {
    expense_id: params.expenseId,
    status: params.status,
  });

  const { data, error } = await supabase
    .from('company_expenses')
    .update({ status: validated.status, updated_at: nowIso() })
    .eq('organization_id', params.organizationId)
    .eq('id', validated.expense_id)
    .select(
      'id,organization_id,category_id,payment_id,account_id,description,amount,currency,expense_date,status,receipt_storage_path,notes,recorded_by,created_at,updated_at',
    )
    .single();

  if (error || !data) throw normalizeSupabaseError(error ?? new Error('Unable to update expense.'));
  return data;
}

/* ========================================================================== */
/* 6. Founder Transactions (No Delete!)                                       */
/* ========================================================================== */

export async function listFounderTransactions(
  organizationId: string,
  founderId?: string,
): Promise<FounderTransactionRow[]> {
  let query = supabase
    .from('founder_transactions')
    .select(
      'id,organization_id,founder_id,payment_id,account_id,transaction_type,amount,currency,transaction_date,description,notes,created_at',
    )
    .eq('organization_id', organizationId)
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100);

  if (founderId && founderId !== 'all') {
    query = query.eq('founder_id', founderId);
  }

  const { data, error } = await query;
  if (error) throw normalizeSupabaseError(error);
  return data ?? [];
}

export async function createFounderTransaction(params: {
  organizationId: string;
  input: CreateFounderTransactionInput;
}): Promise<FounderTransactionRow> {
  const validated = validateInput(createFounderTransactionSchema, params.input);

  const { data, error } = await supabase
    .from('founder_transactions')
    .insert({
      organization_id: params.organizationId,
      founder_id: validated.founder_id,
      payment_id: validated.payment_id ?? null,
      account_id: validated.account_id ?? null,
      transaction_type: validated.transaction_type,
      amount: validated.amount,
      currency: validated.currency,
      transaction_date: validated.transaction_date,
      description: validated.description ?? null,
      notes: validated.notes ?? null,
      created_at: nowIso(),
    })
    .select(
      'id,organization_id,founder_id,payment_id,account_id,transaction_type,amount,currency,transaction_date,description,notes,created_at',
    )
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to save founder transaction.'));
  }
  return data;
}

/* ========================================================================== */
/* 7. Double-Entry Journal (Draft + Confirmed post_journal_entry RPC)         */
/* ========================================================================== */

export async function listJournalEntries(
  organizationId: string,
  statusFilter?: string,
): Promise<EnrichedJournalEntry[]> {
  let query = supabase
    .from('journal_entries')
    .select(
      'id,organization_id,entry_number,entry_date,description,status,posted_at,posted_by,created_by,created_at,updated_at',
    )
    .eq('organization_id', organizationId)
    .order('entry_date', { ascending: false })
    .order('entry_number', { ascending: false })
    .limit(60);

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter);
  }

  const { data: entries, error } = await query;
  if (error) throw normalizeSupabaseError(error);
  const rows = entries ?? [];
  if (rows.length === 0) return [];

  const entryIds = rows.map((e) => e.id);
  const [linesRes, accountsRes] = await Promise.all([
    supabase
      .from('journal_lines')
      .select('id,organization_id,journal_entry_id,account_id,description,debit,credit,created_at')
      .eq('organization_id', organizationId)
      .in('journal_entry_id', entryIds)
      .order('created_at', { ascending: true }),
    supabase
      .from('financial_accounts')
      .select('id,name,currency')
      .eq('organization_id', organizationId),
  ]);

  if (linesRes.error) throw normalizeSupabaseError(linesRes.error);
  if (accountsRes.error) throw normalizeSupabaseError(accountsRes.error);

  const accountMap = new Map(
    (accountsRes.data ?? []).map((a) => [a.id, a]),
  );

  const linesByEntry = new Map<
    string,
    (JournalLineRow & { accountName: string; accountCurrency: string })[]
  >();
  for (const line of linesRes.data ?? []) {
    const acc = accountMap.get(line.account_id);
    const list = linesByEntry.get(line.journal_entry_id) ?? [];
    list.push({
      ...line,
      accountName: acc?.name ?? 'Unknown account',
      accountCurrency: acc?.currency ?? 'INR',
    });
    linesByEntry.set(line.journal_entry_id, list);
  }

  return rows.map((entry) => {
    const entryLines = linesByEntry.get(entry.id) ?? [];
    const balance = evaluateJournalBalance(entryLines);
    return {
      ...entry,
      lines: entryLines,
      totalDebit: balance.totalDebit,
      totalCredit: balance.totalCredit,
      isBalanced: balance.isBalanced,
    };
  });
}

export async function createJournalEntry(params: {
  organizationId: string;
  userId: string;
  input: CreateJournalEntryInput;
}): Promise<JournalEntryRow> {
  const validated = validateInput(createJournalEntrySchema, params.input);
  const now = nowIso();

  const { data: entry, error: entryErr } = await supabase
    .from('journal_entries')
    .insert({
      organization_id: params.organizationId,
      entry_date: validated.entry_date,
      description: validated.description,
      status: 'draft',
      created_by: params.userId,
      created_at: now,
      updated_at: now,
    })
    .select(
      'id,organization_id,entry_number,entry_date,description,status,posted_at,posted_by,created_by,created_at,updated_at',
    )
    .single();

  if (entryErr || !entry) {
    throw normalizeSupabaseError(entryErr ?? new Error('Unable to create journal draft.'));
  }

  const lineRows = validated.lines.map((line) => ({
    organization_id: params.organizationId,
    journal_entry_id: entry.id,
    account_id: line.account_id,
    description: line.description ?? null,
    debit: line.debit,
    credit: line.credit,
    created_at: now,
  }));

  const { error: linesErr } = await supabase.from('journal_lines').insert(lineRows);
  if (linesErr) {
    throw normalizeSupabaseError(linesErr);
  }

  return entry;
}

export async function postJournalEntry(params: {
  organizationId: string;
  entryId: string;
}): Promise<void> {
  // Pre-verify org ownership and draft/balanced state before invoking SECURITY DEFINER RPC
  const { data: entry, error: entryErr } = await supabase
    .from('journal_entries')
    .select('id,status')
    .eq('organization_id', params.organizationId)
    .eq('id', params.entryId)
    .single();

  if (entryErr || !entry) {
    throw normalizeSupabaseError(entryErr ?? new Error('Journal entry not found.'));
  }
  if (entry.status !== 'draft') {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Only draft journal entries can be posted.',
      status: 400,
    });
  }

  const { data: lines, error: linesErr } = await supabase
    .from('journal_lines')
    .select('debit,credit')
    .eq('organization_id', params.organizationId)
    .eq('journal_entry_id', params.entryId);

  if (linesErr) throw normalizeSupabaseError(linesErr);

  const balance = evaluateJournalBalance(lines ?? []);
  if (!balance.isBalanced) {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Cannot post an unbalanced journal entry. Debits must equal credits and exceed 0.',
      status: 400,
    });
  }

  const { error: rpcErr } = await supabase.rpc('post_journal_entry', {
    p_entry_id: params.entryId,
  });

  if (rpcErr) {
    throw normalizeSupabaseError(rpcErr);
  }
}

/* ========================================================================== */
/* 8. Lightweight Reference Lookups (Founders & Clients — Batched, No N+1)    */
/* ========================================================================== */

export async function listOrgFounders(organizationId: string): Promise<FinanceFounderOption[]> {
  const { data: members, error: memErr } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .eq('status', 'active');

  if (memErr) throw normalizeSupabaseError(memErr);
  const userIds = Array.from(new Set((members ?? []).map((m) => m.user_id)));
  if (userIds.length === 0) return [];

  const { data: profiles, error: profErr } = await supabase
    .from('profiles')
    .select('id,full_name,email')
    .in('id', userIds)
    .order('full_name', { ascending: true });

  if (profErr) throw normalizeSupabaseError(profErr);
  return profiles ?? [];
}

export async function listOrgClientsForFinance(
  organizationId: string,
): Promise<FinanceClientOption[]> {
  const { data, error } = await supabase
    .from('clients')
    .select('id,name,company_name,status')
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .order('name', { ascending: true });

  if (error) throw normalizeSupabaseError(error);
  return data ?? [];
}
