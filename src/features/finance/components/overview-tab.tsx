import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  ChevronRight,
  Clock,
  Landmark,
  Receipt,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';

import {
  CardListSkeleton,
  EmptyState,
  ErrorState,
  Money,
  ProgressBar,
  SearchInput,
  StatGridSkeleton,
  StatusBadge,
  TableSkeleton,
} from '@/components/common';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Skeleton } from '@/components/ui/skeleton';
import { compareDecimalStrings } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  PAYMENT_STATUS_META,
  PAYMENT_STATUSES,
  PAYMENT_TYPE_META,
  PAYMENT_TYPES,
  type PaymentType,
} from '@/schemas/enums';
import {
  getPaymentSignPresentation,
  type MonthWindow,
} from '@/schemas/finance.schema';
import type {
  ActiveMoneyGoalSummary,
  CurrencyTotal,
  EditorPayablesSummary,
  FinanceMonthOverview,
  FinancialAccountRow,
  PaymentRecordRow,
} from '@/services/finance.service';
import {
  FINANCE_FILTER_SELECT_CLASS,
  formatFinanceDateLabel,
  formatFullDate,
} from '../utils/finance-display';
import { IncomeHero } from './income-hero';

export interface OverviewTabProps {
  month: MonthWindow;
  isCurrentMonth: boolean;
  todayKey: string;
  defaultCurrency: string;
  overview: FinanceMonthOverview | undefined;
  overviewLoading: boolean;
  overviewError: unknown;
  onRetryOverview: () => void;
  goal: ActiveMoneyGoalSummary | null | undefined;
  goalLoading: boolean;
  goalError: unknown;
  onRetryGoal: () => void;
  payables: EditorPayablesSummary | undefined;
  payablesLoading: boolean;
  payablesError: unknown;
  onRetryPayables: () => void;
  payments: PaymentRecordRow[] | undefined;
  paymentsLoading: boolean;
  paymentsError: unknown;
  onRetryPayments: () => void;
  accounts: FinancialAccountRow[];
  typeFilter: string;
  onTypeFilterChange: (v: string) => void;
  statusFilter: string;
  onStatusFilterChange: (v: string) => void;
  searchQuery: string;
  onSearchQueryChange: (v: string) => void;
  onOpenMonthPicker: () => void;
  onOpenAddTransaction: () => void;
  onSelectPayment: (payment: PaymentRecordRow) => void;
}

type SortField = 'payment_date' | 'amount' | 'payment_type' | 'status';

function formatFullCurrencyTitle(amount: string, currency: string): string {
  const num = Number.parseFloat(amount);
  if (!Number.isFinite(num)) return amount;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${amount}`;
  }
}

function ResponsiveMoney({
  amount,
  currency,
  sign = 'none',
  compact = false,
  compactOnMobile = false,
}: {
  amount: string;
  currency: string;
  sign?: 'auto' | 'positive' | 'negative' | 'none';
  compact?: boolean;
  compactOnMobile?: boolean;
}) {
  const fullTitle = formatFullCurrencyTitle(amount, currency);
  if (compactOnMobile && !compact) {
    return (
      <>
        <Money
          amount={amount}
          currency={currency}
          format="compact"
          sign={sign}
          title={fullTitle}
          className="block min-w-0 truncate sm:hidden"
        />
        <Money
          amount={amount}
          currency={currency}
          format="full"
          sign={sign}
          title={fullTitle}
          className="hidden min-w-0 truncate sm:block"
        />
      </>
    );
  }
  return (
    <Money
      amount={amount}
      currency={currency}
      format={compact ? 'compact' : 'full'}
      sign={sign}
      title={fullTitle}
      className="block min-w-0 truncate"
    />
  );
}

function CurrencyStack({
  totals,
  fallbackAmount,
  fallbackCurrency,
  sign = 'none',
  compact = false,
  compactOnMobile = false,
}: {
  totals: CurrencyTotal[];
  fallbackAmount: string;
  fallbackCurrency: string;
  sign?: 'auto' | 'positive' | 'negative' | 'none';
  compact?: boolean;
  compactOnMobile?: boolean;
}) {
  if (totals.length === 0) {
    return (
      <ResponsiveMoney
        amount={fallbackAmount}
        currency={fallbackCurrency}
        sign={sign}
        compact={compact}
        compactOnMobile={compactOnMobile}
      />
    );
  }
  if (totals.length === 1) {
    return (
      <ResponsiveMoney
        amount={totals[0]!.amount}
        currency={totals[0]!.currency}
        sign={sign}
        compact={compact}
        compactOnMobile={compactOnMobile}
      />
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <ResponsiveMoney
        amount={totals[0]!.amount}
        currency={totals[0]!.currency}
        sign={sign}
        compact={compact}
        compactOnMobile={compactOnMobile}
      />
      <div className="flex flex-wrap gap-1.5 text-[12px] font-semibold text-muted-foreground tabular-nums">
        {totals.slice(1).map((item) => (
          <ResponsiveMoney
            key={item.currency}
            amount={item.amount}
            currency={item.currency}
            compact={compact}
            compactOnMobile={compactOnMobile}
            sign="none"
          />
        ))}
      </div>
    </div>
  );
}

function TransactionIcon({ paymentType }: { paymentType: string }) {
  switch (paymentType) {
    case 'client_payment':
    case 'company_income':
      return <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />;
    case 'editor_payment':
      return <Users className="h-4 w-4" aria-hidden="true" />;
    case 'company_expense':
      return <ArrowUpRight className="h-4 w-4" aria-hidden="true" />;
    case 'transfer':
      return <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />;
    default:
      return <Receipt className="h-4 w-4" aria-hidden="true" />;
  }
}

export function OverviewTab({
  month,
  isCurrentMonth,
  todayKey,
  defaultCurrency,
  overview,
  overviewLoading,
  overviewError,
  onRetryOverview,
  goal,
  goalLoading,
  goalError,
  onRetryGoal,
  payables,
  payablesLoading,
  payablesError,
  onRetryPayables,
  payments,
  paymentsLoading,
  paymentsError,
  onRetryPayments,
  accounts,
  typeFilter,
  onTypeFilterChange,
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchQueryChange,
  onOpenMonthPicker,
  onOpenAddTransaction,
  onSelectPayment,
}: OverviewTabProps) {
  const [sortField, setSortField] = React.useState<SortField>('payment_date');
  const [sortAsc, setSortAsc] = React.useState(false);

  const accountNameMap = React.useMemo(
    () => new Map(accounts.map((a) => [a.id, a.name])),
    [accounts],
  );

  const sortedPayments = React.useMemo(() => {
    const list = [...(payments ?? [])];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'payment_date') {
        cmp = a.payment_date.localeCompare(b.payment_date);
      } else if (sortField === 'amount') {
        cmp = compareDecimalStrings(a.amount, b.amount);
      } else if (sortField === 'payment_type') {
        cmp = a.payment_type.localeCompare(b.payment_type);
      } else {
        cmp = a.status.localeCompare(b.status);
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [payments, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-faint" aria-hidden="true" />;
    }
    return sortAsc ? (
      <ArrowUp className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
    );
  };

  const getAriaSort = (field: SortField): 'ascending' | 'descending' | 'none' => {
    if (sortField !== field) return 'none';
    return sortAsc ? 'ascending' : 'descending';
  };

  return (
    <div className="space-y-5">
      {/*
        Responsive hierarchy:
        - Mobile (< lg): IncomeHero (order-1) → 2×2 Stat Tiles (order-2) → Money goal & Editor payables (order-3) [Reference Screen 4]
        - Desktop (>= lg): IncomeHero (col-span-8, order-1) + Right rail Goal/Payables (col-span-4, order-2) → 4-across Stat Tiles (col-span-12, order-3)
      */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="order-1 lg:col-span-8">
          {overviewLoading ? (
            <div
              role="status"
              aria-label="Loading monthly income overview"
              className="rounded-lg bg-green-900/90 p-6 shadow-card"
            >
              <Skeleton className="h-8 w-36 rounded-full bg-white/15" />
              <Skeleton className="mt-4 h-10 w-44 bg-white/20" />
              <Skeleton className="mt-2 h-4 w-52 bg-white/15" />
            </div>
          ) : overviewError || !overview ? (
            <ErrorState
              title="Monthly financial totals unavailable"
              error={overviewError}
              onRetry={onRetryOverview}
            />
          ) : (
            <IncomeHero
              month={month}
              isCurrentMonth={isCurrentMonth}
              incomeReceived={overview.incomeReceived}
              defaultCurrency={overview.defaultCurrency}
              incomeByCurrency={overview.incomeByCurrency}
              dailyPoints={overview.dailyCumulativeIncome}
              onOpenMonthPicker={onOpenMonthPicker}
            />
          )}
        </div>

        {/* 2×2 Stat Tiles on mobile (order-2 right under Hero), 4-across on desktop (order-3 full row) */}
        <div className="order-2 lg:order-3 lg:col-span-12">
          {overviewLoading ? (
            <StatGridSkeleton count={4} />
          ) : overviewError || !overview ? null : (
            <section
              aria-label="Key financial metrics"
              className="grid grid-cols-2 gap-3 md:grid-cols-4"
            >
              {/* 1. Expenses (paid) */}
              <Card className="flex min-w-0 items-start gap-2.5 p-3.5 sm:gap-3 sm:p-4">
                <IconTile tint="red" size="sm" className="mt-0.5">
                  <TrendingDown className="h-4 w-4" aria-hidden="true" />
                </IconTile>
                <div className="min-w-0 flex-1">
                  <div className="min-w-0 text-stat text-foreground">
                    <CurrencyStack
                      totals={overview.expensesByCurrency}
                      fallbackAmount={overview.totalExpensesPaid}
                      fallbackCurrency={overview.defaultCurrency}
                      compactOnMobile
                    />
                  </div>
                  <p className="mt-0.5 text-[12px] font-medium text-muted-foreground">
                    Expenses (paid)
                  </p>
                </div>
              </Card>

              {/* 2. Profit (received − paid) */}
              <Card className="flex min-w-0 items-start gap-2.5 p-3.5 sm:gap-3 sm:p-4">
                <IconTile tint="green" size="sm" className="mt-0.5">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                </IconTile>
                <div className="min-w-0 flex-1">
                  <div className="min-w-0 text-stat text-foreground">
                    <ResponsiveMoney
                      amount={overview.profit}
                      currency={overview.defaultCurrency}
                      compactOnMobile
                      sign={
                        compareDecimalStrings(overview.profit, '0') < 0
                          ? 'negative'
                          : compareDecimalStrings(overview.profit, '0') > 0
                            ? 'positive'
                            : 'none'
                      }
                    />
                  </div>
                  <p className="mt-0.5 text-[12px] font-medium text-muted-foreground">
                    Profit (received − paid)
                  </p>
                </div>
              </Card>

              {/* 3. Cash balance (as of today) */}
              <Card className="flex min-w-0 items-start gap-2.5 p-3.5 sm:gap-3 sm:p-4">
                <IconTile tint="teal" size="sm" className="mt-0.5">
                  <Landmark className="h-4 w-4" aria-hidden="true" />
                </IconTile>
                <div className="min-w-0 flex-1">
                  <div className="min-w-0 text-stat text-foreground">
                    <CurrencyStack
                      totals={overview.cashBalanceByCurrency}
                      fallbackAmount={overview.totalCashBalance}
                      fallbackCurrency={overview.defaultCurrency}
                      compactOnMobile
                    />
                  </div>
                  <p className="mt-0.5 text-[12px] font-medium text-muted-foreground">
                    Cash balance (as of today)
                  </p>
                </div>
              </Card>

              {/* 4. Receivables (open invoices) */}
              <Card className="flex min-w-0 items-start gap-2.5 p-3.5 sm:gap-3 sm:p-4">
                <IconTile tint="amber" size="sm" className="mt-0.5">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </IconTile>
                <div className="min-w-0 flex-1">
                  <div className="min-w-0 text-stat text-foreground">
                    <CurrencyStack
                      totals={overview.receivablesByCurrency}
                      fallbackAmount={overview.outstandingReceivables}
                      fallbackCurrency={
                        overview.receivablesByCurrency[0]?.currency ?? overview.defaultCurrency
                      }
                      compactOnMobile
                    />
                  </div>
                  <p className="mt-0.5 text-[12px] font-medium text-muted-foreground">
                    Receivables (open invoices)
                  </p>
                </div>
              </Card>
            </section>
          )}
        </div>

        {/* Money goal + Editor payables: order-3 on mobile (under Stat Tiles), order-2 right rail on desktop */}
        <div className="order-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:order-2 lg:col-span-4 lg:grid-cols-1">
          {/* Money goal Card */}
          {goalLoading ? (
            <Card className="space-y-3">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-2 w-full rounded-full" />
            </Card>
          ) : goalError ? (
            <ErrorState compact error={goalError} onRetry={onRetryGoal} />
          ) : (
            <Card className="flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-foreground">Money goal</h2>
                <Link
                  to="/money-goals"
                  className="inline-flex min-h-[44px] items-center gap-0.5 rounded-xs text-caption text-green-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-green-300"
                >
                  <span>Goals</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              {goal ? (
                <div className="mt-3 flex items-start gap-3">
                  <IconTile tint="green" size="sm">
                    <Target className="h-4 w-4" aria-hidden="true" />
                  </IconTile>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[14px] font-semibold text-foreground">
                        <Money
                          amount={goal.target_amount}
                          currency={goal.currency}
                          sign="none"
                        />
                        {goal.target_date ? (
                          <span className="font-normal text-muted-foreground">
                            {' '}
                            by {formatFullDate(goal.target_date)}
                          </span>
                        ) : null}
                      </p>
                      <span className="shrink-0 text-caption font-semibold text-green-700 tabular-nums dark:text-green-300">
                        {Math.round(goal.progress_percent)}%
                      </span>
                    </div>
                    <ProgressBar
                      value={goal.progress_percent}
                      ariaLabel={goal.title}
                      size="sm"
                      className="mt-2"
                    />
                    <p className="mt-1.5 text-[12px] text-muted-foreground tabular-nums">
                      <Money amount={goal.contributed_amount} currency={goal.currency} sign="none" />{' '}
                      / <Money amount={goal.target_amount} currency={goal.currency} sign="none" />
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-meta text-muted-foreground">No active money goal set.</p>
                  <Link
                    to="/money-goals"
                    className="inline-flex min-h-[44px] items-center rounded-xs px-1 text-caption text-green-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-green-300"
                  >
                    Create goal
                  </Link>
                </div>
              )}
            </Card>
          )}

          {/* Editor Payables Card */}
          {payablesLoading ? (
            <Card className="space-y-2.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-6 w-28" />
            </Card>
          ) : payablesError ? (
            <ErrorState compact error={payablesError} onRetry={onRetryPayables} />
          ) : (
            <Card className="flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-foreground">
                  Editor payments outstanding
                </h2>
                <Link
                  to="/editors"
                  className="inline-flex min-h-[44px] items-center gap-0.5 rounded-xs text-caption text-green-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-green-300"
                >
                  <span>Editors</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              <div className="mt-2.5 flex items-center gap-3">
                <IconTile tint="amber" size="sm">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </IconTile>
                <div className="min-w-0 flex-1">
                  <div className="text-stat text-foreground">
                    <CurrencyStack
                      totals={payables?.totalsByCurrency ?? []}
                      fallbackAmount="0.00"
                      fallbackCurrency={defaultCurrency}
                    />
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {payables && payables.totalOpenCount > 0
                      ? `${payables.pendingCount} pending · ${payables.partiallyPaidCount} partially paid`
                      : 'All editor payables settled'}
                  </p>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Recent transactions / Ledger */}
      <section aria-label="Transactions ledger" className="space-y-3.5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-h2 text-foreground">
              Recent transactions{' '}
              {payments ? (
                <span className="font-medium text-faint tabular-nums">({payments.length})</span>
              ) : null}
            </h2>
            <p className="text-meta text-muted-foreground">
              Showing {month.label}. Click any entry to inspect details or reverse.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={searchQuery}
              onChange={onSearchQueryChange}
              placeholder="Search description or ref…"
              containerClassName="w-full sm:w-56"
            />
            <select
              aria-label="Filter by transaction type"
              value={typeFilter}
              onChange={(e) => onTypeFilterChange(e.target.value)}
              className={FINANCE_FILTER_SELECT_CLASS}
            >
              <option value="all">All types</option>
              {PAYMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {PAYMENT_TYPE_META[t].label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by transaction status"
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className={FINANCE_FILTER_SELECT_CLASS}
            >
              <option value="all">All statuses</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PAYMENT_STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {paymentsLoading ? (
          <>
            <div className="md:hidden">
              <CardListSkeleton rows={4} />
            </div>
            <div className="hidden md:block">
              <TableSkeleton rows={5} columns={6} />
            </div>
          </>
        ) : paymentsError ? (
          <ErrorState
            title="Could not load transactions"
            error={paymentsError}
            onRetry={onRetryPayments}
          />
        ) : sortedPayments.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={
              typeFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim()
                ? 'No matching transactions'
                : `No transactions in ${month.label}`
            }
            description={
              typeFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim()
                ? 'Adjust your filters or search query to see other ledger records.'
                : 'Record your first payment, expense, or transfer for this month.'
            }
            actionLabel="Record a transaction"
            onAction={onOpenAddTransaction}
          />
        ) : (
          <>
            {/* Mobile (< md): Reference Screen 4 cards */}
            <ul className="space-y-2.5 md:hidden">
              {sortedPayments.map((row) => {
                const sign = getPaymentSignPresentation(row.payment_type, row.status);
                const typeLabel =
                  PAYMENT_TYPE_META[row.payment_type as PaymentType]?.label ?? row.payment_type;
                const title = row.description?.trim() || typeLabel;
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => onSelectPayment(row)}
                      className="flex min-h-[68px] w-full items-center justify-between gap-3 rounded-md border border-border/70 bg-card p-3.5 text-left shadow-card transition-all duration-150 hover:border-border hover:shadow-float active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/10"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <IconTile tint={sign.iconTint} size="sm">
                          <TransactionIcon paymentType={row.payment_type} />
                        </IconTile>
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-foreground">
                            {title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-faint">
                            <span>{formatFinanceDateLabel(row.payment_date, todayKey)}</span>
                            {row.status !== 'completed' ? (
                              <StatusBadge domain="payment" status={row.status} />
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <Money
                          amount={row.amount}
                          currency={row.currency}
                          sign={sign.signMode}
                          alignRight
                          className={cn(
                            'text-[15px] font-bold',
                            row.status === 'refunded' && 'line-through opacity-60',
                          )}
                          srContext={`${title}, ${formatFinanceDateLabel(row.payment_date, todayKey)}`}
                        />
                        {row.account_id && accountNameMap.get(row.account_id) ? (
                          <p className="mt-0.5 text-[12px] text-faint">
                            {accountNameMap.get(row.account_id)}
                          </p>
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Desktop (>= md): Full-width sortable table */}
            <div className="hidden overflow-hidden rounded-md border border-border/70 bg-card shadow-card dark:border-white/10 md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border bg-secondary/40 text-[12px] font-semibold text-muted-foreground">
                      <th aria-sort={getAriaSort('payment_date')} className="px-4 py-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('payment_date')}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xs hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span>Date</span>
                          {renderSortIcon('payment_date')}
                        </button>
                      </th>
                      <th aria-sort={getAriaSort('payment_type')} className="px-4 py-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('payment_type')}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xs hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span>Type</span>
                          {renderSortIcon('payment_type')}
                        </button>
                      </th>
                      <th className="px-4 py-3">Description</th>
                      <th aria-sort={getAriaSort('status')} className="px-4 py-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('status')}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xs hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span>Status</span>
                          {renderSortIcon('status')}
                        </button>
                      </th>
                      <th className="px-4 py-3">Method &amp; Account</th>
                      <th aria-sort={getAriaSort('amount')} className="px-4 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('amount')}
                          className="ml-auto inline-flex min-h-[44px] items-center gap-1 rounded-xs hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span>Amount</span>
                          {renderSortIcon('amount')}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-[14px]">
                    {sortedPayments.map((row) => {
                      const sign = getPaymentSignPresentation(row.payment_type, row.status);
                      const typeLabel =
                        PAYMENT_TYPE_META[row.payment_type as PaymentType]?.label ??
                        row.payment_type;
                      const accountName = row.account_id
                        ? accountNameMap.get(row.account_id)
                        : undefined;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => onSelectPayment(row)}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectPayment(row);
                            }
                          }}
                          className="cursor-pointer transition-colors hover:bg-secondary/50 focus-visible:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <td className="whitespace-nowrap px-4 py-3.5 text-meta text-muted-foreground tabular-nums">
                            {formatFullDate(row.payment_date)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <IconTile tint={sign.iconTint} size="sm" className="h-8 w-8">
                                <TransactionIcon paymentType={row.payment_type} />
                              </IconTile>
                              <span className="font-medium text-foreground">{typeLabel}</span>
                            </div>
                          </td>
                          <td className="max-w-xs truncate px-4 py-3.5">
                            <p className="truncate font-medium text-foreground">
                              {row.description?.trim() || typeLabel}
                            </p>
                            {row.transaction_reference ? (
                              <p className="truncate text-[12px] text-faint">
                                Ref: {row.transaction_reference}
                              </p>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <StatusBadge domain="payment" status={row.status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-meta text-muted-foreground">
                            <span>{row.payment_method || '—'}</span>
                            {accountName ? (
                              <span className="block text-[12px] text-faint">{accountName}</span>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right">
                            <Money
                              amount={row.amount}
                              currency={row.currency}
                              sign={sign.signMode}
                              alignRight
                              className={cn(
                                'font-bold',
                                row.status === 'refunded' && 'line-through opacity-60',
                              )}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
