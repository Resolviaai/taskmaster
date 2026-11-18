import * as React from 'react';
import { Link } from 'react-router-dom';

import { ModalSheet, Money, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { normalizeSupabaseError } from '@/lib/api';
import { validatePayoutWithinRemaining } from '@/schemas/editors.schema';
import { PAYMENT_METHODS } from '@/schemas/finance.schema';
import type { EnrichedEditorPayable } from '@/services/editors.service';
import type { FinancialAccountRow } from '@/services/finance.service';
import { useRecordEditorPayout } from '../hooks/use-editors';

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[84px] w-full rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export interface RecordPayoutModalProps {
  payable: EnrichedEditorPayable | null;
  onClose: () => void;
  organizationId: string | undefined;
  userId: string | undefined;
  todayKey: string;
  accounts: FinancialAccountRow[];
}

export function RecordPayoutModal({
  payable,
  onClose,
  organizationId,
  userId,
  todayKey,
  accounts,
}: RecordPayoutModalProps) {
  const toast = useToast();
  const payoutMut = useRecordEditorPayout(organizationId, userId);

  const activeAccounts = React.useMemo(
    () => accounts.filter((a) => a.is_active),
    [accounts],
  );

  const matchingAccounts = React.useMemo(
    () =>
      payable
        ? activeAccounts.filter(
            (a) => a.currency.trim().toUpperCase() === payable.currency.trim().toUpperCase(),
          )
        : activeAccounts,
    [activeAccounts, payable],
  );

  const [accountId, setAccountId] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [paymentDate, setPaymentDate] = React.useState(todayKey);
  const [paymentMethod, setPaymentMethod] = React.useState('UPI');
  const [reference, setReference] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!payable) return;
    setAccountId(matchingAccounts[0]?.id ?? '');
    setAmount(payable.remainingAmount);
    setPaymentDate(todayKey);
    setPaymentMethod('UPI');
    setReference('');
    setNotes('');
    setError(null);
  }, [payable, matchingAccounts, todayKey]);

  if (!payable) return null;

  const liveCheck = amount.trim()
    ? validatePayoutWithinRemaining(amount, payable.remainingAmount)
    : { valid: false, reason: undefined };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validatePayoutWithinRemaining(amount, payable.remainingAmount);
    if (!check.valid) {
      setError(check.reason ?? 'Invalid payout amount.');
      return;
    }

    try {
      const result = await payoutMut.mutateAsync({
        payable_id: payable.id,
        account_id: accountId,
        amount,
        payment_date: paymentDate,
        payment_method: paymentMethod || null,
        transaction_reference: reference || null,
        notes: notes || null,
      });

      if (result.balanceWarning) {
        toast.warning({
          title: 'Payout recorded — verify account balance',
          description: result.balanceWarning,
          durationMs: 6500,
        });
      } else {
        toast.success({
          title: result.nextStatus === 'paid' ? 'Payable settled in full' : 'Partial payout recorded',
          description: 'Added to Finance ledger (editor payment) and account balance updated.',
        });
      }
      onClose();
    } catch (err) {
      setError(normalizeSupabaseError(err).message);
    }
  };

  return (
    <ModalSheet
      open={Boolean(payable)}
      onClose={onClose}
      title={`Record payout — ${payable.editorName}`}
      description="Creates a completed Editor Payment in Finance, allocates it to this payable, and updates the account balance."
      size="md"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={payoutMut.isPending}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="record-payout-form"
            disabled={payoutMut.isPending || matchingAccounts.length === 0 || !liveCheck.valid}
            className="min-h-[44px]"
          >
            {payoutMut.isPending ? 'Recording payout…' : 'Record payout'}
          </Button>
        </div>
      }
    >
      <form id="record-payout-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
          >
            {error}
          </div>
        ) : null}

        {/* Payable summary */}
        <div className="grid grid-cols-1 gap-2 rounded-md bg-secondary p-3.5 sm:grid-cols-3">
          <div>
            <p className="text-[12px] font-semibold text-muted-foreground">Total owed</p>
            <p className="mt-0.5 text-[15px] font-bold text-foreground">
              <Money amount={payable.amount} currency={payable.currency} />
            </p>
          </div>
          <div>
            <p className="text-[12px] font-semibold text-muted-foreground">Paid so far</p>
            <p className="mt-0.5 text-[15px] font-bold text-green-700 dark:text-green-300">
              <Money amount={payable.paidAmount} currency={payable.currency} />
            </p>
          </div>
          <div>
            <p className="text-[12px] font-semibold text-muted-foreground">Remaining</p>
            <p className="mt-0.5 text-[15px] font-bold text-foreground">
              <Money amount={payable.remainingAmount} currency={payable.currency} />
            </p>
          </div>
        </div>

        {matchingAccounts.length === 0 ? (
          <div className="rounded-sm bg-amber-100/80 p-3 text-meta text-foreground dark:bg-amber-600/15">
            No active <strong className="font-semibold">{payable.currency}</strong> financial
            account found.{' '}
            <Link to="/finance" className="font-semibold underline">
              Create a {payable.currency} account in Finance
            </Link>{' '}
            before recording this payout.
          </div>
        ) : null}

        <div>
          <label htmlFor="po-account" className="mb-1.5 block text-[13px] font-semibold">
            Pay from {payable.currency} account *
          </label>
          <select
            id="po-account"
            required
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">Select active {payable.currency} account…</option>
            {matchingAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} ({acc.currency} · Bal: {acc.current_balance})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="po-amount" className="text-[13px] font-semibold">
                Payout amount ({payable.currency}) *
              </label>
              <button
                type="button"
                onClick={() => setAmount(payable.remainingAmount)}
                className="text-[12px] font-semibold text-green-700 hover:underline dark:text-green-300"
              >
                Full remaining
              </button>
            </div>
            <Input
              id="po-amount"
              type="text"
              inputMode="decimal"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/,/g, ''))}
              className="tabular-nums"
            />
            {amount.trim() && !liveCheck.valid && liveCheck.reason ? (
              <p className="mt-1 text-[12px] text-pill-danger-text">{liveCheck.reason}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="po-date" className="mb-1.5 block text-[13px] font-semibold">
              Payment date *
            </label>
            <Input
              id="po-date"
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="po-method" className="mb-1.5 block text-[13px] font-semibold">
              Payment method
            </label>
            <select
              id="po-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className={SELECT_CLASS}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="po-ref" className="mb-1.5 block text-[13px] font-semibold">
              UTR / Transaction reference
            </label>
            <Input
              id="po-ref"
              placeholder="e.g. UPI-884122"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="po-notes" className="mb-1.5 block text-[13px] font-semibold">
            Notes
          </label>
          <textarea
            id="po-notes"
            placeholder="Optional payout notes…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={TEXTAREA_CLASS}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
