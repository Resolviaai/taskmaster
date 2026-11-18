import * as React from 'react';
import { CheckCircle2, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';

import { ConfirmDialog, ModalSheet, Money, StatusBadge, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { normalizeSupabaseError } from '@/lib/api';
import {
  PAYMENT_STATUS_META,
  PAYMENT_TYPE_META,
  type PaymentStatus,
  type PaymentType,
} from '@/schemas/enums';
import { getPaymentSignPresentation } from '@/schemas/finance.schema';
import type {
  FinanceFounderOption,
  FinancialAccountRow,
  PaymentRecordRow,
} from '@/services/finance.service';
import { useReverseTransaction, useTransitionPendingPayment } from '../hooks/use-finance';
import { FINANCE_TEXTAREA_CLASS, formatFullDate } from '../utils/finance-display';

export interface TransactionDetailSheetProps {
  payment: PaymentRecordRow | null;
  onClose: () => void;
  organizationId: string | undefined;
  userId: string | undefined;
  timeZone?: string | null;
  accounts: FinancialAccountRow[];
  founders: FinanceFounderOption[];
}

/**
 * Transaction detail drawer/modal — strictly honors reversal-only audit safety:
 * NEVER exposes a Delete button. Historical corrections create a linked
 * reversal record and apply the inverse account balance delta.
 */
export function TransactionDetailSheet({
  payment,
  onClose,
  organizationId,
  userId,
  timeZone,
  accounts,
  founders,
}: TransactionDetailSheetProps) {
  const toast = useToast();
  const reverseMutation = useReverseTransaction(organizationId, userId, timeZone);
  const transitionMutation = useTransitionPendingPayment(organizationId);

  const [reverseOpen, setReverseOpen] = React.useState(false);
  const [failConfirmOpen, setFailConfirmOpen] = React.useState(false);
  const [reason, setReason] = React.useState('');

  React.useEffect(() => {
    if (!payment) {
      setReverseOpen(false);
      setFailConfirmOpen(false);
      setReason('');
    }
  }, [payment]);

  if (!payment) return null;

  const account = accounts.find((a) => a.id === payment.account_id);
  const recorder = founders.find((f) => f.id === payment.recorded_by);
  const typeMeta = PAYMENT_TYPE_META[payment.payment_type as PaymentType];
  const signInfo = getPaymentSignPresentation(payment.payment_type, payment.status);

  const handleTransition = async (nextStatus: 'completed' | 'failed') => {
    try {
      const res = await transitionMutation.mutateAsync({
        payment_id: payment.id,
        next_status: nextStatus,
      });
      if (res.balanceWarning) {
        toast.warning({
          title: 'Status updated — verify balance',
          description: res.balanceWarning,
          durationMs: 6500,
        });
      } else {
        toast.success(
          nextStatus === 'completed'
            ? 'Transaction marked completed.'
            : 'Transaction marked failed.',
        );
      }
      onClose();
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleConfirmReverse = async () => {
    try {
      const res = await reverseMutation.mutateAsync({
        payment_id: payment.id,
        reason: reason.trim(),
      });
      if (res.balanceWarning) {
        toast.warning({
          title: 'Entry reversed — verify balance',
          description: res.balanceWarning,
          durationMs: 6500,
        });
      } else {
        toast.success({
          title: 'Entry reversed',
          description: 'Original record preserved for audit and balance adjusted.',
        });
      }
      setReverseOpen(false);
      setReason('');
      onClose();
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  return (
    <>
      <ModalSheet
        open={Boolean(payment)}
        onClose={onClose}
        title={payment.description?.trim() || typeMeta?.label || 'Transaction'}
        description={`Recorded on ${formatFullDate(payment.payment_date)}`}
        size="md"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            {payment.status === 'pending' ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  disabled={transitionMutation.isPending}
                  onClick={() => void handleTransition('completed')}
                  className="min-h-[44px]"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Mark completed</span>
                </Button>
                <Button
                  variant="secondary"
                  disabled={transitionMutation.isPending}
                  onClick={() => setFailConfirmOpen(true)}
                  className="min-h-[44px] text-pill-danger-text"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Mark failed</span>
                </Button>
              </div>
            ) : payment.status === 'completed' ? (
              <Button
                variant="secondary"
                onClick={() => setReverseOpen(true)}
                className="min-h-[44px] text-pill-danger-text"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Correct / Reverse entry</span>
              </Button>
            ) : (
              <span className="text-caption text-muted-foreground">
                Audit-locked (
                {PAYMENT_STATUS_META[payment.status as PaymentStatus]?.label ?? payment.status})
              </span>
            )}

            <Button variant="secondary" onClick={onClose} className="min-h-[44px]">
              Close
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Amount banner */}
          <div className="flex items-center justify-between rounded-md bg-secondary p-4">
            <div>
              <p className="text-caption text-muted-foreground">Amount</p>
              <p className="mt-1 text-[24px] font-bold leading-8">
                <Money
                  amount={payment.amount}
                  currency={payment.currency}
                  sign={signInfo.signMode}
                  srContext={`${typeMeta?.label ?? payment.payment_type}, ${payment.payment_date}`}
                />
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <StatusBadge domain="payment" status={payment.status} />
              <StatusBadge domain="payment_type" status={payment.payment_type} />
            </div>
          </div>

          {/* Field grid */}
          <dl className="grid grid-cols-1 gap-3 text-meta sm:grid-cols-2">
            <div className="rounded-sm border border-border p-3">
              <dt className="text-[12px] font-medium text-muted-foreground">Payment date</dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {formatFullDate(payment.payment_date)}
              </dd>
            </div>

            <div className="rounded-sm border border-border p-3">
              <dt className="text-[12px] font-medium text-muted-foreground">Account</dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {account ? `${account.name} (${account.currency})` : 'Unlinked'}
              </dd>
            </div>

            <div className="rounded-sm border border-border p-3">
              <dt className="text-[12px] font-medium text-muted-foreground">Payment method</dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {payment.payment_method || 'Not specified'}
              </dd>
            </div>

            <div className="rounded-sm border border-border p-3">
              <dt className="text-[12px] font-medium text-muted-foreground">Reference</dt>
              <dd className="mt-0.5 break-all font-semibold text-foreground">
                {payment.transaction_reference || '—'}
              </dd>
            </div>

            <div className="rounded-sm border border-border p-3">
              <dt className="text-[12px] font-medium text-muted-foreground">Currency</dt>
              <dd className="mt-0.5 font-semibold text-foreground">{payment.currency}</dd>
            </div>

            <div className="rounded-sm border border-border p-3">
              <dt className="text-[12px] font-medium text-muted-foreground">Recorded by</dt>
              <dd className="mt-0.5 font-semibold text-foreground">
                {recorder?.full_name || recorder?.email || 'Founder'}
              </dd>
            </div>
          </dl>

          {payment.notes ? (
            <div className="rounded-sm border border-border p-3.5">
              <p className="text-[12px] font-medium text-muted-foreground">Notes & Audit trail</p>
              <p className="mt-1 whitespace-pre-wrap text-meta text-foreground">{payment.notes}</p>
            </div>
          ) : null}

          <div className="flex items-start gap-2.5 rounded-sm bg-secondary/70 p-3 text-[12px] text-muted-foreground">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p>
              Financial records are never deleted. To fix a mistake on a completed transaction,
              create a reversal entry and record the corrected transaction separately.
            </p>
          </div>
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={reverseOpen}
        onClose={() => {
          if (!reverseMutation.isPending) {
            setReverseOpen(false);
          }
        }}
        onConfirm={handleConfirmReverse}
        title="Correct / Reverse this entry?"
        description="This preserves the original record for the audit trail, marks it reversed, and applies the inverse balance delta to the linked account. It will never delete historical records."
        confirmLabel="Confirm reversal"
        tone="destructive"
        isLoading={reverseMutation.isPending}
        confirmDisabled={reason.trim().length < 3}
      >
        <div>
          <label
            htmlFor="reversal-reason"
            className="mb-1.5 block text-[13px] font-semibold text-foreground"
          >
            Reason for reversal *
          </label>
          <textarea
            id="reversal-reason"
            placeholder="e.g. Wrong amount entered — re-recording as ₹14,500"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={FINANCE_TEXTAREA_CLASS}
          />
          <p className="mt-1 text-[12px] text-muted-foreground">
            Minimum 3 characters. Stored permanently in the ledger audit notes.
          </p>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={failConfirmOpen}
        onClose={() => {
          if (!transitionMutation.isPending) setFailConfirmOpen(false);
        }}
        onConfirm={async () => {
          setFailConfirmOpen(false);
          await handleTransition('failed');
        }}
        title="Mark this pending payment as failed?"
        description="Failed payments are permanently audit-locked and excluded from cash balance and monthly totals. Record a new payment if it succeeds later."
        confirmLabel="Mark failed"
        tone="destructive"
        isLoading={transitionMutation.isPending}
      />
    </>
  );
}
