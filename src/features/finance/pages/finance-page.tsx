import * as React from 'react';
import { Calendar, ChevronDown, Plus } from 'lucide-react';

import { FilterChips, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import { useSession } from '@/hooks/use-session';
import { buildMonthOptions, getMonthWindow } from '@/schemas/finance.schema';
import type { PaymentRecordRow } from '@/services/finance.service';
import {
  useEarliestPaymentDate,
  useFinanceAccounts,
  useFinanceActiveGoal,
  useFinanceCategories,
  useFinanceClients,
  useFinanceEditorPayablesSummary,
  useFinanceExpenses,
  useFinanceFounders,
  useFinanceFounderTransactions,
  useFinanceInvoices,
  useFinanceJournalEntries,
  useFinanceMonthOverview,
  useFinancePayments,
} from '../hooks/use-finance';
import { AccountsTab } from '../components/accounts-tab';
import { AddTransactionSheet } from '../components/add-transaction-sheet';
import { ExpensesTab } from '../components/expenses-tab';
import { FoundersTab } from '../components/founders-tab';
import { InvoicesTab } from '../components/invoices-tab';
import { JournalTab } from '../components/journal-tab';
import { MonthPickerSheet } from '../components/month-picker-sheet';
import { OverviewTab } from '../components/overview-tab';
import { TransactionDetailSheet } from '../components/transaction-detail-sheet';

type FinanceTabId = 'overview' | 'accounts' | 'invoices' | 'expenses' | 'founders' | 'journal';

const FINANCE_TABS: readonly { value: FinanceTabId; label: string }[] = [
  { value: 'overview', label: 'Overview & Ledger' },
  { value: 'accounts', label: 'Accounts' },
  { value: 'invoices', label: 'Invoices' },
  { value: 'expenses', label: 'Expenses' },
  { value: 'founders', label: 'Founders' },
  { value: 'journal', label: 'Journal' },
];

/**
 * Finance module (`/finance`) — matches Reference Screen 4 (`reference-four-screens.jpeg`),
 * `docs/design/pages/finance.md`, and Wave 1 Epic 1C (F-01 through F-04).
 *
 * Financial-safety invariants enforced throughout:
 * - Zero JS floating-point arithmetic (SQL RPCs + BigInt decimal string helpers only).
 * - Zero Delete actions on financial records (reversals & status transitions only).
 * - Unambiguous metric labels (never conflating income, profit, cash balance, receivables, payables).
 * - Honest ErrorState + Retry on aggregate failure (never renders ₹0 on error).
 * - Multi-currency honesty (each record displays its own currency).
 */
export function FinancePage() {
  const { user, organization } = useSession();
  const orgId = organization?.id;
  const userId = user?.id;
  const timeZone = organization?.timezone ?? 'Asia/Kolkata';
  const defaultCurrency = organization?.default_currency ?? 'INR';

  const { todayKey } = useDashboardDay(timeZone);
  const currentMonthKey = todayKey.slice(0, 7);

  const [activeTab, setActiveTab] = React.useState<FinanceTabId>('overview');
  const [selectedMonthKey, setSelectedMonthKey] = React.useState<string>(currentMonthKey);
  const [monthPickerOpen, setMonthPickerOpen] = React.useState(false);
  const [addTxOpen, setAddTxOpen] = React.useState(false);
  const [selectedPayment, setSelectedPayment] = React.useState<PaymentRecordRow | null>(null);

  // Per-tab filter states
  const [paymentTypeFilter, setPaymentTypeFilter] = React.useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = React.useState('all');
  const [paymentSearch, setPaymentSearch] = React.useState('');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = React.useState('all');
  const [expenseStatusFilter, setExpenseStatusFilter] = React.useState('all');
  const [founderFilter, setFounderFilter] = React.useState('all');
  const [journalStatusFilter, setJournalStatusFilter] = React.useState('all');

  const selectedMonth = React.useMemo(
    () => getMonthWindow(selectedMonthKey),
    [selectedMonthKey],
  );

  // Core queries
  const earliestDateQuery = useEarliestPaymentDate(orgId);
  const monthOptions = React.useMemo(
    () => buildMonthOptions(currentMonthKey, earliestDateQuery.data),
    [currentMonthKey, earliestDateQuery.data],
  );

  const overviewQuery = useFinanceMonthOverview({
    organizationId: orgId,
    monthKey: selectedMonthKey,
    timeZone,
    defaultCurrency,
  });

  const activeGoalQuery = useFinanceActiveGoal(orgId);
  const payablesSummaryQuery = useFinanceEditorPayablesSummary(orgId);
  const accountsQuery = useFinanceAccounts(orgId);
  const categoriesQuery = useFinanceCategories(orgId);
  const foundersQuery = useFinanceFounders(orgId);
  const clientsQuery = useFinanceClients(orgId);

  const paymentsQuery = useFinancePayments(orgId, {
    monthKey: selectedMonthKey,
    paymentType: paymentTypeFilter,
    status: paymentStatusFilter,
    search: paymentSearch,
    limit: 100,
  });

  // Recent completed payments across all months for linking allocations / expenses
  const allCompletedPaymentsQuery = useFinancePayments(
    activeTab === 'invoices' || activeTab === 'expenses' ? orgId : undefined,
    { status: 'completed', limit: 100 },
  );

  const invoicesQuery = useFinanceInvoices(
    activeTab === 'invoices' ? orgId : undefined,
    invoiceStatusFilter,
  );
  const expensesQuery = useFinanceExpenses(
    activeTab === 'expenses' ? orgId : undefined,
    expenseStatusFilter,
  );
  const founderTxQuery = useFinanceFounderTransactions(
    activeTab === 'founders' ? orgId : undefined,
    founderFilter,
  );
  const journalQuery = useFinanceJournalEntries(
    activeTab === 'journal' ? orgId : undefined,
    journalStatusFilter,
  );

  const completedClientPayments = React.useMemo(
    () =>
      (allCompletedPaymentsQuery.data ?? []).filter(
        (p) => p.payment_type === 'client_payment' || p.payment_type === 'company_income',
      ),
    [allCompletedPaymentsQuery.data],
  );

  const completedExpensePayments = React.useMemo(
    () =>
      (allCompletedPaymentsQuery.data ?? []).filter(
        (p) => p.payment_type === 'company_expense' || p.payment_type === 'editor_payment',
      ),
    [allCompletedPaymentsQuery.data],
  );

  return (
    <div className="space-y-5 pb-20 md:pb-8">
      {/* Header matching Reference Screen 4 */}
      <PageHeader
        title="Finance"
        subtitle="Money in, out, and goals."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMonthPickerOpen(true)}
              aria-label={`Select month (${selectedMonth.label})`}
              className="hidden min-h-[44px] items-center gap-1.5 rounded-full bg-card px-4 text-[13px] font-semibold text-foreground shadow-card transition-all hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
            >
              <span>{selectedMonth.shortLabel}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMonthPickerOpen(true)}
              aria-label="Open month calendar picker"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-card text-foreground shadow-float transition-all hover:bg-secondary active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </button>

            <Button
              variant="primary"
              onClick={() => setAddTxOpen(true)}
              className="hidden min-h-[44px] md:inline-flex"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Record transaction</span>
            </Button>
          </div>
        }
      />

      {/* Sub-tabs */}
      <FilterChips
        ariaLabel="Finance sections"
        options={FINANCE_TABS}
        value={activeTab}
        onChange={setActiveTab}
        activeTone="lime"
      />

      {/* Active Tab Content */}
      {activeTab === 'overview' ? (
        <OverviewTab
          month={selectedMonth}
          isCurrentMonth={selectedMonthKey === currentMonthKey}
          todayKey={todayKey}
          defaultCurrency={defaultCurrency}
          overview={overviewQuery.data}
          overviewLoading={overviewQuery.isLoading}
          overviewError={overviewQuery.error}
          onRetryOverview={() => void overviewQuery.refetch()}
          goal={activeGoalQuery.data}
          goalLoading={activeGoalQuery.isLoading}
          goalError={activeGoalQuery.error}
          onRetryGoal={() => void activeGoalQuery.refetch()}
          payables={payablesSummaryQuery.data}
          payablesLoading={payablesSummaryQuery.isLoading}
          payablesError={payablesSummaryQuery.error}
          onRetryPayables={() => void payablesSummaryQuery.refetch()}
          payments={paymentsQuery.data}
          paymentsLoading={paymentsQuery.isLoading}
          paymentsError={paymentsQuery.error}
          onRetryPayments={() => void paymentsQuery.refetch()}
          accounts={accountsQuery.data ?? []}
          typeFilter={paymentTypeFilter}
          onTypeFilterChange={setPaymentTypeFilter}
          statusFilter={paymentStatusFilter}
          onStatusFilterChange={setPaymentStatusFilter}
          searchQuery={paymentSearch}
          onSearchQueryChange={setPaymentSearch}
          onOpenMonthPicker={() => setMonthPickerOpen(true)}
          onOpenAddTransaction={() => setAddTxOpen(true)}
          onSelectPayment={setSelectedPayment}
        />
      ) : null}

      {activeTab === 'accounts' ? (
        <AccountsTab
          organizationId={orgId}
          defaultCurrency={defaultCurrency}
          accounts={accountsQuery.data}
          accountsLoading={accountsQuery.isLoading}
          accountsError={accountsQuery.error}
          onRetryAccounts={() => void accountsQuery.refetch()}
          categories={categoriesQuery.data}
          categoriesLoading={categoriesQuery.isLoading}
          categoriesError={categoriesQuery.error}
          onRetryCategories={() => void categoriesQuery.refetch()}
        />
      ) : null}

      {activeTab === 'invoices' ? (
        <InvoicesTab
          organizationId={orgId}
          todayKey={todayKey}
          invoices={invoicesQuery.data}
          invoicesLoading={invoicesQuery.isLoading}
          invoicesError={invoicesQuery.error}
          onRetryInvoices={() => void invoicesQuery.refetch()}
          statusFilter={invoiceStatusFilter}
          onStatusFilterChange={setInvoiceStatusFilter}
          clients={clientsQuery.data ?? []}
          completedClientPayments={completedClientPayments}
        />
      ) : null}

      {activeTab === 'expenses' ? (
        <ExpensesTab
          organizationId={orgId}
          userId={userId}
          todayKey={todayKey}
          defaultCurrency={defaultCurrency}
          expenses={expensesQuery.data}
          expensesLoading={expensesQuery.isLoading}
          expensesError={expensesQuery.error}
          onRetryExpenses={() => void expensesQuery.refetch()}
          statusFilter={expenseStatusFilter}
          onStatusFilterChange={setExpenseStatusFilter}
          categories={categoriesQuery.data ?? []}
          accounts={accountsQuery.data ?? []}
          expensePayments={completedExpensePayments}
        />
      ) : null}

      {activeTab === 'founders' ? (
        <FoundersTab
          organizationId={orgId}
          currentUserId={userId}
          todayKey={todayKey}
          defaultCurrency={defaultCurrency}
          transactions={founderTxQuery.data}
          loading={founderTxQuery.isLoading}
          error={founderTxQuery.error}
          onRetry={() => void founderTxQuery.refetch()}
          founderFilter={founderFilter}
          onFounderFilterChange={setFounderFilter}
          founders={foundersQuery.data ?? []}
          accounts={accountsQuery.data ?? []}
        />
      ) : null}

      {activeTab === 'journal' ? (
        <JournalTab
          organizationId={orgId}
          userId={userId}
          todayKey={todayKey}
          defaultCurrency={defaultCurrency}
          entries={journalQuery.data}
          loading={journalQuery.isLoading}
          error={journalQuery.error}
          onRetry={() => void journalQuery.refetch()}
          statusFilter={journalStatusFilter}
          onStatusFilterChange={setJournalStatusFilter}
          accounts={accountsQuery.data ?? []}
        />
      ) : null}

      {/* Mobile 56px Lime FAB opening AddTransactionSheet */}
      <button
        type="button"
        onClick={() => setAddTxOpen(true)}
        aria-label="Record transaction"
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-lime-300 text-green-900 shadow-float transition-transform duration-150 ease-brand active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background md:hidden"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>

      {/* Modals & Sheets */}
      <MonthPickerSheet
        open={monthPickerOpen}
        onClose={() => setMonthPickerOpen(false)}
        selectedMonthKey={selectedMonthKey}
        currentMonthKey={currentMonthKey}
        months={monthOptions}
        onSelect={setSelectedMonthKey}
      />

      <AddTransactionSheet
        open={addTxOpen}
        onClose={() => setAddTxOpen(false)}
        organizationId={orgId}
        userId={userId}
        todayKey={todayKey}
        defaultCurrency={defaultCurrency}
        accounts={accountsQuery.data ?? []}
      />

      <TransactionDetailSheet
        payment={selectedPayment}
        onClose={() => setSelectedPayment(null)}
        organizationId={orgId}
        userId={userId}
        timeZone={timeZone}
        accounts={accountsQuery.data ?? []}
        founders={foundersQuery.data ?? []}
      />
    </div>
  );
}
