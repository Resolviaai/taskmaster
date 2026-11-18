import * as React from 'react';
import { Plus, UserCheck } from 'lucide-react';

import {
  CardListSkeleton,
  EmptyState,
  ErrorState,
  FilterChips,
  ModalSheet,
  Money,
  StatusBadge,
  useToast,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Input } from '@/components/ui/input';
import { normalizeSupabaseError, sumDecimalStrings } from '@/lib/api';
import {
  FOUNDER_TRANSACTION_TYPE_META,
  FOUNDER_TRANSACTION_TYPES,
  type FounderTransactionType,
} from '@/schemas/enums';
import { COMMON_CURRENCIES } from '@/schemas/finance.schema';
import type {
  FinanceFounderOption,
  FinancialAccountRow,
  FounderTransactionRow,
} from '@/services/finance.service';
import { useCreateFounderTransaction } from '../hooks/use-finance';
import {
  FINANCE_SELECT_CLASS,
  FINANCE_TEXTAREA_CLASS,
  formatFullDate,
} from '../utils/finance-display';

export interface FoundersTabProps {
  organizationId: string | undefined;
  currentUserId: string | undefined;
  todayKey: string;
  defaultCurrency: string;
  transactions: FounderTransactionRow[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  founderFilter: string;
  onFounderFilterChange: (v: string) => void;
  founders: FinanceFounderOption[];
  accounts: FinancialAccountRow[];
}

export function FoundersTab({
  organizationId,
  currentUserId,
  todayKey,
  defaultCurrency,
  transactions,
  loading,
  error,
  onRetry,
  founderFilter,
  onFounderFilterChange,
  founders,
  accounts,
}: FoundersTabProps) {
  const toast = useToast();
  const createMut = useCreateFounderTransaction(organizationId);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [founderId, setFounderId] = React.useState('');
  const [txType, setTxType] = React.useState<FounderTransactionType>('withdrawal');
  const [amount, setAmount] = React.useState('');
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [txDate, setTxDate] = React.useState(todayKey);
  const [accountId, setAccountId] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [formErr, setFormErr] = React.useState<string | null>(null);

  const founderNameMap = React.useMemo(
    () => new Map(founders.map((f) => [f.id, f.full_name || f.email || 'Founder'])),
    [founders],
  );
  const accountMap = React.useMemo(
    () => new Map(accounts.map((a) => [a.id, a.name])),
    [accounts],
  );

  // Per-founder totals (contributions vs withdrawals/drawings) using pure BigInt
  const founderSummaries = React.useMemo(() => {
    const rows = transactions ?? [];
    return founders.map((founder) => {
      const ownRows = rows.filter((r) => r.founder_id === founder.id);
      const contrib = sumDecimalStrings(
        ownRows.filter((r) => r.transaction_type === 'contribution').map((r) => r.amount),
        2,
      );
      const drawn = sumDecimalStrings(
        ownRows
          .filter(
            (r) =>
              r.transaction_type === 'withdrawal' ||
              r.transaction_type === 'salary' ||
              r.transaction_type === 'reimbursement',
          )
          .map((r) => r.amount),
        2,
      );
      return {
        founder,
        contributions: contrib,
        drawings: drawn,
        count: ownRows.length,
      };
    });
  }, [founders, transactions]);

  const openModal = () => {
    setFounderId(currentUserId || founders[0]?.id || '');
    setTxType('withdrawal');
    setAmount('');
    setCurrency(defaultCurrency || 'INR');
    setTxDate(todayKey);
    setAccountId(accounts.find((a) => a.is_active)?.id ?? '');
    setDescription('');
    setNotes('');
    setFormErr(null);
    setCreateOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    try {
      await createMut.mutateAsync({
        founder_id: founderId,
        transaction_type: txType,
        amount,
        currency,
        transaction_date: txDate,
        account_id: accountId || null,
        description: description || null,
        notes: notes || null,
      });
      toast.success('Founder transaction recorded.');
      setCreateOpen(false);
    } catch (err) {
      setFormErr(normalizeSupabaseError(err).message);
    }
  };

  const chipOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All founders' },
      ...founders.map((f) => ({
        value: f.id,
        label: f.full_name || f.email || 'Founder',
      })),
    ],
    [founders],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-h2 text-foreground">
            Founder ledger{' '}
            {transactions ? (
              <span className="font-medium text-faint">({transactions.length})</span>
            ) : null}
          </h2>
          <p className="text-meta text-muted-foreground">
            Track founder contributions, withdrawals, salaries, and reimbursements separately from
            operating income and expenses.
          </p>
        </div>
        <Button onClick={openModal} className="min-h-[44px] shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Record founder entry</span>
        </Button>
      </div>

      {/* Per-founder summary cards */}
      {founderSummaries.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {founderSummaries.map(({ founder, contributions, drawings, count }) => (
            <Card key={founder.id} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[15px] font-bold text-foreground">
                  {founder.full_name || founder.email || 'Founder'}
                </p>
                <span className="text-[12px] text-faint tabular-nums">{count} entries</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3">
                <div>
                  <p className="text-[12px] font-semibold text-muted-foreground">Contributions</p>
                  <p className="mt-0.5 text-stat text-green-700 dark:text-green-300">
                    <Money amount={contributions} currency={defaultCurrency} />
                  </p>
                </div>
                <div>
                  <p className="text-[12px] font-semibold text-muted-foreground">
                    Withdrawals / Salary
                  </p>
                  <p className="mt-0.5 text-stat text-foreground">
                    <Money amount={drawings} currency={defaultCurrency} />
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      <FilterChips
        ariaLabel="Filter by founder"
        options={chipOptions}
        value={founderFilter}
        onChange={onFounderFilterChange}
      />

      {loading ? (
        <CardListSkeleton rows={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : !transactions || transactions.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          iconTint="teal"
          title="No founder transactions yet"
          description="Log capital contributions, drawings, salaries, or reimbursements for complete transparency between both founders."
          actionLabel="Record founder entry"
          onAction={openModal}
        />
      ) : (
        <ul className="space-y-2.5">
          {transactions.map((tx) => (
            <li key={tx.id}>
              <Card className="flex items-center justify-between gap-3 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <IconTile
                    tint={tx.transaction_type === 'contribution' ? 'green' : 'teal'}
                    size="sm"
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                  </IconTile>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[15px] font-semibold text-foreground">
                        {tx.description?.trim() ||
                          FOUNDER_TRANSACTION_TYPE_META[
                            tx.transaction_type as FounderTransactionType
                          ]?.label ||
                          tx.transaction_type}
                      </p>
                      <StatusBadge
                        domain="founder_transaction_type"
                        status={tx.transaction_type}
                      />
                    </div>
                    <p className="mt-0.5 text-meta text-muted-foreground">
                      {founderNameMap.get(tx.founder_id) ?? 'Founder'} ·{' '}
                      {formatFullDate(tx.transaction_date)}
                      {tx.account_id && accountMap.get(tx.account_id)
                        ? ` · ${accountMap.get(tx.account_id)}`
                        : ''}
                    </p>
                  </div>
                </div>

                <Money
                  amount={tx.amount}
                  currency={tx.currency}
                  sign="none"
                  alignRight
                  className="shrink-0 text-[15px] font-bold text-foreground"
                />
              </Card>
            </li>
          ))}
        </ul>
      )}

      {/* Create Founder Transaction Modal */}
      <ModalSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record founder transaction"
        description="Entries are permanent and auditable — never deleted."
        size="md"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="founder-tx-form"
              disabled={createMut.isPending}
              className="min-h-[44px]"
            >
              {createMut.isPending ? 'Saving…' : 'Save entry'}
            </Button>
          </div>
        }
      >
        <form id="founder-tx-form" onSubmit={handleSave} className="space-y-4">
          {formErr ? (
            <div
              role="alert"
              className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
            >
              {formErr}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="ft-founder" className="mb-1.5 block text-[13px] font-semibold">
                Founder *
              </label>
              <select
                id="ft-founder"
                required
                value={founderId}
                onChange={(e) => setFounderId(e.target.value)}
                className={FINANCE_SELECT_CLASS}
              >
                <option value="">Select founder…</option>
                {founders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.full_name || f.email}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ft-type" className="mb-1.5 block text-[13px] font-semibold">
                Type *
              </label>
              <select
                id="ft-type"
                value={txType}
                onChange={(e) => setTxType(e.target.value as FounderTransactionType)}
                className={FINANCE_SELECT_CLASS}
              >
                {FOUNDER_TRANSACTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {FOUNDER_TRANSACTION_TYPE_META[t].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label htmlFor="ft-amount" className="mb-1.5 block text-[13px] font-semibold">
                Amount *
              </label>
              <Input
                id="ft-amount"
                type="text"
                inputMode="decimal"
                required
                placeholder="25000"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/,/g, ''))}
                className="tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="ft-currency" className="mb-1.5 block text-[13px] font-semibold">
                Currency
              </label>
              <select
                id="ft-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className={FINANCE_SELECT_CLASS}
              >
                {COMMON_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ft-date" className="mb-1.5 block text-[13px] font-semibold">
                Date *
              </label>
              <Input
                id="ft-date"
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="ft-account" className="mb-1.5 block text-[13px] font-semibold">
              Account
            </label>
            <select
              id="ft-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className={FINANCE_SELECT_CLASS}
            >
              <option value="">No linked account</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ft-desc" className="mb-1.5 block text-[13px] font-semibold">
              Description
            </label>
            <Input
              id="ft-desc"
              placeholder="e.g. Monthly founder draw — Nov 2026"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="ft-notes" className="mb-1.5 block text-[13px] font-semibold">
              Notes
            </label>
            <textarea
              id="ft-notes"
              placeholder="Optional notes…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={FINANCE_TEXTAREA_CLASS}
            />
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
