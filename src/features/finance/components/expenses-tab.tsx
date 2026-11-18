import * as React from 'react';
import { ExternalLink, FileCheck2, Info, Plus, Receipt, Upload } from 'lucide-react';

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
import { IconTile } from '@/components/ui/icon-tile';
import { Input } from '@/components/ui/input';
import { normalizeSupabaseError } from '@/lib/api';
import {
  COMPANY_EXPENSE_STATUS_META,
  COMPANY_EXPENSE_STATUSES,
  type CompanyExpenseStatus,
} from '@/schemas/enums';
import { COMMON_CURRENCIES } from '@/schemas/finance.schema';
import {
  getExpenseReceiptUrl,
  type CompanyExpenseRow,
  type FinancialAccountRow,
  type FinancialCategoryRow,
  type PaymentRecordRow,
} from '@/services/finance.service';
import { useCreateExpense, useUpdateExpenseStatus } from '../hooks/use-finance';
import {
  FINANCE_SELECT_CLASS,
  FINANCE_TEXTAREA_CLASS,
  formatFullDate,
} from '../utils/finance-display';

export interface ExpensesTabProps {
  organizationId: string | undefined;
  userId: string | undefined;
  todayKey: string;
  defaultCurrency: string;
  expenses: CompanyExpenseRow[] | undefined;
  expensesLoading: boolean;
  expensesError: unknown;
  onRetryExpenses: () => void;
  statusFilter: string;
  onStatusFilterChange: (v: string) => void;
  categories: FinancialCategoryRow[];
  accounts: FinancialAccountRow[];
  expensePayments: PaymentRecordRow[];
}

export function ExpensesTab({
  organizationId,
  userId,
  todayKey,
  defaultCurrency,
  expenses,
  expensesLoading,
  expensesError,
  onRetryExpenses,
  statusFilter,
  onStatusFilterChange,
  categories,
  accounts,
  expensePayments,
}: ExpensesTabProps) {
  const toast = useToast();
  const createExpenseMut = useCreateExpense(organizationId, userId);
  const updateStatusMut = useUpdateExpenseStatus(organizationId);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [description, setDescription] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [expenseDate, setExpenseDate] = React.useState(todayKey);
  const [categoryId, setCategoryId] = React.useState('');
  const [accountId, setAccountId] = React.useState('');
  const [paymentId, setPaymentId] = React.useState('');
  const [status, setStatus] = React.useState<CompanyExpenseStatus>('recorded');
  const [notes, setNotes] = React.useState('');
  const [receiptFile, setReceiptFile] = React.useState<File | null>(null);
  const [formErr, setFormErr] = React.useState<string | null>(null);
  const [openingReceiptId, setOpeningReceiptId] = React.useState<string | null>(null);
  const [expenseToCancel, setExpenseToCancel] = React.useState<CompanyExpenseRow | null>(null);

  const categoryMap = React.useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );
  const accountMap = React.useMemo(
    () => new Map(accounts.map((a) => [a.id, a.name])),
    [accounts],
  );

  const expenseCategories = React.useMemo(
    () => categories.filter((c) => c.category_type === 'expense' || c.category_type === 'other'),
    [categories],
  );

  const openModal = () => {
    setDescription('');
    setAmount('');
    setCurrency(defaultCurrency || 'INR');
    setExpenseDate(todayKey);
    setCategoryId(expenseCategories[0]?.id ?? '');
    setAccountId(accounts.find((a) => a.is_active)?.id ?? '');
    setPaymentId('');
    setStatus('recorded');
    setNotes('');
    setReceiptFile(null);
    setFormErr(null);
    setCreateOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    try {
      await createExpenseMut.mutateAsync({
        input: {
          description,
          amount,
          currency,
          expense_date: expenseDate,
          category_id: categoryId || null,
          account_id: accountId || null,
          payment_id: paymentId || null,
          status,
          notes: notes || null,
        },
        receiptFile,
      });
      toast.success('Expense logged.');
      setCreateOpen(false);
    } catch (err) {
      setFormErr(normalizeSupabaseError(err).message);
    }
  };

  const handlePreviewReceipt = async (row: CompanyExpenseRow) => {
    if (!row.receipt_storage_path) return;
    setOpeningReceiptId(row.id);
    try {
      const signedUrl = await getExpenseReceiptUrl(row.receipt_storage_path);
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    } finally {
      setOpeningReceiptId(null);
    }
  };

  const handleStatusChange = async (expenseId: string, nextStatus: CompanyExpenseStatus) => {
    try {
      await updateStatusMut.mutateAsync({ expenseId, status: nextStatus });
      toast.success(`Expense marked ${COMPANY_EXPENSE_STATUS_META[nextStatus].label.toLowerCase()}.`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const chipOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All' },
      ...COMPANY_EXPENSE_STATUSES.map((s) => ({
        value: s,
        label: COMPANY_EXPENSE_STATUS_META[s].label,
      })),
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-h2 text-foreground">
            Company expenses{' '}
            {expenses ? <span className="font-medium text-faint">({expenses.length})</span> : null}
          </h2>
          <p className="text-meta text-muted-foreground">
            Categorized expense log with private receipt storage.
          </p>
        </div>
        <Button onClick={openModal} className="min-h-[44px] shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Log expense</span>
        </Button>
      </div>

      {/* Explicit non-double-counting guardrail banner */}
      <div className="flex items-start gap-2.5 rounded-md bg-secondary p-3.5 text-[13px] text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" />
        <p>
          The Overview <strong className="font-semibold text-foreground">Expenses (paid)</strong>{' '}
          tile sums completed ledger payments only. Entries here hold categories and receipts
          (optionally linked to a ledger payment) and are never double-counted.
        </p>
      </div>

      <FilterChips
        ariaLabel="Filter expenses by status"
        options={chipOptions}
        value={statusFilter}
        onChange={onStatusFilterChange}
      />

      {expensesLoading ? (
        <CardListSkeleton rows={4} />
      ) : expensesError ? (
        <ErrorState error={expensesError} onRetry={onRetryExpenses} />
      ) : !expenses || expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          iconTint="red"
          title="No categorized expenses yet"
          description="Log software bills, office costs, or equipment receipts and link them to ledger payments."
          actionLabel="Log expense"
          onAction={openModal}
        />
      ) : (
        <ul className="space-y-2.5">
          {expenses.map((exp) => (
            <li key={exp.id}>
              <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <IconTile tint="red" size="sm" className="mt-0.5">
                    <Receipt className="h-4 w-4" aria-hidden="true" />
                  </IconTile>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[15px] font-semibold text-foreground">
                        {exp.description}
                      </p>
                      <StatusBadge domain="company_expense" status={exp.status} />
                    </div>
                    <p className="mt-0.5 text-meta text-muted-foreground">
                      {formatFullDate(exp.expense_date)}
                      {exp.category_id && categoryMap.get(exp.category_id)
                        ? ` · ${categoryMap.get(exp.category_id)}`
                        : ''}
                      {exp.account_id && accountMap.get(exp.account_id)
                        ? ` · ${accountMap.get(exp.account_id)}`
                        : ''}
                      {exp.payment_id ? ' · Linked to ledger' : ''}
                    </p>
                    {exp.notes ? (
                      <p className="mt-1 text-[12px] text-faint">{exp.notes}</p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
                  <Money
                    amount={exp.amount}
                    currency={exp.currency}
                    sign="negative"
                    alignRight
                    className="text-[15px] font-bold"
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    {exp.receipt_storage_path ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={openingReceiptId === exp.id}
                        onClick={() => void handlePreviewReceipt(exp)}
                        className="min-h-[44px]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{openingReceiptId === exp.id ? 'Opening…' : 'Receipt'}</span>
                      </Button>
                    ) : null}

                    {exp.status === 'pending' ? (
                      <Button
                        variant="tinted"
                        size="sm"
                        disabled={updateStatusMut.isPending}
                        onClick={() => void handleStatusChange(exp.id, 'recorded')}
                        className="min-h-[44px]"
                      >
                        Mark recorded
                      </Button>
                    ) : null}

                    {exp.status !== 'cancelled' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={updateStatusMut.isPending}
                        onClick={() => setExpenseToCancel(exp)}
                        className="min-h-[44px] text-pill-danger-text"
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {/* Log Expense Modal */}
      <ModalSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log company expense"
        description="Attach a receipt (PNG, JPEG, WebP, or PDF up to 10 MB) and optionally link an existing ledger payment."
        size="lg"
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
              form="create-expense-form"
              disabled={createExpenseMut.isPending}
              className="min-h-[44px]"
            >
              {createExpenseMut.isPending ? 'Saving…' : 'Log expense'}
            </Button>
          </div>
        }
      >
        <form id="create-expense-form" onSubmit={handleSaveExpense} className="space-y-4">
          {formErr ? (
            <div
              role="alert"
              className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
            >
              {formErr}
            </div>
          ) : null}

          <div>
            <label htmlFor="exp-desc" className="mb-1.5 block text-[13px] font-semibold">
              Description *
            </label>
            <Input
              id="exp-desc"
              required
              placeholder="e.g. Adobe Creative Cloud — Nov 2026"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label htmlFor="exp-amount" className="mb-1.5 block text-[13px] font-semibold">
                Amount *
              </label>
              <Input
                id="exp-amount"
                type="text"
                inputMode="decimal"
                required
                placeholder="4500"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/,/g, ''))}
                className="tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="exp-currency" className="mb-1.5 block text-[13px] font-semibold">
                Currency
              </label>
              <select
                id="exp-currency"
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
              <label htmlFor="exp-date" className="mb-1.5 block text-[13px] font-semibold">
                Expense date *
              </label>
              <Input
                id="exp-date"
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="exp-cat" className="mb-1.5 block text-[13px] font-semibold">
                Category
              </label>
              <select
                id="exp-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={FINANCE_SELECT_CLASS}
              >
                <option value="">Uncategorized</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-status" className="mb-1.5 block text-[13px] font-semibold">
                Status
              </label>
              <select
                id="exp-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as CompanyExpenseStatus)}
                className={FINANCE_SELECT_CLASS}
              >
                {COMPANY_EXPENSE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {COMPANY_EXPENSE_STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="exp-account" className="mb-1.5 block text-[13px] font-semibold">
                Account
              </label>
              <select
                id="exp-account"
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
              <label htmlFor="exp-payment" className="mb-1.5 block text-[13px] font-semibold">
                Link ledger payment (optional)
              </label>
              <select
                id="exp-payment"
                value={paymentId}
                onChange={(e) => setPaymentId(e.target.value)}
                className={FINANCE_SELECT_CLASS}
              >
                <option value="">Not linked yet</option>
                {expensePayments.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.payment_date} · {p.currency} {p.amount}
                    {p.description ? ` — ${p.description}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Receipt file upload */}
          <div>
            <span className="mb-1.5 block text-[13px] font-semibold">
              Receipt upload (optional · max 10 MB)
            </span>
            <label
              htmlFor="exp-receipt"
              className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-sm border border-dashed border-input bg-secondary/50 px-4 py-2.5 text-meta transition-colors hover:bg-secondary"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {receiptFile ? (
                  <FileCheck2
                    className="h-5 w-5 shrink-0 text-green-700 dark:text-green-300"
                    aria-hidden="true"
                  />
                ) : (
                  <Upload className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <span className="truncate font-medium text-foreground">
                  {receiptFile ? receiptFile.name : 'Choose image or PDF receipt…'}
                </span>
              </span>
              <span className="shrink-0 text-[12px] font-semibold text-green-700 dark:text-green-300">
                Browse
              </span>
            </label>
            <input
              id="exp-receipt"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/heic,image/heif,application/pdf"
              className="sr-only"
              onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
            />
          </div>

          <div>
            <label htmlFor="exp-notes" className="mb-1.5 block text-[13px] font-semibold">
              Notes
            </label>
            <textarea
              id="exp-notes"
              placeholder="Optional vendor or GST notes…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={FINANCE_TEXTAREA_CLASS}
            />
          </div>
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(expenseToCancel)}
        onClose={() => {
          if (!updateStatusMut.isPending) setExpenseToCancel(null);
        }}
        onConfirm={async () => {
          if (!expenseToCancel) return;
          await handleStatusChange(expenseToCancel.id, 'cancelled');
          setExpenseToCancel(null);
        }}
        title={expenseToCancel ? `Cancel expense “${expenseToCancel.description}”?` : 'Cancel expense?'}
        description="This marks the expense as cancelled while keeping it in the audit trail. Cancelled expenses cannot be reopened."
        confirmLabel="Cancel expense"
        tone="destructive"
        isLoading={updateStatusMut.isPending}
      />
    </div>
  );
}
