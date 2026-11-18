import { useState } from 'react';
import { AlertCircle, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Input } from '@/components/ui/input';
import {
  financeActionError,
  logFinanceError,
  useIsDesktop,
} from '@/hooks/use-finance-shared';
import { useFinanceAccounts } from '@/hooks/use-finance-transactions';
import { findDuplicatePayment, useRecordPayment } from '@/hooks/use-finance-mutations';
import {
  formatFullDate,
  isBalanceAffecting,
  moneyAmount,
  PAYMENT_TYPE_LABELS,
  paymentTypeLabel,
} from './display';
import { Field, SelectField, TextAreaField } from './form-fields';
import { CenteredModal } from './centered-modal';
import { ConfirmDialog } from './confirm-dialog';

/**
 * AddTransactionSheet (finance.md §4/§5) — FAB (mobile) / primary button
 * (desktop) → BottomSheet (mobile) / centered modal (desktop). Creates the
 * ledger row through the atomic `record_payment` RPC (insert + balance delta
 * in one transaction; the RPC is the authority and its error message is
 * surfaced verbatim).
 *
 * Financial-safety details:
 * - Amount is a numeric string (> 0, client-validated AND RPC-validated) and
 *   is passed to SQL verbatim — never parsed into a float.
 * - Account is required client-side for the four balance-affecting types when
 *   status = completed (the RPC raises otherwise).
 * - Duplicate guard: an existing row with the same (type, amount, date,
 *   account) raises a confirm step before the RPC is called.
 * - No currency field — records use the workspace default currency
 *   (`organizations.default_currency`), never an assumed INR.
 */
export function AddTransactionSheet({
  open,
  onClose,
  organizationId,
  userId,
  defaultDate,
  defaultCurrency,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  userId: string | undefined;
  /** Org-local today ('YYYY-MM-DD') as the default record date. */
  defaultDate: string;
  defaultCurrency: string;
  onSaved?: (message: string) => void;
}) {
  const isDesktop = useIsDesktop();
  const accounts = useFinanceAccounts(organizationId);
  const recordPayment = useRecordPayment({ organizationId, userId });
  const activeAccounts = (accounts.data ?? []).filter((account) => account.isActive);

  const [form, setForm] = useState<TransactionForm>(() => makeInitialForm(defaultDate));
  const [fieldErrors, setFieldErrors] = useState<TransactionFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [mode, setMode] = useState<'form' | 'duplicate'>('form');
  const [checking, setChecking] = useState(false);

  const busy = checking || recordPayment.isPending;
  const balanceAffecting = isBalanceAffecting(form.paymentType);

  const update = <Key extends keyof TransactionForm>(key: Key, value: string): void => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async (force = false): Promise<void> => {
    const errors = validate(form);
    setFieldErrors(errors);
    setSubmitError(null);
    if (errors.amount !== undefined || errors.paymentDate !== undefined || errors.account !== undefined) {
      return;
    }

    if (!force) {
      setChecking(true);
      try {
        const duplicate = await findDuplicatePayment(organizationId, {
          paymentType: form.paymentType,
          amount: form.amount.trim(),
          paymentDate: form.paymentDate,
          accountId: form.accountId === '' ? null : form.accountId,
        });
        if (duplicate) {
          setMode('duplicate');
          setChecking(false);
          return;
        }
      } catch (cause) {
        logFinanceError('duplicate-check (ui)', cause);
        setSubmitError("Couldn't check for similar records — try again.");
        setChecking(false);
        return;
      }
      setChecking(false);
    }

    try {
      await recordPayment.mutateAsync({
        paymentType: form.paymentType,
        amount: form.amount.trim(),
        paymentDate: form.paymentDate,
        accountId: form.accountId === '' ? null : form.accountId,
        currency: defaultCurrency,
        paymentMethod: form.paymentMethod.trim() === '' ? null : form.paymentMethod.trim(),
        transactionReference:
          form.transactionReference.trim() === '' ? null : form.transactionReference.trim(),
        status: form.status,
        description: form.description.trim() === '' ? null : form.description.trim(),
        notes: form.notes.trim() === '' ? null : form.notes.trim(),
      });
      onSaved?.('Transaction recorded.');
      setForm(makeInitialForm(defaultDate));
      setFieldErrors({});
      setMode('form');
      onClose();
    } catch (cause) {
      logFinanceError('record-payment (ui)', cause);
      setSubmitError(financeActionError(cause));
    }
  };

  const accountHint = !fieldErrors.account
    ? balanceAffecting
      ? form.status === 'completed'
        ? 'Required — completed records of this type update the account balance.'
        : 'Needed when this pending record is marked completed later.'
      : 'Optional — transfers and founder transactions don’t change balances.'
    : undefined;

  const content = (
    <div className="flex flex-col gap-4">
      {mode === 'duplicate' ? (
        <ConfirmDialog
          title="A similar record exists — add anyway?"
          body={`A ${paymentTypeLabel(form.paymentType)} for ${moneyAmount(
            form.amount.trim(),
            defaultCurrency,
          )} on ${formatFullDate(form.paymentDate)} is already in the ledger. Adding it again records a second payment.`}
          confirmLabel="Add anyway"
          cancelLabel="Go back"
          busy={recordPayment.isPending}
          onConfirm={() => void submit(true)}
          onCancel={() => setMode('form')}
        />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="contents"
        >
          <fieldset
            disabled={busy}
            className="m-0 flex flex-col gap-4 border-0 p-0 min-w-0"
          >
            <Field id="txn-type" label="Type">
              {(aria) => (
                <SelectField
                  id="txn-type"
                  value={form.paymentType}
                  onChange={(value) => update('paymentType', value)}
                  describedBy={aria['aria-describedby']}
                >
                  {Object.entries(PAYMENT_TYPE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </SelectField>
              )}
            </Field>

            <Field
              id="txn-amount"
              label="Amount"
              hint={`Recorded in ${defaultCurrency} (the workspace currency).`}
              error={fieldErrors.amount}
            >
              {(aria) => (
                <Input
                  id="txn-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0"
                  value={form.amount}
                  onChange={(event) => update('amount', event.target.value)}
                  aria-describedby={aria['aria-describedby']}
                  aria-invalid={aria['aria-invalid']}
                />
              )}
            </Field>

            <Field id="txn-date" label="Date" error={fieldErrors.paymentDate}>
              {(aria) => (
                <Input
                  id="txn-date"
                  type="date"
                  value={form.paymentDate}
                  onChange={(event) => update('paymentDate', event.target.value)}
                  aria-describedby={aria['aria-describedby']}
                  aria-invalid={aria['aria-invalid']}
                />
              )}
            </Field>

            <Field
              id="txn-account"
              label="Account"
              optional={!balanceAffecting || form.status === 'pending'}
              hint={accountHint}
              error={fieldErrors.account}
            >
              {(aria) => (
                <SelectField
                  id="txn-account"
                  value={form.accountId}
                  onChange={(value) => update('accountId', value)}
                  disabled={accounts.isPending || accounts.isError || busy}
                  describedBy={aria['aria-describedby']}
                  invalid={aria['aria-invalid']}
                >
                  {accounts.isPending && <option value="">Loading accounts…</option>}
                  {accounts.isError && <option value="">Unavailable</option>}
                  {accounts.isSuccess &&
                    (activeAccounts.length === 0 ? (
                      <option value="">No active accounts yet</option>
                    ) : (
                      <option value="">No account</option>
                    ))}
                  {accounts.isSuccess &&
                    activeAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                </SelectField>
              )}
            </Field>

            {accounts.isError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-sm bg-pill-danger p-3"
              >
                <AlertCircle
                  className="h-4 w-4 shrink-0 text-pill-danger-text"
                  aria-hidden="true"
                />
                <p className="min-w-0 flex-1 text-caption font-semibold text-pill-danger-text">
                  The account list couldn't be loaded.
                </p>
                <button
                  type="button"
                  onClick={() => void accounts.refetch()}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-card px-3 text-caption text-foreground shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}

            <Field
              id="txn-status"
              label="Status"
              hint="Pending records don't affect balances until they're completed."
            >
              {(aria) => (
                <SelectField
                  id="txn-status"
                  value={form.status}
                  onChange={(value) => update('status', value)}
                  describedBy={aria['aria-describedby']}
                >
                  <option value="completed">Completed — money has moved</option>
                  <option value="pending">Pending — expected money</option>
                </SelectField>
              )}
            </Field>

            <Field id="txn-method" label="Payment method" optional>
              {(aria) => (
                <Input
                  id="txn-method"
                  type="text"
                  autoComplete="off"
                  placeholder="UPI transfer, cheque, cash…"
                  value={form.paymentMethod}
                  onChange={(event) => update('paymentMethod', event.target.value)}
                  aria-describedby={aria['aria-describedby']}
                />
              )}
            </Field>

            <Field id="txn-reference" label="Transaction reference" optional>
              {(aria) => (
                <Input
                  id="txn-reference"
                  type="text"
                  autoComplete="off"
                  placeholder="UTR, invoice or receipt number"
                  value={form.transactionReference}
                  onChange={(event) => update('transactionReference', event.target.value)}
                  aria-describedby={aria['aria-describedby']}
                />
              )}
            </Field>

            <Field id="txn-description" label="Description" optional>
              {(aria) => (
                <Input
                  id="txn-description"
                  type="text"
                  autoComplete="off"
                  placeholder="What was this for?"
                  value={form.description}
                  onChange={(event) => update('description', event.target.value)}
                  aria-describedby={aria['aria-describedby']}
                />
              )}
            </Field>

            <Field id="txn-notes" label="Notes" optional>
              {(aria) => (
                <TextAreaField
                  id="txn-notes"
                  value={form.notes}
                  onChange={(value) => update('notes', value)}
                  describedBy={aria['aria-describedby']}
                  placeholder="Anything worth remembering about this record"
                />
              )}
            </Field>
          </fieldset>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {checking ? 'Checking…' : recordPayment.isPending ? 'Saving…' : 'Record transaction'}
            </Button>
          </div>
        </form>
      )}

      {submitError !== null && (
        <div role="alert" className="flex items-start gap-2 rounded-md bg-pill-danger p-3">
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-pill-danger-text"
            aria-hidden="true"
          />
          <p className="min-w-0 flex-1 text-meta font-medium text-pill-danger-text">
            {submitError}
          </p>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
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
    <CenteredModal open={open} onClose={onClose} label="Record transaction">
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{content}</div>
    </CenteredModal>
  ) : (
    <BottomSheet open={open} onClose={onClose} label="Record transaction">
      {content}
    </BottomSheet>
  );
}

/* ------------------------------------------------------------------ */
/* Form state + validation                                              */
/* ------------------------------------------------------------------ */

interface TransactionForm {
  paymentType: string;
  /** Numeric string — stays a string into the RPC (float safety). */
  amount: string;
  paymentDate: string;
  /** '' = no account. */
  accountId: string;
  paymentMethod: string;
  transactionReference: string;
  description: string;
  notes: string;
  status: string;
}

function makeInitialForm(defaultDate: string): TransactionForm {
  return {
    paymentType: 'client_payment',
    amount: '',
    paymentDate: defaultDate,
    accountId: '',
    paymentMethod: '',
    transactionReference: '',
    description: '',
    notes: '',
    status: 'completed',
  };
}

interface TransactionFieldErrors {
  amount?: string;
  paymentDate?: string;
  account?: string;
}

/** Client-side pre-checks; the record_payment RPC remains the authority. */
function validate(form: TransactionForm): TransactionFieldErrors {
  const errors: TransactionFieldErrors = {};
  const amount = form.amount.trim();
  if (!/^\d+(\.\d+)?$/.test(amount) || !(Number.parseFloat(amount) > 0)) {
    errors.amount = 'Enter an amount greater than 0.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.paymentDate)) {
    errors.paymentDate = 'Choose a date.';
  }
  if (isBalanceAffecting(form.paymentType) && form.status === 'completed' && form.accountId === '') {
    errors.account = 'An account is required for completed records of this type.';
  }
  return errors;
}
