import * as React from 'react';
import { Link } from 'react-router-dom';
import { FileText, Link2, Plus, Trash2 } from 'lucide-react';

import {
  CardListSkeleton,
  ConfirmDialog,
  DetailSkeleton,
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
import { compareDecimalStrings, normalizeSupabaseError } from '@/lib/api';
import {
  INVOICE_STATUS_META,
  INVOICE_STATUSES,
  PAYMENT_STATUS_META,
  type InvoiceStatus,
  type PaymentStatus,
} from '@/schemas/enums';
import {
  COMMON_CURRENCIES,
  computeInvoiceTotals,
  type InvoiceItemInput,
} from '@/schemas/finance.schema';
import type {
  EnrichedInvoice,
  FinanceClientOption,
  PaymentRecordRow,
} from '@/services/finance.service';
import {
  useAllocatePaymentToInvoice,
  useCreateInvoice,
  useFinanceInvoiceDetail,
  useUpdateInvoiceStatus,
} from '../hooks/use-finance';
import {
  FINANCE_SELECT_CLASS,
  FINANCE_TEXTAREA_CLASS,
  formatFullDate,
} from '../utils/finance-display';

export interface InvoicesTabProps {
  organizationId: string | undefined;
  todayKey: string;
  invoices: EnrichedInvoice[] | undefined;
  invoicesLoading: boolean;
  invoicesError: unknown;
  onRetryInvoices: () => void;
  statusFilter: string;
  onStatusFilterChange: (v: string) => void;
  clients: FinanceClientOption[];
  completedClientPayments: PaymentRecordRow[];
}

export function InvoicesTab({
  organizationId,
  todayKey,
  invoices,
  invoicesLoading,
  invoicesError,
  onRetryInvoices,
  statusFilter,
  onStatusFilterChange,
  clients,
  completedClientPayments,
}: InvoicesTabProps) {
  const toast = useToast();
  const createInvoiceMut = useCreateInvoice(organizationId);
  const updateStatusMut = useUpdateInvoiceStatus(organizationId);
  const allocateMut = useAllocatePaymentToInvoice(organizationId);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = React.useState<string | null>(null);
  const [invoiceToCancel, setInvoiceToCancel] = React.useState<{
    id: string;
    invoiceNumber: string;
  } | null>(null);

  // Create invoice form state (default currency USD per DB schema!)
  const [clientId, setClientId] = React.useState('');
  const [invoiceNumber, setInvoiceNumber] = React.useState('');
  const [issueDate, setIssueDate] = React.useState(todayKey);
  const [dueDate, setDueDate] = React.useState('');
  const [currency, setCurrency] = React.useState('USD');
  const [status, setStatus] = React.useState<InvoiceStatus>('draft');
  const [taxAmount, setTaxAmount] = React.useState('0');
  const [discountAmount, setDiscountAmount] = React.useState('0');
  const [notes, setNotes] = React.useState('');
  const [items, setItems] = React.useState<InvoiceItemInput[]>([
    { description: '', quantity: '1', unit_price: '' },
  ]);
  const [createErr, setCreateErr] = React.useState<string | null>(null);

  // Allocation form state
  const [allocPaymentId, setAllocPaymentId] = React.useState('');
  const [allocAmount, setAllocAmount] = React.useState('');
  const [allocErr, setAllocErr] = React.useState<string | null>(null);

  const detailQuery = useFinanceInvoiceDetail(organizationId, selectedInvoiceId);

  const openCreateModal = () => {
    setClientId(clients[0]?.id ?? '');
    setInvoiceNumber(`INV-${todayKey.slice(0, 4)}-${String((invoices?.length ?? 0) + 1).padStart(3, '0')}`);
    setIssueDate(todayKey);
    setDueDate('');
    setCurrency('USD');
    setStatus('draft');
    setTaxAmount('0');
    setDiscountAmount('0');
    setNotes('');
    setItems([{ description: '', quantity: '1', unit_price: '' }]);
    setCreateErr(null);
    setCreateOpen(true);
  };

  // Safe live BigInt preview of invoice totals
  const liveTotals = React.useMemo(() => {
    try {
      const validItems = items.map((it) => ({
        quantity: /^\d+(?:\.\d{1,4})?$/.test(it.quantity.trim()) ? it.quantity.trim() : '0',
        unit_price: /^\d+(?:\.\d{1,4})?$/.test(it.unit_price.trim()) ? it.unit_price.trim() : '0',
      }));
      const safeTax = /^\d+(?:\.\d{1,4})?$/.test(taxAmount.trim()) ? taxAmount.trim() : '0';
      const safeDisc = /^\d+(?:\.\d{1,4})?$/.test(discountAmount.trim())
        ? discountAmount.trim()
        : '0';
      return computeInvoiceTotals(validItems, safeTax, safeDisc);
    } catch {
      return null;
    }
  }, [items, taxAmount, discountAmount]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateErr(null);
    try {
      await createInvoiceMut.mutateAsync({
        client_id: clientId,
        invoice_number: invoiceNumber,
        issue_date: issueDate,
        due_date: dueDate || null,
        currency,
        status,
        tax_amount: taxAmount || '0',
        discount_amount: discountAmount || '0',
        notes: notes || null,
        items,
      });
      toast.success(`Invoice ${invoiceNumber} created.`);
      setCreateOpen(false);
    } catch (err) {
      setCreateErr(normalizeSupabaseError(err).message);
    }
  };

  const handleStatusChange = async (invoiceId: string, nextStatus: InvoiceStatus) => {
    try {
      await updateStatusMut.mutateAsync({ invoiceId, status: nextStatus });
      toast.success(`Invoice marked ${INVOICE_STATUS_META[nextStatus].label.toLowerCase()}.`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleAllocatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceId) return;
    setAllocErr(null);
    try {
      await allocateMut.mutateAsync({
        payment_id: allocPaymentId,
        invoice_id: selectedInvoiceId,
        amount: allocAmount,
      });
      toast.success('Payment allocated to invoice.');
      setAllocPaymentId('');
      setAllocAmount('');
    } catch (err) {
      setAllocErr(normalizeSupabaseError(err).message);
    }
  };

  const statusChipOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All' },
      ...INVOICE_STATUSES.map((s) => ({
        value: s,
        label: INVOICE_STATUS_META[s].label,
      })),
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-h2 text-foreground">
            Client invoices{' '}
            {invoices ? <span className="font-medium text-faint">({invoices.length})</span> : null}
          </h2>
          <p className="text-meta text-muted-foreground">
            Multi-currency billing (default USD). Every invoice displays its own currency — never
            converted silently.
          </p>
        </div>
        <Button onClick={openCreateModal} className="min-h-[44px] shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New invoice</span>
        </Button>
      </div>

      <FilterChips
        ariaLabel="Filter invoices by status"
        options={statusChipOptions}
        value={statusFilter}
        onChange={onStatusFilterChange}
      />

      {invoicesLoading ? (
        <CardListSkeleton rows={4} />
      ) : invoicesError ? (
        <ErrorState error={invoicesError} onRetry={onRetryInvoices} />
      ) : !invoices || invoices.length === 0 ? (
        <EmptyState
          icon={FileText}
          iconTint="amber"
          title="No invoices found"
          description="Issue a client invoice with line items and allocate incoming payments to track Receivables (open invoices)."
          actionLabel="Create invoice"
          onAction={openCreateModal}
        />
      ) : (
        <ul className="space-y-2.5">
          {invoices.map((inv) => {
            const hasOutstanding = compareDecimalStrings(inv.outstandingAmount, '0') > 0;
            return (
              <li key={inv.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedInvoiceId(inv.id);
                    setAllocErr(null);
                  }}
                  className="flex min-h-[76px] w-full flex-col gap-2 rounded-md bg-card p-4 text-left shadow-card transition-all hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <IconTile tint="amber" size="sm">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </IconTile>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-foreground">
                          {inv.invoice_number}
                        </span>
                        <StatusBadge domain="invoice" status={inv.status} />
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          {inv.currency}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-meta text-muted-foreground">
                        {inv.clientName} · Issued {formatFullDate(inv.issue_date)}
                        {inv.due_date ? ` · Due ${formatFullDate(inv.due_date)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-left sm:text-right">
                    <p className="text-[16px] font-bold text-foreground">
                      <Money amount={inv.total_amount} currency={inv.currency} />
                    </p>
                    <p className="text-[12px] text-muted-foreground tabular-nums">
                      {hasOutstanding ? (
                        <>
                          Outstanding:{' '}
                          <Money
                            amount={inv.outstandingAmount}
                            currency={inv.currency}
                            className="font-semibold text-pill-warn-text"
                          />
                        </>
                      ) : (
                        'Fully settled'
                      )}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Create Invoice Modal */}
      <ModalSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New client invoice"
        description="Line item amounts and invoice totals are computed with exact decimal arithmetic."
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
              form="create-invoice-form"
              disabled={createInvoiceMut.isPending || clients.length === 0}
              className="min-h-[44px]"
            >
              {createInvoiceMut.isPending ? 'Creating…' : 'Create invoice'}
            </Button>
          </div>
        }
      >
        <form id="create-invoice-form" onSubmit={handleCreateInvoice} className="space-y-4">
          {createErr ? (
            <div
              role="alert"
              className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
            >
              {createErr}
            </div>
          ) : null}

          {clients.length === 0 ? (
            <div className="flex flex-col gap-2.5 rounded-sm bg-amber-100/80 p-3 text-meta text-foreground dark:bg-amber-600/15 sm:flex-row sm:items-center sm:justify-between">
              <p>Add a client in the Clients module first before issuing an invoice.</p>
              <Link
                to="/clients"
                onClick={() => setCreateOpen(false)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-card px-4 text-[13px] font-semibold text-foreground shadow-card transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Go to Clients
              </Link>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="inv-client" className="mb-1.5 block text-[13px] font-semibold">
                Client *
              </label>
              <select
                id="inv-client"
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className={FINANCE_SELECT_CLASS}
              >
                <option value="">Select client…</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name ? `${c.name} (${c.company_name})` : c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inv-num" className="mb-1.5 block text-[13px] font-semibold">
                Invoice number *
              </label>
              <Input
                id="inv-num"
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-4">
            <div>
              <label htmlFor="inv-currency" className="mb-1.5 block text-[13px] font-semibold">
                Currency *
              </label>
              <select
                id="inv-currency"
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
              <label htmlFor="inv-status" className="mb-1.5 block text-[13px] font-semibold">
                Initial status
              </label>
              <select
                id="inv-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
                className={FINANCE_SELECT_CLASS}
              >
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
              </select>
            </div>

            <div>
              <label htmlFor="inv-issue" className="mb-1.5 block text-[13px] font-semibold">
                Issue date *
              </label>
              <Input
                id="inv-issue"
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="inv-due" className="mb-1.5 block text-[13px] font-semibold">
                Due date
              </label>
              <Input
                id="inv-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          {/* Line items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold text-foreground">Line items *</p>
              <Button
                variant="secondary"
                size="sm"
                className="min-h-[44px]"
                onClick={() =>
                  setItems((prev) => [...prev, { description: '', quantity: '1', unit_price: '' }])
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add line</span>
              </Button>
            </div>

            {items.map((item, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-sm border border-border p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-6">
                  <Input
                    aria-label={`Line ${idx + 1} description`}
                    placeholder="Deliverable or service description"
                    required
                    value={item.description}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, description: e.target.value } : row,
                        ),
                      )
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    aria-label={`Line ${idx + 1} quantity`}
                    type="text"
                    inputMode="decimal"
                    placeholder="Qty"
                    required
                    value={item.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, quantity: e.target.value } : row,
                        ),
                      )
                    }
                    className="tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    aria-label={`Line ${idx + 1} unit price`}
                    type="text"
                    inputMode="decimal"
                    placeholder={`Unit (${currency})`}
                    required
                    value={item.unit_price}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, unit_price: e.target.value.replace(/,/g, '') }
                            : row,
                        ),
                      )
                    }
                    className="tabular-nums"
                  />
                </div>
                <div className="flex items-center justify-end sm:col-span-1">
                  {items.length > 1 ? (
                    <button
                      type="button"
                      aria-label={`Remove line ${idx + 1}`}
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-pill-danger-text"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="inv-tax" className="mb-1.5 block text-[13px] font-semibold">
                Tax amount ({currency})
              </label>
              <Input
                id="inv-tax"
                type="text"
                inputMode="decimal"
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value.replace(/,/g, ''))}
                className="tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="inv-discount" className="mb-1.5 block text-[13px] font-semibold">
                Discount amount ({currency})
              </label>
              <Input
                id="inv-discount"
                type="text"
                inputMode="decimal"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value.replace(/,/g, ''))}
                className="tabular-nums"
              />
            </div>
          </div>

          {liveTotals ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-secondary p-3.5 text-meta">
              <span className="text-muted-foreground">
                Subtotal:{' '}
                <Money
                  amount={liveTotals.subtotal}
                  currency={currency}
                  className="font-semibold text-foreground"
                />
              </span>
              <span className="text-[16px] font-bold text-foreground">
                Total: <Money amount={liveTotals.total_amount} currency={currency} />
              </span>
            </div>
          ) : null}

          <div>
            <label htmlFor="inv-notes" className="mb-1.5 block text-[13px] font-semibold">
              Notes
            </label>
            <textarea
              id="inv-notes"
              placeholder="Payment terms, bank/wire instructions, or scope note…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={FINANCE_TEXTAREA_CLASS}
            />
          </div>
        </form>
      </ModalSheet>

      {/* Invoice Detail + Allocate Payment Modal */}
      <ModalSheet
        open={Boolean(selectedInvoiceId)}
        onClose={() => setSelectedInvoiceId(null)}
        title={detailQuery.data?.invoice.invoice_number ?? 'Invoice details'}
        description={detailQuery.data?.invoice.clientName}
        size="lg"
      >
        {detailQuery.isLoading ? (
          <DetailSkeleton />
        ) : detailQuery.error || !detailQuery.data ? (
          <ErrorState error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />
        ) : (
          <div className="space-y-5">
            {/* Summary strip */}
            <div className="grid grid-cols-1 gap-2.5 rounded-md bg-secondary p-3.5 sm:grid-cols-3">
              <div>
                <p className="text-[12px] font-semibold text-muted-foreground">Invoiced total</p>
                <p className="mt-0.5 text-[16px] font-bold text-foreground">
                  <Money
                    amount={detailQuery.data.invoice.total_amount}
                    currency={detailQuery.data.invoice.currency}
                  />
                </p>
              </div>
              <div>
                <p className="text-[12px] font-semibold text-muted-foreground">Allocated</p>
                <p className="mt-0.5 text-[16px] font-bold text-green-700 dark:text-green-300">
                  <Money
                    amount={detailQuery.data.invoice.allocatedAmount}
                    currency={detailQuery.data.invoice.currency}
                  />
                </p>
              </div>
              <div>
                <p className="text-[12px] font-semibold text-muted-foreground">
                  Outstanding (invoiced)
                </p>
                <p className="mt-0.5 text-[16px] font-bold text-foreground">
                  <Money
                    amount={detailQuery.data.invoice.outstandingAmount}
                    currency={detailQuery.data.invoice.currency}
                  />
                </p>
              </div>
            </div>

            {/* Status transitions (no delete!) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-meta text-muted-foreground">Status:</span>
                <StatusBadge domain="invoice" status={detailQuery.data.invoice.status} />
              </div>

              <div className="flex flex-wrap gap-2">
                {detailQuery.data.invoice.status === 'draft' ? (
                  <Button
                    size="sm"
                    disabled={updateStatusMut.isPending}
                    onClick={() => void handleStatusChange(detailQuery.data.invoice.id, 'sent')}
                    className="min-h-[44px]"
                  >
                    Mark sent
                  </Button>
                ) : null}
                {(detailQuery.data.invoice.status === 'sent' ||
                  detailQuery.data.invoice.status === 'partially_paid') ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={updateStatusMut.isPending}
                    onClick={() => void handleStatusChange(detailQuery.data.invoice.id, 'overdue')}
                    className="min-h-[44px]"
                  >
                    Mark overdue
                  </Button>
                ) : null}
                {detailQuery.data.invoice.status !== 'cancelled' &&
                detailQuery.data.invoice.status !== 'paid' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={updateStatusMut.isPending}
                    onClick={() =>
                      setInvoiceToCancel({
                        id: detailQuery.data.invoice.id,
                        invoiceNumber: detailQuery.data.invoice.invoice_number,
                      })
                    }
                    className="min-h-[44px] text-pill-danger-text"
                  >
                    Cancel invoice
                  </Button>
                ) : null}
              </div>
            </div>

            {/* Line Items */}
            <div>
              <h3 className="mb-2 text-[14px] font-semibold text-foreground">Line items</h3>
              <div className="divide-y divide-border rounded-sm border border-border">
                {detailQuery.data.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-meta"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">{item.description}</p>
                      <p className="text-[12px] text-muted-foreground tabular-nums">
                        {item.quantity} ×{' '}
                        <Money
                          amount={item.unit_price}
                          currency={detailQuery.data.invoice.currency}
                        />
                      </p>
                    </div>
                    <Money
                      amount={item.amount}
                      currency={detailQuery.data.invoice.currency}
                      alignRight
                      className="font-semibold text-foreground"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Payment allocations */}
            <div className="space-y-3">
              <h3 className="text-[14px] font-semibold text-foreground">Allocated payments</h3>
              {detailQuery.data.allocations.length === 0 ? (
                <p className="text-meta text-muted-foreground">No payments allocated yet.</p>
              ) : (
                <ul className="divide-y divide-border rounded-sm border border-border">
                  {detailQuery.data.allocations.map((alloc) => (
                    <li
                      key={alloc.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-meta"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {alloc.paymentDescription || 'Client payment'}
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {formatFullDate(alloc.paymentDate)} ·{' '}
                          {PAYMENT_STATUS_META[
                            (alloc.paymentStatus ?? 'completed') as PaymentStatus
                          ]?.label ?? 'Completed'}
                        </p>
                      </div>
                      <Money
                        amount={alloc.amount}
                        currency={detailQuery.data.invoice.currency}
                        sign="positive"
                        alignRight
                        className="font-semibold"
                      />
                    </li>
                  ))}
                </ul>
              )}

              {/* Allocate payment form */}
              {detailQuery.data.invoice.status !== 'cancelled' &&
              compareDecimalStrings(detailQuery.data.invoice.outstandingAmount, '0') > 0 ? (
                <Card className="border border-border bg-secondary/40 p-3.5 shadow-none">
                  <form onSubmit={handleAllocatePayment} className="space-y-3">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
                      <Link2 className="h-4 w-4 text-green-700 dark:text-green-300" aria-hidden="true" />
                      <span>Allocate a completed payment</span>
                    </div>

                    {allocErr ? (
                      <p role="alert" className="text-[12px] text-pill-danger-text">
                        {allocErr}
                      </p>
                    ) : null}

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <select
                        required
                        aria-label="Select completed payment"
                        value={allocPaymentId}
                        onChange={(e) => setAllocPaymentId(e.target.value)}
                        className={`${FINANCE_SELECT_CLASS} sm:col-span-2`}
                      >
                        <option value="">Select completed client payment…</option>
                        {completedClientPayments.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.payment_date} · {p.currency} {p.amount}
                            {p.description ? ` — ${p.description}` : ''}
                          </option>
                        ))}
                      </select>

                      <Input
                        type="text"
                        inputMode="decimal"
                        required
                        aria-label={`Allocation amount (${detailQuery.data.invoice.currency})`}
                        placeholder={`Amount (${detailQuery.data.invoice.currency})`}
                        value={allocAmount}
                        onChange={(e) => setAllocAmount(e.target.value.replace(/,/g, ''))}
                        className="tabular-nums"
                      />
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={allocateMut.isPending || completedClientPayments.length === 0}
                        className="min-h-[44px]"
                      >
                        {allocateMut.isPending ? 'Allocating…' : 'Allocate payment'}
                      </Button>
                    </div>
                  </form>
                </Card>
              ) : null}
            </div>
          </div>
        )}
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(invoiceToCancel)}
        onClose={() => {
          if (!updateStatusMut.isPending) setInvoiceToCancel(null);
        }}
        onConfirm={async () => {
          if (!invoiceToCancel) return;
          await handleStatusChange(invoiceToCancel.id, 'cancelled');
          setInvoiceToCancel(null);
        }}
        title={
          invoiceToCancel
            ? `Cancel invoice ${invoiceToCancel.invoiceNumber}?`
            : 'Cancel invoice?'
        }
        description="This permanently marks the invoice as cancelled and removes it from open receivables. Cancelled invoices cannot be reopened."
        confirmLabel="Cancel invoice"
        tone="destructive"
        isLoading={updateStatusMut.isPending}
      />
    </div>
  );
}
