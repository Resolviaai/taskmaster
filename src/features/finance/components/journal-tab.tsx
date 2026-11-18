import * as React from 'react';
import { BookOpen, CheckCircle2, Lock, Plus, Scale, Trash2 } from 'lucide-react';

import {
  CardListSkeleton,
  ConfirmDialog,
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
import { Input } from '@/components/ui/input';
import { compareDecimalStrings, normalizeSupabaseError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { JOURNAL_ENTRY_STATUS_META, JOURNAL_ENTRY_STATUSES } from '@/schemas/enums';
import { evaluateJournalBalance } from '@/schemas/finance.schema';
import type { EnrichedJournalEntry, FinancialAccountRow } from '@/services/finance.service';
import { useCreateJournalEntry, usePostJournalEntry } from '../hooks/use-finance';
import { FINANCE_SELECT_CLASS, formatFullDate } from '../utils/finance-display';

export interface JournalTabProps {
  organizationId: string | undefined;
  userId: string | undefined;
  todayKey: string;
  defaultCurrency: string;
  entries: EnrichedJournalEntry[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  statusFilter: string;
  onStatusFilterChange: (v: string) => void;
  accounts: FinancialAccountRow[];
  onGoToAccounts?: () => void;
}

interface DraftLine {
  account_id: string;
  description: string;
  debit: string;
  credit: string;
}

export function JournalTab({
  organizationId,
  userId,
  todayKey,
  defaultCurrency,
  entries,
  loading,
  error,
  onRetry,
  statusFilter,
  onStatusFilterChange,
  accounts,
  onGoToAccounts,
}: JournalTabProps) {
  const toast = useToast();
  const createMut = useCreateJournalEntry(organizationId, userId);
  const postMut = usePostJournalEntry(organizationId);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [entryDate, setEntryDate] = React.useState(todayKey);
  const [description, setDescription] = React.useState('');
  const [lines, setLines] = React.useState<DraftLine[]>([
    { account_id: '', description: '', debit: '', credit: '' },
    { account_id: '', description: '', debit: '', credit: '' },
  ]);
  const [formErr, setFormErr] = React.useState<string | null>(null);

  const [confirmPostEntry, setConfirmPostEntry] = React.useState<EnrichedJournalEntry | null>(null);

  const openModal = () => {
    const firstAcc = accounts[0]?.id ?? '';
    const secondAcc = accounts[1]?.id ?? firstAcc;
    setEntryDate(todayKey);
    setDescription('');
    setLines([
      { account_id: firstAcc, description: '', debit: '', credit: '' },
      { account_id: secondAcc, description: '', debit: '', credit: '' },
    ]);
    setFormErr(null);
    setCreateOpen(true);
  };

  const liveBalance = React.useMemo(() => evaluateJournalBalance(lines), [lines]);

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    try {
      await createMut.mutateAsync({
        entry_date: entryDate,
        description,
        lines: lines.map((l) => ({
          account_id: l.account_id,
          description: l.description || null,
          debit: l.debit.trim() || '0',
          credit: l.credit.trim() || '0',
        })),
      });
      toast.success('Journal draft saved.');
      setCreateOpen(false);
    } catch (err) {
      setFormErr(normalizeSupabaseError(err).message);
    }
  };

  const handleConfirmPost = async () => {
    if (!confirmPostEntry) return;
    try {
      await postMut.mutateAsync(confirmPostEntry.id);
      toast.success({
        title: `Journal #${confirmPostEntry.entry_number} posted`,
        description: 'Entry is now immutable and locked in the double-entry ledger.',
      });
      setConfirmPostEntry(null);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const chipOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All' },
      ...JOURNAL_ENTRY_STATUSES.map((s) => ({
        value: s,
        label: JOURNAL_ENTRY_STATUS_META[s].label,
      })),
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-h2 text-foreground">
            Double-entry journal{' '}
            {entries ? <span className="font-medium text-faint">({entries.length})</span> : null}
          </h2>
          <p className="text-meta text-muted-foreground">
            Balanced drafts (debits = credits &gt; 0) can be posted permanently. Posted entries are
            locked and cannot be edited.
          </p>
        </div>
        <Button onClick={openModal} className="min-h-[44px] shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New journal draft</span>
        </Button>
      </div>

      <FilterChips
        ariaLabel="Filter journal entries by status"
        options={chipOptions}
        value={statusFilter}
        onChange={onStatusFilterChange}
      />

      {loading ? (
        <CardListSkeleton rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : !entries || entries.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No journal entries yet"
          description="Draft a balanced double-entry journal (≥2 lines, total debits equal total credits) to record accounting adjustments."
          actionLabel="New journal draft"
          onAction={openModal}
        />
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const isPosted = entry.status === 'posted';
            const isDraft = entry.status === 'draft';
            const lineCurrency = entry.lines[0]?.accountCurrency ?? defaultCurrency;
            return (
              <Card key={entry.id} className="space-y-3 p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-bold text-foreground tabular-nums">
                        JE #{entry.entry_number}
                      </span>
                      <StatusBadge domain="journal_entry" status={entry.status} />
                      {isPosted ? (
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-muted-foreground">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Immutable
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-meta text-foreground">
                      {entry.description || 'Untitled journal entry'}
                    </p>
                    <p className="text-[12px] text-faint">
                      Date: {formatFullDate(entry.entry_date)}
                      {entry.posted_at ? ` · Posted ${formatFullDate(entry.posted_at.slice(0, 10))}` : ''}
                    </p>
                  </div>

                  {isDraft ? (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!entry.isBalanced || postMut.isPending}
                      onClick={() => setConfirmPostEntry(entry)}
                      className="min-h-[44px] shrink-0"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Post entry</span>
                    </Button>
                  ) : null}
                </div>

                {/* Mobile (< md): Stacked journal line cards (zero horizontal table scroll) */}
                <div className="space-y-2 md:hidden">
                  <ul className="divide-y divide-border rounded-sm border border-border">
                    {entry.lines.map((line) => {
                      const hasDebit = compareDecimalStrings(line.debit, '0') > 0;
                      const hasCredit = compareDecimalStrings(line.credit, '0') > 0;
                      return (
                        <li key={line.id} className="space-y-1.5 px-3 py-2.5 text-[13px]">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">{line.accountName}</p>
                              {line.description ? (
                                <p className="mt-0.5 text-[12px] text-muted-foreground">
                                  {line.description}
                                </p>
                              ) : null}
                            </div>
                            <div className="shrink-0 text-right">
                              {hasDebit ? (
                                <div>
                                  <span className="mr-1.5 text-[12px] font-medium text-faint">Dr</span>
                                  <Money
                                    amount={line.debit}
                                    currency={line.accountCurrency}
                                    className="font-semibold text-foreground"
                                  />
                                </div>
                              ) : null}
                              {hasCredit ? (
                                <div>
                                  <span className="mr-1.5 text-[12px] font-medium text-faint">Cr</span>
                                  <Money
                                    amount={line.credit}
                                    currency={line.accountCurrency}
                                    className="font-semibold text-foreground"
                                  />
                                </div>
                              ) : null}
                              {!hasDebit && !hasCredit ? (
                                <span className="text-faint">—</span>
                              ) : null}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-secondary/40 px-3 py-2 text-[12px] font-semibold">
                    <span className="text-muted-foreground">
                      Totals {entry.isBalanced ? '(Balanced)' : '(Unbalanced)'}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums text-foreground">
                      <span>
                        Dr <Money amount={entry.totalDebit} currency={lineCurrency} />
                      </span>
                      <span>
                        Cr <Money amount={entry.totalCredit} currency={lineCurrency} />
                      </span>
                    </div>
                  </div>
                </div>

                {/* Desktop (>= md): Journal lines table */}
                <div className="hidden overflow-x-auto rounded-sm border border-border md:block">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-border bg-secondary/50 text-[12px] text-muted-foreground">
                        <th className="px-3 py-2 font-semibold">Account</th>
                        <th className="px-3 py-2 font-semibold">Memo</th>
                        <th className="px-3 py-2 text-right font-semibold">Debit</th>
                        <th className="px-3 py-2 text-right font-semibold">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {entry.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="px-3 py-2 font-medium text-foreground">
                            {line.accountName}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {line.description || '—'}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {compareDecimalStrings(line.debit, '0') > 0 ? (
                              <Money amount={line.debit} currency={line.accountCurrency} alignRight />
                            ) : (
                              <span className="text-faint">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {compareDecimalStrings(line.credit, '0') > 0 ? (
                              <Money
                                amount={line.credit}
                                currency={line.accountCurrency}
                                alignRight
                              />
                            ) : (
                              <span className="text-faint">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border bg-secondary/30 font-semibold">
                        <td colSpan={2} className="px-3 py-2 text-[12px] text-muted-foreground">
                          Totals {entry.isBalanced ? '(Balanced)' : '(Unbalanced)'}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Money amount={entry.totalDebit} currency={lineCurrency} alignRight />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Money amount={entry.totalCredit} currency={lineCurrency} alignRight />
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Draft Journal Entry Modal */}
      <ModalSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New double-entry journal draft"
        description="Every entry requires at least 2 lines where total debits equal total credits (checked with exact decimal math)."
        size="xl"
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
              form="journal-draft-form"
              disabled={createMut.isPending || !liveBalance.isBalanced || accounts.length === 0}
              className="min-h-[44px]"
            >
              {createMut.isPending ? 'Saving draft…' : 'Save balanced draft'}
            </Button>
          </div>
        }
      >
        <form id="journal-draft-form" onSubmit={handleCreateDraft} className="space-y-4">
          {formErr ? (
            <div
              role="alert"
              className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
            >
              {formErr}
            </div>
          ) : null}

          {accounts.length === 0 ? (
            <div className="flex flex-col gap-2.5 rounded-sm bg-amber-100/80 p-3 text-meta text-foreground dark:bg-amber-600/15 sm:flex-row sm:items-center sm:justify-between">
              <p>
                Create at least one financial account in the Accounts tab before drafting journal
                entries.
              </p>
              {onGoToAccounts ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setCreateOpen(false);
                    onGoToAccounts();
                  }}
                  className="min-h-[44px] shrink-0"
                >
                  Go to Accounts
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label htmlFor="je-date" className="mb-1.5 block text-[13px] font-semibold">
                Entry date *
              </label>
              <Input
                id="je-date"
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="je-desc" className="mb-1.5 block text-[13px] font-semibold">
                Description *
              </label>
              <Input
                id="je-desc"
                required
                placeholder="e.g. Internal transfer from HDFC Bank to UPI wallet"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold text-foreground">Journal lines *</p>
              <Button
                variant="secondary"
                size="sm"
                className="min-h-[44px]"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    { account_id: accounts[0]?.id ?? '', description: '', debit: '', credit: '' },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add line</span>
              </Button>
            </div>

            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-sm border border-border p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <select
                    aria-label={`Line ${idx + 1} account`}
                    required
                    value={line.account_id}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, account_id: e.target.value } : row,
                        ),
                      )
                    }
                    className={FINANCE_SELECT_CLASS}
                  >
                    <option value="">Select account…</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <Input
                    aria-label={`Line ${idx + 1} memo`}
                    placeholder="Line memo"
                    value={line.description}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, description: e.target.value } : row,
                        ),
                      )
                    }
                  />
                </div>

                <div className="sm:col-span-2">
                  <Input
                    aria-label={`Line ${idx + 1} debit`}
                    type="text"
                    inputMode="decimal"
                    placeholder="Debit"
                    value={line.debit}
                    onChange={(e) => {
                      const val = e.target.value.replace(/,/g, '');
                      setLines((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, debit: val, credit: val ? '' : row.credit } : row,
                        ),
                      );
                    }}
                    className="tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2">
                  <Input
                    aria-label={`Line ${idx + 1} credit`}
                    type="text"
                    inputMode="decimal"
                    placeholder="Credit"
                    value={line.credit}
                    onChange={(e) => {
                      const val = e.target.value.replace(/,/g, '');
                      setLines((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, credit: val, debit: val ? '' : row.debit } : row,
                        ),
                      );
                    }}
                    className="tabular-nums"
                  />
                </div>

                <div className="flex items-center justify-end sm:col-span-1">
                  {lines.length > 2 ? (
                    <button
                      type="button"
                      aria-label={`Remove line ${idx + 1}`}
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-pill-danger-text"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          {/* Live BigInt balance banner */}
          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-2 rounded-md p-3.5 text-meta',
              liveBalance.isBalanced
                ? 'bg-green-100/70 text-pill-success-text dark:bg-green-500/15'
                : 'bg-secondary text-muted-foreground',
            )}
          >
            <span className="inline-flex items-center gap-2 font-semibold">
              <Scale className="h-4 w-4" aria-hidden="true" />
              {liveBalance.isBalanced
                ? 'Balanced and ready to save'
                : 'Debits must equal credits and be greater than 0'}
            </span>
            <span className="tabular-nums font-semibold">
              Dr {liveBalance.totalDebit} · Cr {liveBalance.totalCredit}
            </span>
          </div>
        </form>
      </ModalSheet>

      {/* Post Journal Entry Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirmPostEntry)}
        onClose={() => {
          if (!postMut.isPending) setConfirmPostEntry(null);
        }}
        onConfirm={handleConfirmPost}
        title={`Post Journal #${confirmPostEntry?.entry_number ?? ''}?`}
        description="Once posted, this journal entry and all of its lines are permanently locked. Corrections can only be made via a new reversing entry."
        confirmLabel="Post entry permanently"
        tone="primary"
        isLoading={postMut.isPending}
      />
    </div>
  );
}
