import * as React from 'react';
import { AlertTriangle } from 'lucide-react';

import { ModalSheet, Money, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppError, normalizeSupabaseError } from '@/lib/api';
import {
  PAYMENT_TYPE_META,
  PAYMENT_TYPES,
  type PaymentType,
} from '@/schemas/enums';
import {
  BALANCE_DIRECTIONS,
  COMMON_CURRENCIES,
  PAYMENT_METHODS,
  type BalanceDirection,
} from '@/schemas/finance.schema';
import type { DuplicatePaymentMatch, FinancialAccountRow } from '@/services/finance.service';
import { useRecordTransaction } from '../hooks/use-finance';
import {
  FINANCE_SELECT_CLASS,
  FINANCE_TEXTAREA_CLASS,
  formatAmountGroupingHint,
} from '../utils/finance-display';

export interface AddTransactionSheetProps {
  open: boolean;
  onClose: () => void;
  organizationId: string | undefined;
  userId: string | undefined;
  todayKey: string;
  defaultCurrency: string;
  organizationName?: string | null;
  accounts: FinancialAccountRow[];
  onGoToAccounts?: () => void;
}

export function AddTransactionSheet({
  open,
  onClose,
  organizationId,
  userId,
  todayKey,
  defaultCurrency,
  organizationName,
  accounts,
  onGoToAccounts,
}: AddTransactionSheetProps) {
  const toast = useToast();
  const recordMutation = useRecordTransaction(organizationId, userId);

  const activeAccounts = React.useMemo(
    () => accounts.filter((a) => a.is_active),
    [accounts],
  );

  const [paymentType, setPaymentType] = React.useState<PaymentType>('client_payment');
  const [amount, setAmount] = React.useState('');
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [paymentDate, setPaymentDate] = React.useState(todayKey);
  const [accountId, setAccountId] = React.useState('');
  const [paymentMethod, setPaymentMethod] = React.useState('');
  const [transactionReference, setTransactionReference] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [status, setStatus] = React.useState<'completed' | 'pending'>('completed');
  const [balanceDirection, setBalanceDirection] = React.useState<BalanceDirection>('neutral');
  const [formError, setFormError] = React.useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] = React.useState<DuplicatePaymentMatch | null>(null);

  // Reset form cleanly when opened
  React.useEffect(() => {
    if (!open) return;
    setPaymentType('client_payment');
    setAmount('');
    setCurrency(defaultCurrency || 'INR');
    setPaymentDate(todayKey);
    setAccountId(activeAccounts[0]?.id ?? '');
    setPaymentMethod('');
    setTransactionReference('');
    setDescription('');
    setNotes('');
    setStatus('completed');
    setBalanceDirection('neutral');
    setFormError(null);
    setDuplicateMatch(null);
  }, [open, todayKey, defaultCurrency, activeAccounts]);

  // Keep currency synced when selecting an account
  const handleAccountChange = (nextAccountId: string) => {
    setAccountId(nextAccountId);
    setDuplicateMatch(null);
    const chosen = activeAccounts.find((a) => a.id === nextAccountId);
    if (chosen) {
      setCurrency(chosen.currency);
    }
  };

  const isNeutralType =
    paymentType === 'founder_transaction' || paymentType === 'other' || paymentType === 'transfer';

  const groupingPreview = formatAmountGroupingHint(amount, currency);

  const submitTransaction = async (confirmDuplicate: boolean) => {
    setFormError(null);
    try {
      const result = await recordMutation.mutateAsync({
        payment_type: paymentType,
        amount,
        currency,
        payment_date: paymentDate,
        account_id: accountId || null,
        payment_method: paymentMethod || null,
        transaction_reference: transactionReference || null,
        status,
        description: description || null,
        notes: notes || null,
        balance_direction: isNeutralType && paymentType !== 'transfer' ? balanceDirection : null,
        confirm_duplicate: confirmDuplicate,
      });

      if (result.balanceWarning) {
        toast.warning({
          title: 'Transaction recorded — check balance',
          description: result.balanceWarning,
          durationMs: 6500,
        });
      } else {
        toast.success({
          title: status === 'completed' ? 'Transaction recorded' : 'Pending transaction saved',
          description:
            status === 'completed' && accountId
              ? 'Ledger entry saved and account balance updated.'
              : 'Saved to the financial ledger.',
        });
      }
      onClose();
    } catch (err) {
      const appErr = normalizeSupabaseError(err);
      if (
        appErr instanceof AppError &&
        appErr.code === 'CONFLICT' &&
        appErr.cause &&
        typeof appErr.cause === 'object' &&
        'id' in (appErr.cause as Record<string, unknown>)
      ) {
        setDuplicateMatch(appErr.cause as DuplicatePaymentMatch);
        return;
      }
      setFormError(appErr.message);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitTransaction(false);
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Record transaction"
      description="Add an entry to the canonical payment ledger. Completed entries automatically update the linked account balance."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={recordMutation.isPending}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          {duplicateMatch ? (
            <Button
              variant="primary"
              disabled={recordMutation.isPending}
              onClick={() => void submitTransaction(true)}
              className="min-h-[44px]"
            >
              {recordMutation.isPending ? 'Saving…' : 'Confirm & record duplicate'}
            </Button>
          ) : (
            <Button
              type="submit"
              form="add-transaction-form"
              variant="primary"
              disabled={recordMutation.isPending}
              className="min-h-[44px]"
            >
              {recordMutation.isPending ? 'Recording…' : 'Record transaction'}
            </Button>
          )}
        </div>
      }
    >
      <form id="add-transaction-form" onSubmit={handleSubmit} className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
          >
            {formError}
          </div>
        ) : null}

        {duplicateMatch ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-sm border border-amber-600/40 bg-amber-100/80 p-3.5 text-meta text-foreground dark:bg-amber-600/15"
          >
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-pill-warn-text"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Possible duplicate transaction</p>
              <p className="text-muted-foreground">
                A{' '}
                <span className="font-medium text-foreground">
                  {PAYMENT_TYPE_META[duplicateMatch.payment_type as PaymentType]?.label ??
                    duplicateMatch.payment_type}
                </span>{' '}
                for{' '}
                <Money
                  amount={duplicateMatch.amount}
                  currency={duplicateMatch.currency}
                  sign="none"
                  className="font-semibold text-foreground"
                />{' '}
                on {duplicateMatch.payment_date} already exists
                {duplicateMatch.description ? ` (“${duplicateMatch.description}”)` : ''}. Click{' '}
                <span className="font-semibold">Confirm & record duplicate</span> if this is a
                separate payment.
              </p>
            </div>
          </div>
        ) : null}

        {/* Payment type + status */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="tx-type" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Transaction type *
            </label>
            <select
              id="tx-type"
              value={paymentType}
              onChange={(e) => {
                setPaymentType(e.target.value as PaymentType);
                setDuplicateMatch(null);
              }}
              className={FINANCE_SELECT_CLASS}
            >
              {PAYMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {PAYMENT_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tx-status" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Status
            </label>
            <select
              id="tx-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'completed' | 'pending')}
              className={FINANCE_SELECT_CLASS}
            >
              <option value="completed">Completed (settled)</option>
              <option value="pending">Pending (expected / announced)</option>
            </select>
          </div>
        </div>

        {/* Amount + currency */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="tx-amount" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Amount *
            </label>
            <Input
              id="tx-amount"
              type="text"
              inputMode="decimal"
              required
              autoFocus
              placeholder="12200"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value.replace(/,/g, ''));
                setDuplicateMatch(null);
              }}
              className="tabular-nums"
            />
            <p className="mt-1 text-[12px] text-muted-foreground">
              {groupingPreview ? (
                <span>
                  Formatted preview:{' '}
                  <span className="font-semibold text-foreground tabular-nums">{groupingPreview}</span>
                </span>
              ) : (
                'Enter digits only (e.g. 12200 or 12200.50). Must be greater than 0.'
              )}
            </p>
          </div>

          <div>
            <label htmlFor="tx-currency" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Currency
            </label>
            <select
              id="tx-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className={FINANCE_SELECT_CLASS}
            >
              {COMMON_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Account + date */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="tx-account" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Account
            </label>
            <select
              id="tx-account"
              value={accountId}
              onChange={(e) => handleAccountChange(e.target.value)}
              className={FINANCE_SELECT_CLASS}
            >
              <option value="">No linked account</option>
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </select>
            {activeAccounts.length === 0 ? (
              <div className="mt-2 flex flex-col gap-2 rounded-sm bg-amber-100/80 p-2.5 text-[12px] text-foreground dark:bg-amber-600/15">
                <p className="text-pill-warn-text">
                  No active financial accounts yet. Add one in the Accounts tab to auto-track cash
                  balance.
                </p>
                {onGoToAccounts ? (
                  <div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={onGoToAccounts}
                      className="min-h-[44px]"
                    >
                      Go to Accounts
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div>
            <label htmlFor="tx-date" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Payment date *
            </label>
            <Input
              id="tx-date"
              type="date"
              required
              value={paymentDate}
              onChange={(e) => {
                setPaymentDate(e.target.value);
                setDuplicateMatch(null);
              }}
            />
          </div>
        </div>

        {/* Balance direction for founder_transaction / other */}
        {isNeutralType && paymentType !== 'transfer' && accountId ? (
          <div>
            <label
              htmlFor="tx-direction"
              className="mb-1.5 block text-[13px] font-semibold text-foreground"
            >
              Account balance impact
            </label>
            <select
              id="tx-direction"
              value={balanceDirection}
              onChange={(e) => setBalanceDirection(e.target.value as BalanceDirection)}
              className={FINANCE_SELECT_CLASS}
            >
              {BALANCE_DIRECTIONS.map((dir) => (
                <option key={dir} value={dir}>
                  {dir === 'neutral'
                    ? 'No automatic balance change (neutral)'
                    : dir === 'inflow'
                      ? 'Add to account balance (inflow)'
                      : 'Subtract from account balance (outflow)'}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {paymentType === 'transfer' ? (
          <p className="rounded-sm bg-secondary px-3.5 py-2.5 text-[12px] text-muted-foreground">
            Transfers represent internal movement between {organizationName?.trim() || 'workspace'}{' '}
            accounts. They render without a +/− sign and are excluded from monthly income and
            expense totals.
          </p>
        ) : null}

        {/* Description */}
        <div>
          <label htmlFor="tx-desc" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Description
          </label>
          <Input
            id="tx-desc"
            type="text"
            placeholder="e.g. Client Payment — BlockEdge"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {/* Method + reference */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="tx-method" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Payment method
            </label>
            <select
              id="tx-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className={FINANCE_SELECT_CLASS}
            >
              <option value="">Select method (optional)</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tx-ref" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Reference / UTR / Invoice #
            </label>
            <Input
              id="tx-ref"
              type="text"
              placeholder="e.g. UTR-982341 / INV-014"
              value={transactionReference}
              onChange={(e) => setTransactionReference(e.target.value)}
            />
          </div>
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="tx-notes" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Notes
          </label>
          <textarea
            id="tx-notes"
            placeholder="Optional internal reconciliation notes…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={FINANCE_TEXTAREA_CLASS}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
