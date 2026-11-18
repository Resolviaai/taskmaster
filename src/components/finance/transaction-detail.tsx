import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { cn } from '@/lib/utils';
import {
  financeActionError,
  useIsDesktop,
  logFinanceError,
} from '@/hooks/use-finance-shared';
import {
  mapPaymentRecordRow,
  type FinanceTransaction,
} from '@/hooks/use-finance-transactions';
import {
  useReversePayment,
  useSetPaymentStatus,
} from '@/hooks/use-finance-mutations';
import {
  amountClassFor,
  formatFullDate,
  formatInstant,
  isBalanceAffecting,
  moneyToneFor,
  paymentStatusPill,
  paymentTypeLabel,
  signedMoneyAmount,
} from './display';
import { ConfirmDialog } from './confirm-dialog';
import { CenteredModal } from './centered-modal';

/**
 * TransactionDetail (finance.md §4) — mobile BottomSheet / desktop centered
 * modal. Shows every field + status pill + recorded-by name + notes, and the
 * status-dependent actions:
 * - pending → "Mark completed" (confirmed: it applies the balance delta) /
 *   "Mark failed" via set_payment_status;
 * - completed → "Correct entry" via reverse_payment (a reversal record is
 *   created, the original is kept) — completed rows have NO edit UI;
 * - failed / refunded → read-only.
 *
 * Corrections go through the RPC only; there is no delete anywhere.
 */
export function TransactionDetailOverlay({
  record,
  organizationId,
  userId,
  timeZone,
  accountNames,
  recordedByNames,
  onClose,
  onChanged,
}: {
  record: FinanceTransaction;
  organizationId: string;
  userId: string | undefined;
  timeZone: string;
  /** All org accounts (incl. inactive) keyed by id, display-name ready. */
  accountNames: Map<string, string>;
  recordedByNames: Map<string, string>;
  onClose: () => void;
  /** Lets the page show its brief inline confirmation strip. */
  onChanged?: (message: string) => void;
}) {
  const isDesktop = useIsDesktop();
  const [current, setCurrent] = useState<FinanceTransaction>(record);
  const [mode, setMode] = useState<'main' | 'confirm-complete' | 'confirm-reverse'>('main');
  const [actionError, setActionError] = useState<string | null>(null);

  // A list refetch (or action) can hand us a fresher row — stay in sync.
  useEffect(() => {
    setCurrent(record);
  }, [record]);

  const reverse = useReversePayment({ organizationId, userId });
  const setStatus = useSetPaymentStatus({ organizationId, userId });

  const handleConfirmedComplete = async (): Promise<void> => {
    setActionError(null);
    try {
      const row = await setStatus.mutateAsync({ paymentId: current.id, newStatus: 'completed' });
      setCurrent(mapPaymentRecordRow(row));
      setMode('main');
      onChanged?.('Record marked completed — the account balance was updated.');
    } catch (cause) {
      logFinanceError('complete-payment (ui)', cause);
      setActionError(financeActionError(cause));
    }
  };

  const handleMarkFailed = async (): Promise<void> => {
    setActionError(null);
    try {
      const row = await setStatus.mutateAsync({ paymentId: current.id, newStatus: 'failed' });
      setCurrent(mapPaymentRecordRow(row));
      onChanged?.('Record marked failed — it never affected balances.');
    } catch (cause) {
      logFinanceError('fail-payment (ui)', cause);
      setActionError(financeActionError(cause));
    }
  };

  const handleReverse = async (): Promise<void> => {
    setActionError(null);
    try {
      await reverse.mutateAsync(current.id);
      onChanged?.('Reversal recorded — the original is kept for audit.');
      onClose();
    } catch (cause) {
      logFinanceError('reverse-payment (ui)', cause);
      setActionError(financeActionError(cause));
      setMode('main');
    }
  };

  const tone = moneyToneFor(current.paymentType);
  const statusPill = paymentStatusPill(current.status);
  const accountName =
    current.accountId !== null ? (accountNames.get(current.accountId) ?? '—') : '—';
  const recordedByName =
    current.recordedBy !== null ? (recordedByNames.get(current.recordedBy) ?? '—') : '—';
  // The RPC rejects completion of balance-affecting rows without an account;
  // surface that before the user hits it.
  const completionBlocked =
    current.status === 'pending' && isBalanceAffecting(current.paymentType) && current.accountId === null;

  const content = (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-h2 text-foreground">Transaction</h2>
          <p className="mt-1 text-meta text-faint">
            Recorded {formatInstant(current.createdAt, timeZone)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant={statusPill.variant}>{statusPill.label}</Badge>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p
        className={cn(
          'text-stat tabular-nums',
          amountClassFor(tone),
        )}
      >
        {signedMoneyAmount(tone, current.amount, current.currency)}
      </p>

      {mode === 'main' && (
        <>
          <dl className="flex flex-col divide-y divide-border">
            <DetailRow label="Type">{paymentTypeLabel(current.paymentType)}</DetailRow>
            <DetailRow label="Date">{formatFullDate(current.paymentDate)}</DetailRow>
            <DetailRow label="Account">{accountName}</DetailRow>
            <DetailRow label="Payment method">
              {current.paymentMethod?.trim() ? current.paymentMethod : '—'}
            </DetailRow>
            <DetailRow label="Reference">
              {current.transactionReference?.trim() ? (
                <span className="break-all">{current.transactionReference}</span>
              ) : (
                '—'
              )}
            </DetailRow>
            <DetailRow label="Description">
              {current.description?.trim() ? current.description : '—'}
            </DetailRow>
            <DetailRow label="Notes">
              {current.notes?.trim() ? (
                <span className="whitespace-pre-line">{current.notes}</span>
              ) : (
                '—'
              )}
            </DetailRow>
            <DetailRow label="Recorded by">{recordedByName}</DetailRow>
          </dl>

          {current.status === 'pending' && (
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                onClick={() => setMode('confirm-complete')}
                disabled={completionBlocked || setStatus.isPending}
              >
                Mark completed
              </Button>
              {completionBlocked && (
                <p className="text-caption text-pill-warn-text" role="note">
                  Completing needs an account on the record — balance-affecting records update
                  that account when completed.
                </p>
              )}
              <Button
                type="button"
                variant="secondary"
                className="text-pill-danger-text"
                onClick={() => void handleMarkFailed()}
                disabled={setStatus.isPending}
              >
                Mark failed
              </Button>
            </div>
          )}

          {current.status === 'completed' && (
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setMode('confirm-reverse')}
                disabled={reverse.isPending}
              >
                Correct entry
              </Button>
              <p className="text-caption text-faint" role="note">
                Completed records can't be edited — a correction creates a reversal record and
                keeps the original.
              </p>
            </div>
          )}

          {(current.status === 'failed' || current.status === 'refunded') && (
            <p className="text-caption text-faint" role="note">
              {current.status === 'failed'
                ? 'Failed records are closed — they never affected balances.'
                : 'This reversal row is closed; the original record stays in the ledger.'}
            </p>
          )}
        </>
      )}

      {mode === 'confirm-complete' && (
        <ConfirmDialog
          title="Mark completed?"
          body={
            isBalanceAffecting(current.paymentType)
              ? `Completing applies ${signedMoneyAmount(
                  tone,
                  current.amount,
                  current.currency,
                )} to the linked account's balance today.`
              : 'Completing marks this record as received; its type doesn’t change account balances.'
          }
          confirmLabel="Mark completed"
          busy={setStatus.isPending}
          onConfirm={() => void handleConfirmedComplete()}
          onCancel={() => setMode('main')}
        />
      )}

      {mode === 'confirm-reverse' && (
        <ConfirmDialog
          title="Correct this entry?"
          body="A reversal record will be created and linked to this one, and the linked account's balance is adjusted by the inverse amount. The original record is kept for audit — nothing is deleted."
          confirmLabel="Create reversal"
          busy={reverse.isPending}
          onConfirm={() => void handleReverse()}
          onCancel={() => setMode('main')}
        />
      )}

      {actionError !== null && (
        <div role="alert" className="flex items-start gap-2 rounded-md bg-pill-danger p-3">
          <p className="min-w-0 flex-1 text-meta font-medium text-pill-danger-text">
            {actionError}
          </p>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );

  return isDesktop ? (
    <CenteredModal open onClose={onClose} label="Transaction details" className="max-w-[520px]">
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{content}</div>
    </CenteredModal>
  ) : (
    <BottomSheet open onClose={onClose} label="Transaction details">
      {content}
    </BottomSheet>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-meta text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-body text-foreground">{children}</dd>
    </div>
  );
}
