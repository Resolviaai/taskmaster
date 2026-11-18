import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  ChevronRight,
  FileText,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import {
  buildMonthList,
  financeFailureCopy,
  monthLabel,
  orgMonthKey,
} from '@/hooks/use-finance-shared';
import {
  useFinanceActiveGoal,
  useFinanceCashBalances,
  useFinanceEditorPayables,
  useFinanceIncomeSeries,
  useFinanceMonthSummary,
  useFinanceReceivables,
  type ActiveMoneyGoal,
  type EditorPayablesRow,
} from '@/hooks/use-finance-summary';
import {
  useFinanceAccounts,
  useFinanceEarliestPaymentDate,
  useFinanceRecordedByNames,
  useFinanceTransactions,
  useRecordedByIds,
  type FinanceTransaction,
} from '@/hooks/use-finance-transactions';
import { AddTransactionSheet } from '@/components/finance/add-transaction-sheet';
import { IncomeHero } from '@/components/finance/income-hero';
import { MonthPicker } from '@/components/finance/month-picker';
import { TransactionDetailOverlay } from '@/components/finance/transaction-detail';
import { TransactionRow } from '@/components/finance/transaction-row';
import {
  EmptyState,
  ProgressBar,
  SectionError,
  SectionHeading,
  SkeletonRows,
  TintedLink,
} from '@/components/finance/primitives';
import { MoneyStatTile, PerCurrencyStatTile } from '@/components/finance/stat-tiles';
import { moneyAmount, sortCurrencyRows } from '@/components/finance/display';

/**
 * Finance — the money surface (docs/design/pages/finance.md v1.0; visual
 * language: DESIGN-SYSTEM.md).
 *
 * Hierarchy (§2): header + month pill · income hero · stat tiles (exact
 * labels: Expenses (paid), Profit (received − paid), Cash balance,
 * Receivables (invoiced)) · recent transactions · money goal · editor
 * payables · FAB / desktop "Record transaction". Desktop (≥1024) becomes a
 * two-pane grid: hero + payables summary on row 1, tiles row 2, transactions
 * + goal rail row 3.
 *
 * Financial-safety rules (§1): every figure comes from a SQL RPC and is
 * formatted only — no sums/deltas/percentages in JS; a failed aggregate
 * renders an error card + Retry, NEVER ₹0 (a successful zero is legitimate);
 * revenue / profit / cash / receivables / payables are never conflated — the
 * cash balance and receivables are stocks ("as of today"), never merged into
 * month flows; corrections go through reverse_payment only (no delete, no
 * edit UI on completed rows).
 */

/* ------------------------------------------------------------------ */
/* Sections                                                             */
/* ------------------------------------------------------------------ */

function GoalCard({ goal }: { goal: UseQueryResult<ActiveMoneyGoal | null, Error> }) {
  return (
    <section aria-labelledby="finance-goal-heading" className="flex flex-col gap-3">
      <SectionHeading id="finance-goal-heading" title="Money goal" />
      {goal.isPending ? (
        <div role="status" className="flex items-center gap-3 rounded-md bg-card p-4 shadow-card">
          <Skeleton className="h-10 w-10 rounded-sm" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-2 w-full rounded-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <span className="sr-only">Loading the active money goal…</span>
        </div>
      ) : goal.isError ? (
        <SectionError
          message={financeFailureCopy('active-goal')}
          onRetry={() => void goal.refetch()}
        />
      ) : goal.data ? (
        <Link
          to="/money-goals"
          className="flex min-h-[44px] items-center gap-3 rounded-md bg-card p-4 shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <IconTile tint="green" size="md">
            <Target className="h-5 w-5" aria-hidden="true" />
          </IconTile>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-body font-semibold text-foreground">
              {goal.data.title}
            </span>
            <ProgressBar
              percent={goal.data.progress_percent}
              label={`${goal.data.title} progress`}
              className="mt-2"
            />
            <span className="mt-1.5 flex items-center justify-between gap-2 text-caption text-faint">
              <span className="truncate tabular-nums">
                {moneyAmount(goal.data.contributed_amount, goal.data.currency)} of{' '}
                {moneyAmount(goal.data.target_amount, goal.data.currency)}
              </span>
              <span className="shrink-0 font-semibold text-green-600 tabular-nums dark:text-green-300">
                {goal.data.progress_percent}%
              </span>
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
        </Link>
      ) : (
        <EmptyState
          title="No active goal — set one"
          hint="Money goals track a company target and its progress."
          action={<TintedLink to="/money-goals">Set a goal</TintedLink>}
        />
      )}
    </section>
  );
}

function PayablesCard({ payables }: { payables: UseQueryResult<EditorPayablesRow[], Error> }) {
  const rows = payables.isSuccess ? sortCurrencyRows(payables.data) : [];
  return (
    <section aria-labelledby="finance-payables-heading" className="flex flex-col gap-3">
      <SectionHeading id="finance-payables-heading" title="Editor payments outstanding" />
      {payables.isPending ? (
        <div role="status" className="rounded-md bg-card p-4 shadow-card">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="mt-2 h-4 w-40" />
          <span className="sr-only">Loading editor payables…</span>
        </div>
      ) : payables.isError ? (
        <SectionError
          message={financeFailureCopy('editor-payables')}
          onRetry={() => void payables.refetch()}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No editor payments outstanding"
          hint="Amounts owed to editors show up here until they're paid."
          action={<TintedLink to="/editors">Open Editors</TintedLink>}
        />
      ) : (
        <Link
          to="/editors"
          className="flex items-start gap-3 rounded-md bg-card p-4 shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <IconTile tint="amber" size="md">
            <Users className="h-5 w-5" aria-hidden="true" />
          </IconTile>
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            {rows.map((row) => (
              <span key={row.currency} className="flex flex-col gap-0.5">
                {rows.length > 1 && (
                  <span className="text-caption text-faint">{row.currency}</span>
                )}
                <span className="text-stat text-foreground tabular-nums">
                  {moneyAmount(row.pending_amount, row.currency)}
                </span>
                <span className="text-meta text-muted-foreground tabular-nums">
                  Pending · partially paid {moneyAmount(row.partially_paid_amount, row.currency)}
                </span>
              </span>
            ))}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

function TransactionsSection({
  transactions,
  month,
  onOpenDetail,
  onRecord,
}: {
  transactions: UseQueryResult<FinanceTransaction[], Error>;
  month: string;
  onOpenDetail: (transaction: FinanceTransaction) => void;
  onRecord: () => void;
}) {
  return (
    <section aria-labelledby="finance-transactions-heading" className="flex flex-col gap-3">
      <SectionHeading
        id="finance-transactions-heading"
        title="Recent transactions"
        count={transactions.data?.length ?? null}
      >
        <Button variant="primary" className="hidden md:inline-flex" onClick={onRecord}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Record transaction
        </Button>
      </SectionHeading>
      {transactions.isPending ? (
        <SkeletonRows count={4} />
      ) : transactions.isError ? (
        // A failed ledger read is an error state — never a fake empty list.
        <SectionError
          message={financeFailureCopy('transactions')}
          onRetry={() => void transactions.refetch()}
        />
      ) : transactions.data.length === 0 ? (
        <EmptyState
          title={`No transactions in ${monthLabel(month)}`}
          hint="Client payments, expenses and payouts land here."
          action={
            <Button variant="tinted" onClick={onRecord}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Record a transaction
            </Button>
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {transactions.data.map((transaction) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              onOpen={onOpenDetail}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Fresh-workspace onboarding (§7 whole-workspace empty state). */
function OnboardingCard({
  organizationName,
  onRecord,
}: {
  organizationName: string;
  onRecord: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-md bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <IconTile tint="green" size="md">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
        </IconTile>
        <div className="min-w-0">
          <p className="text-body font-semibold text-foreground">Set up your ledger</p>
          <p className="text-meta text-muted-foreground">
            {organizationName} starts with a clean slate — record your first payment and the
            income, expense and balance figures come alive.
          </p>
        </div>
      </div>
      <div>
        <Button variant="tinted" onClick={onRecord}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Record your first payment
        </Button>
      </div>
    </div>
  );
}

/** Honest edge state when the session has no linked organization. */
function WorkspaceUnavailable({ onSignOut }: { onSignOut: () => void }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center py-10">
      <div className="w-full max-w-md rounded-md bg-card p-6 text-center shadow-card">
        <IconTile tint="red" size="md" className="mx-auto">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </IconTile>
        <h1 className="mt-4 text-h2 text-foreground">Workspace unavailable</h1>
        <p className="mt-2 text-meta text-muted-foreground">
          Your account isn't linked to a company workspace right now. Try signing in again.
        </p>
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-card px-5 text-body font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

/** Stable fallback while the recorded-by names query has no data yet. */
const EMPTY_NAMES = new Map<string, string>();

export function FinancePage() {
  const { user, organization, signOut } = useSession();
  const orgId = organization?.id;
  const userId = user?.id;
  const day = useDashboardDay(organization?.timezone);
  const currentMonth = orgMonthKey(day.timeZone);

  // The month selector overrides the org-local current month; every
  // month-scoped query key carries the month (§5 — data rolls over on change).
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const month = selectedMonth ?? currentMonth;

  // Independent queries — one failing section never blanks the page. The
  // summary feeds the hero + both flow tiles from ONE RPC row so the figures
  // always agree; stocks (cash/receivables) and payables/goal are as-of-today.
  const summary = useFinanceMonthSummary(orgId, month);
  const series = useFinanceIncomeSeries(orgId, month);
  const cash = useFinanceCashBalances(orgId);
  const receivables = useFinanceReceivables(orgId);
  const payables = useFinanceEditorPayables(orgId);
  const goal = useFinanceActiveGoal(orgId);
  const transactions = useFinanceTransactions(orgId, month);
  const earliest = useFinanceEarliestPaymentDate(orgId);
  const accounts = useFinanceAccounts(orgId);

  const [detail, setDetail] = useState<FinanceTransaction | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  // Brief inline confirmation after record / reverse / status changes (§5).
  useEffect(() => {
    if (savedMessage === null) return undefined;
    const timer = window.setTimeout(() => setSavedMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [savedMessage]);

  const detailRecordedByIds = useMemo(() => [detail?.recordedBy], [detail]);
  const recordedByIds = useRecordedByIds(transactions.data, detailRecordedByIds);
  const recordedByNames = useFinanceRecordedByNames(orgId, recordedByIds);

  const accountNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const account of accounts.data ?? []) map.set(account.id, account.name);
    return map;
  }, [accounts.data]);

  const months = useMemo(
    () =>
      buildMonthList(
        earliest.data !== null && earliest.data !== undefined ? earliest.data.slice(0, 7) : null,
        currentMonth,
      ),
    [earliest.data, currentMonth],
  );

  const defaultCurrency = organization?.default_currency ?? 'INR';
  const retryHero = (): void => {
    void summary.refetch();
    void series.refetch();
  };

  // Fresh workspace: every section confirmed empty AND successful (§7) — the
  // flows are 0 by definition when the ledger, stocks, goal and payables are.
  const workspaceFresh =
    transactions.isSuccess &&
    transactions.data.length === 0 &&
    goal.isSuccess &&
    goal.data === null &&
    cash.isSuccess &&
    cash.data.length === 0 &&
    receivables.isSuccess &&
    receivables.data.length === 0 &&
    payables.isSuccess &&
    payables.data.length === 0;

  if (!user || !organization) {
    return <WorkspaceUnavailable onSignOut={() => void signOut()} />;
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header variant B (§2): title + one-line subtitle, month pill right. */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-h1 text-foreground">Finance</h1>
          <p className="text-meta text-muted-foreground">
            What came in, what went out, and where balances stand.
          </p>
        </div>
        <MonthPicker month={month} months={months} onChange={setSelectedMonth} />
      </header>

      {savedMessage !== null && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-md bg-pill-success p-3"
        >
          <Check className="h-4 w-4 shrink-0 text-pill-success-text" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-meta font-medium text-pill-success-text">
            {savedMessage}
          </p>
        </div>
      )}

      {workspaceFresh && (
        <OnboardingCard organizationName={organization.name} onRecord={() => setAddOpen(true)} />
      )}

      {/* Mobile <lg: single column, order = hero → tiles → transactions →
          goal → payables (§2). Desktop ≥lg (§3): hero + payables share row 1,
          tiles span row 2, transactions + goal rail share row 3. Explicit
          col/row starts — auto-placement can't produce this arrangement. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:items-start">
        <div className="lg:col-start-1 lg:col-span-8 lg:row-start-1">
          <IncomeHero month={month} summary={summary} series={series} onRetry={retryHero} />
        </div>

        <div className="lg:col-span-12 lg:row-start-2">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            <MoneyStatTile
              label="Expenses (paid)"
              icon={<ArrowUpRight className="h-5 w-5" aria-hidden="true" />}
              tint="red"
              query={summary}
              value={(data) => data.expensesPaid}
              onRetry={() => void summary.refetch()}
            />
            <MoneyStatTile
              label="Profit (received − paid)"
              icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
              tint="green"
              query={summary}
              value={(data) => data.profit}
              onRetry={() => void summary.refetch()}
            />
            <PerCurrencyStatTile
              label="Cash balance"
              caption="as of today"
              icon={<Wallet className="h-5 w-5" aria-hidden="true" />}
              tint="teal"
              query={cash}
              fallbackCurrency={defaultCurrency}
              amountFor={(row) => moneyAmount(row.balance, row.currency)}
              onRetry={() => void cash.refetch()}
            />
            <PerCurrencyStatTile
              label="Receivables (invoiced)"
              caption="open invoices minus payments received"
              icon={<FileText className="h-5 w-5" aria-hidden="true" />}
              tint="amber"
              query={receivables}
              fallbackCurrency={defaultCurrency}
              amountFor={(row) => moneyAmount(row.receivables, row.currency)}
              onRetry={() => void receivables.refetch()}
            />
          </div>
        </div>

        <div className="lg:col-start-1 lg:col-span-8 lg:row-start-3">
          <TransactionsSection
            transactions={transactions}
            month={month}
            onOpenDetail={setDetail}
            onRecord={() => setAddOpen(true)}
          />
        </div>

        <div className="flex flex-col gap-6 lg:col-start-9 lg:col-span-4 lg:row-start-3">
          <GoalCard goal={goal} />
        </div>

        <div className="lg:col-start-9 lg:col-span-4 lg:row-start-1">
          <PayablesCard payables={payables} />
        </div>
      </div>

      {/* FAB (mobile §2.7) — page-owned; the shell's FAB covers other tabs. */}
      <Button
        variant="fab"
        size="icon"
        aria-label="Record transaction"
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 md:hidden"
        onClick={() => setAddOpen(true)}
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </Button>

      {detail !== null && (
        <TransactionDetailOverlay
          key={detail.id}
          record={detail}
          organizationId={organization.id}
          userId={userId}
          timeZone={day.timeZone}
          accountNames={accountNames}
          recordedByNames={recordedByNames.data ?? EMPTY_NAMES}
          onClose={() => setDetail(null)}
          onChanged={setSavedMessage}
        />
      )}

      <AddTransactionSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        organizationId={organization.id}
        userId={userId}
        defaultDate={day.todayKey}
        defaultCurrency={defaultCurrency}
        onSaved={setSavedMessage}
      />
    </div>
  );
}
