import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Ban,
  Calendar,
  CreditCard,
  Edit3,
  FolderKanban,
  Mail,
  Phone,
  Plus,
  Users,
  Wallet,
} from 'lucide-react';

import {
  CardListSkeleton,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FilterChips,
  Money,
  PageHeader,
  ProgressBar,
  SearchInput,
  SegmentedTabs,
  StatusBadge,
  useToast,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Skeleton } from '@/components/ui/skeleton';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import { useSession } from '@/hooks/use-session';
import { compareDecimalStrings, normalizeSupabaseError, sumDecimalStrings } from '@/lib/api';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  EDITOR_PAYABLE_STATUS_META,
  EDITOR_PAYABLE_STATUSES,
  EDITOR_STATUS_META,
  EDITOR_STATUSES,
} from '@/schemas/enums';
import { buildMailtoHref, buildTelHref } from '@/schemas/editors.schema';
import type { EnrichedEditor, EnrichedEditorPayable } from '@/services/editors.service';
import {
  useCancelEditorPayable,
  useEditorAccountsLookup,
  useEditorPayables,
  useEditorProjectsLookup,
  useEditors,
} from '../hooks/use-editors';
import { CreatePayableModal } from '../components/create-payable-modal';
import { EditorFormModal } from '../components/editor-form-modal';
import { RecordPayoutModal } from '../components/record-payout-modal';

type EditorsTab = 'roster' | 'payables';

function formatDueDate(dateKey: string | null): string {
  if (!dateKey) return 'No due date';
  const instant = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(instant.getTime())) return dateKey;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(instant);
}

/**
 * Editors Roster & Finance-Linked Payables (`/editors`) — Epic 2C (ED-01 & ED-02).
 *
 * Rules honored:
 * - Internal operational roster ONLY (zero login/invite/auth controls).
 * - Payables are linked directly to Finance (`payment_records` + `payment_allocations`).
 * - Zero DELETE buttons on `editor_payables` (use confirmed `'cancelled'` transition only).
 * - Pure BigInt math for all outstanding and partial→paid totals.
 */
export function EditorsPage() {
  const { user, organization } = useSession();
  const toast = useToast();

  const orgId = organization?.id;
  const userId = user?.id;
  const timeZone = organization?.timezone ?? 'Asia/Kolkata';
  const defaultCurrency = organization?.default_currency ?? 'INR';
  const { todayKey } = useDashboardDay(timeZone);

  const [activeTab, setActiveTab] = React.useState<EditorsTab>('roster');
  const [rosterStatusFilter, setRosterStatusFilter] = React.useState('all');
  const [rosterSearch, setRosterSearch] = React.useState('');

  const [payableStatusFilter, setPayableStatusFilter] = React.useState('all');
  const [payableEditorFilter, setPayableEditorFilter] = React.useState('all');

  // Modals
  const [editorModalOpen, setEditorModalOpen] = React.useState(false);
  const [editingEditor, setEditingEditor] = React.useState<EnrichedEditor | null>(null);
  const [payableModalOpen, setPayableModalOpen] = React.useState(false);
  const [payablePreselectEditorId, setPayablePreselectEditorId] = React.useState<string | undefined>(
    undefined,
  );
  const [payoutTarget, setPayoutTarget] = React.useState<EnrichedEditorPayable | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<EnrichedEditorPayable | null>(null);

  const editorsQuery = useEditors(orgId);
  const payablesQuery = useEditorPayables(orgId, {
    status: 'all',
  });
  const projectsQuery = useEditorProjectsLookup(orgId);
  const accountsQuery = useEditorAccountsLookup(orgId);
  const cancelPayableMut = useCancelEditorPayable(orgId);

  const editors = editorsQuery.data ?? [];
  const allPayables = payablesQuery.data ?? [];

  // Roster counts & filtering
  const rosterCounts = React.useMemo(() => {
    const counts: Record<string, number> = { all: editors.length };
    for (const s of EDITOR_STATUSES) counts[s] = 0;
    for (const ed of editors) {
      counts[ed.status] = (counts[ed.status] ?? 0) + 1;
    }
    return counts;
  }, [editors]);

  const filteredEditors = React.useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return editors.filter((ed) => {
      if (rosterStatusFilter !== 'all' && ed.status !== rosterStatusFilter) return false;
      if (!q) return true;
      const hay = [ed.name, ed.email ?? '', ed.phone ?? '', ed.notes ?? ''].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [editors, rosterStatusFilter, rosterSearch]);

  // Payables counts, filtering, and multi-currency outstanding summary (pure BigInt)
  const payableCounts = React.useMemo(() => {
    const counts: Record<string, number> = { all: allPayables.length };
    for (const s of EDITOR_PAYABLE_STATUSES) counts[s] = 0;
    for (const p of allPayables) {
      counts[p.status] = (counts[p.status] ?? 0) + 1;
    }
    return counts;
  }, [allPayables]);

  const filteredPayables = React.useMemo(
    () =>
      allPayables.filter((p) => {
        if (payableStatusFilter !== 'all' && p.status !== payableStatusFilter) return false;
        if (payableEditorFilter !== 'all' && p.editor_id !== payableEditorFilter) return false;
        return true;
      }),
    [allPayables, payableStatusFilter, payableEditorFilter],
  );

  const outstandingTotalsByCurrency = React.useMemo(() => {
    const open = allPayables.filter(
      (p) => p.status === 'pending' || p.status === 'partially_paid',
    );
    const map = new Map<string, string[]>();
    for (const p of open) {
      if (compareDecimalStrings(p.remainingAmount, '0') <= 0) continue;
      const code = p.currency.toUpperCase();
      const list = map.get(code) ?? [];
      list.push(p.remainingAmount);
      map.set(code, list);
    }
    return Array.from(map.entries()).map(([currency, list]) => ({
      currency,
      total: sumDecimalStrings(list, 2),
    }));
  }, [allPayables]);

  const openPayablesCount =
    (payableCounts.pending ?? 0) + (payableCounts.partially_paid ?? 0);

  const handleConfirmCancelPayable = async () => {
    if (!cancelTarget) return;
    try {
      await cancelPayableMut.mutateAsync(cancelTarget.id);
      toast.success('Editor payable cancelled.');
      setCancelTarget(null);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const openAddPayableForEditor = (editorId?: string) => {
    setPayablePreselectEditorId(editorId);
    setPayableModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Editors"
        subtitle="Internal video editor roster and finance-linked payables."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => openAddPayableForEditor(undefined)}
              aria-label="New payable"
              className="min-h-[44px] min-w-[44px] px-3 sm:px-4"
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">New payable</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setEditingEditor(null);
                setEditorModalOpen(true);
              }}
              className="min-h-[44px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add editor</span>
            </Button>
          </div>
        }
      />

      {/* Top operational summary tiles */}
      <section aria-label="Editors summary" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <IconTile tint="green" size="sm">
            <Users className="h-4 w-4" aria-hidden="true" />
          </IconTile>
          <div className="min-w-0 flex-1">
            {editorsQuery.isLoading ? (
              <Skeleton className="my-0.5 h-6 w-12" />
            ) : editorsQuery.error ? (
              <p className="text-meta text-pill-danger-text">Unable to load</p>
            ) : (
              <p className="text-stat text-foreground font-mono tabular-nums">{rosterCounts.active ?? 0}</p>
            )}
            <p className="text-[12px] font-medium text-muted-foreground">Active editors</p>
          </div>
        </Card>

        <Card className="flex items-center gap-3 p-4">
          <IconTile tint="amber" size="sm">
            <CreditCard className="h-4 w-4" aria-hidden="true" />
          </IconTile>
          <div className="min-w-0 flex-1">
            {payablesQuery.isLoading ? (
              <Skeleton className="my-0.5 h-6 w-24" />
            ) : payablesQuery.error ? (
              <p className="text-meta text-pill-danger-text">Unable to load total</p>
            ) : outstandingTotalsByCurrency.length === 0 ? (
              <p className="text-stat text-foreground">
                <Money amount="0.00" currency={defaultCurrency} />
              </p>
            ) : (
              <div className="flex flex-wrap items-baseline gap-2">
                {outstandingTotalsByCurrency.map((item) => (
                  <span key={item.currency} className="text-stat text-foreground">
                    <Money amount={item.total} currency={item.currency} />
                  </span>
                ))}
              </div>
            )}
            <p className="text-[12px] font-medium text-muted-foreground">
              {payablesQuery.isLoading || payablesQuery.error
                ? 'Editor payments outstanding'
                : `Editor payments outstanding (${openPayablesCount})`}
            </p>
          </div>
        </Card>

        <Card className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-foreground">Finance ledger</p>
            <p className="text-[12px] text-muted-foreground">
              Payouts auto-sync to Expenses (paid)
            </p>
          </div>
          <Link
            to="/finance"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Open</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Card>
      </section>

      {/* Top section tabs: Roster vs Payables */}
      <SegmentedTabs
        ariaLabel="Editors sections"
        tabs={[
          { value: 'roster', label: 'Roster', count: editors.length },
          { value: 'payables', label: 'Payables', count: openPayablesCount },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      {/* ROSTER TAB */}
      {activeTab === 'roster' ? (
        <section aria-label="Editor roster" className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <FilterChips
              ariaLabel="Filter editors by status"
              options={[
                { value: 'all', label: 'All', count: rosterCounts.all },
                { value: 'active', label: EDITOR_STATUS_META.active.label, count: rosterCounts.active },
                {
                  value: 'on_leave',
                  label: EDITOR_STATUS_META.on_leave.label,
                  count: rosterCounts.on_leave,
                },
                {
                  value: 'inactive',
                  label: EDITOR_STATUS_META.inactive.label,
                  count: rosterCounts.inactive,
                },
                {
                  value: 'blacklisted',
                  label: EDITOR_STATUS_META.blacklisted.label,
                  count: rosterCounts.blacklisted,
                },
              ]}
              value={rosterStatusFilter}
              onChange={setRosterStatusFilter}
              activeTone="accent"
            />

            <SearchInput
              value={rosterSearch}
              onChange={setRosterSearch}
              placeholder="Search name, phone, notes…"
              containerClassName="w-full md:w-64"
            />
          </div>

          {editorsQuery.isLoading ? (
            <CardListSkeleton rows={4} />
          ) : editorsQuery.error ? (
            <ErrorState
              title="Could not load editor roster"
              error={editorsQuery.error}
              onRetry={() => void editorsQuery.refetch()}
            />
          ) : filteredEditors.length === 0 ? (
            <EmptyState
              icon={Users}
              title={
                rosterSearch.trim() || rosterStatusFilter !== 'all'
                  ? 'No matching editors'
                  : 'No editors in your roster yet'
              }
              description={
                rosterSearch.trim() || rosterStatusFilter !== 'all'
                  ? 'Try clearing your search or status filter.'
                  : 'Add your freelance or full-time video editors here to track contact info, rates, and payouts.'
              }
              actionLabel="Add editor"
              onAction={() => {
                setEditingEditor(null);
                setEditorModalOpen(true);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {filteredEditors.map((ed) => {
                const telHref = buildTelHref(ed.phone);
                const mailHref = buildMailtoHref(ed.email);
                return (
                  <Card
                    key={ed.id}
                    className="flex flex-col justify-between gap-4 transition-shadow hover:shadow-float"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div
                          aria-hidden="true"
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm bg-green-900 text-[15px] font-bold text-white"
                        >
                          {initialsOf(ed.name, ed.email)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="truncate text-[16px] font-bold text-foreground">
                              {ed.name}
                            </h2>
                            <StatusBadge domain="editor" status={ed.status} />
                          </div>
                          <p className="mt-0.5 truncate text-meta text-muted-foreground">
                            {[ed.phone, ed.email].filter(Boolean).join(' · ') || 'No contact info'}
                          </p>
                        </div>
                      </div>

                      <Button
                        variant="ghost"
                        size="iconLg"
                        aria-label={`Edit ${ed.name}`}
                        onClick={() => {
                          setEditingEditor(ed);
                          setEditorModalOpen(true);
                        }}
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>

                    {ed.notes ? (
                      <p className="line-clamp-2 rounded-sm bg-secondary/60 px-3 py-2 text-meta text-muted-foreground">
                        {ed.notes}
                      </p>
                    ) : null}

                    {/* Outstanding payable badge */}
                    <div className="flex items-center justify-between gap-2 rounded-sm border border-border px-3 py-2 text-meta">
                      <span className="text-muted-foreground">Outstanding payables</span>
                      {ed.outstandingByCurrency.length === 0 ? (
                        <span className="font-semibold text-green-700 dark:text-green-300">
                          Settled
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 font-bold text-foreground">
                          {ed.outstandingByCurrency.map((item) => (
                            <Money
                              key={item.currency}
                              amount={item.amount}
                              currency={item.currency}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Action row: tel / mailto / add payable */}
                    <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                      <div className="flex items-center gap-2">
                        {telHref ? (
                          <a
                            href={telHref}
                            aria-label={`Call ${ed.name}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Phone className="h-4 w-4" aria-hidden="true" />
                          </a>
                        ) : (
                          <span
                            aria-disabled="true"
                            title="No phone number saved"
                            className="inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full bg-secondary text-disabled opacity-50"
                          >
                            <Phone className="h-4 w-4" aria-hidden="true" />
                          </span>
                        )}

                        {mailHref ? (
                          <a
                            href={mailHref}
                            aria-label={`Email ${ed.name}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Mail className="h-4 w-4" aria-hidden="true" />
                          </a>
                        ) : (
                          <span
                            aria-disabled="true"
                            title="No email saved"
                            className="inline-flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-full bg-secondary text-disabled opacity-50"
                          >
                            <Mail className="h-4 w-4" aria-hidden="true" />
                          </span>
                        )}
                      </div>

                      <Button
                        variant="tinted"
                        size="sm"
                        onClick={() => openAddPayableForEditor(ed.id)}
                        className="min-h-[44px]"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Add payable</span>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* PAYABLES TAB */}
      {activeTab === 'payables' ? (
        <section aria-label="Editor payables" className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <FilterChips
              ariaLabel="Filter payables by status"
              options={[
                { value: 'all', label: 'All', count: payableCounts.all },
                {
                  value: 'pending',
                  label: EDITOR_PAYABLE_STATUS_META.pending.label,
                  count: payableCounts.pending,
                },
                {
                  value: 'partially_paid',
                  label: EDITOR_PAYABLE_STATUS_META.partially_paid.label,
                  count: payableCounts.partially_paid,
                },
                {
                  value: 'paid',
                  label: EDITOR_PAYABLE_STATUS_META.paid.label,
                  count: payableCounts.paid,
                },
                {
                  value: 'cancelled',
                  label: EDITOR_PAYABLE_STATUS_META.cancelled.label,
                  count: payableCounts.cancelled,
                },
              ]}
              value={payableStatusFilter}
              onChange={setPayableStatusFilter}
              activeTone="accent"
            />

            <select
              aria-label="Filter payables by editor"
              value={payableEditorFilter}
              onChange={(e) => setPayableEditorFilter(e.target.value)}
              className="h-11 rounded-full border border-input bg-card px-4 text-[13px] font-medium text-foreground shadow-card focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All editors</option>
              {editors.map((ed) => (
                <option key={ed.id} value={ed.id}>
                  {ed.name}
                </option>
              ))}
            </select>
          </div>

          {payablesQuery.isLoading ? (
            <CardListSkeleton rows={4} />
          ) : payablesQuery.error ? (
            <ErrorState
              title="Could not load editor payables"
              error={payablesQuery.error}
              onRetry={() => void payablesQuery.refetch()}
            />
          ) : filteredPayables.length === 0 ? (
            <EmptyState
              icon={Wallet}
              iconTint="amber"
              title="No editor payables found"
              description="Log an editor payable for delivered videos and record payouts directly into the Finance ledger."
              actionLabel="Create payable"
              onAction={() => openAddPayableForEditor(undefined)}
            />
          ) : (
            <ul className="space-y-3">
              {filteredPayables.map((payable) => {
                const isOpen =
                  payable.status === 'pending' || payable.status === 'partially_paid';
                const isOverdue =
                  isOpen && Boolean(payable.due_date) && payable.due_date! < todayKey;

                return (
                  <li key={payable.id}>
                    <Card className="space-y-3.5 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-[15px] font-bold text-foreground">
                              {payable.editorName}
                            </h2>
                            <StatusBadge domain="editor_payable" status={payable.status} />
                          </div>
                          <p className="text-body text-foreground">
                            {payable.description || 'Editing deliverable payout'}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted-foreground">
                            {payable.projectName ? (
                              <span className="inline-flex items-center gap-1">
                                <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                                {payable.projectName}
                              </span>
                            ) : null}
                            <span
                              className={cn(
                                'inline-flex items-center gap-1',
                                isOverdue && 'font-semibold text-pill-danger-text',
                              )}
                            >
                              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                              {isOverdue ? 'Overdue · ' : 'Due '}
                              {formatDueDate(payable.due_date)}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 text-left sm:text-right">
                          <p className="text-[18px] font-bold text-foreground">
                            <Money amount={payable.amount} currency={payable.currency} />
                          </p>
                          {isOpen ? (
                            <p className="text-[12px] text-muted-foreground tabular-nums">
                              Remaining:{' '}
                              <Money
                                amount={payable.remainingAmount}
                                currency={payable.currency}
                                className="font-semibold text-foreground"
                              />
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Allocation progress bar */}
                      {payable.status !== 'cancelled' ? (
                        <ProgressBar
                          value={payable.progressPercent}
                          label="Payout progress"
                          meta={`${payable.paidAmount} / ${payable.amount} ${payable.currency}`}
                          showPercent
                          size="sm"
                        />
                      ) : null}

                      {/* Actions — ZERO Delete button (cancel only!) */}
                      {isOpen ? (
                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setCancelTarget(payable)}
                            className="min-h-[44px] text-pill-danger-text"
                          >
                            <Ban className="h-4 w-4" aria-hidden="true" />
                            <span>Cancel payable</span>
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => setPayoutTarget(payable)}
                            className="min-h-[44px]"
                          >
                            <CreditCard className="h-4 w-4" aria-hidden="true" />
                            <span>Record payout</span>
                          </Button>
                        </div>
                      ) : null}
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Modals */}
      <EditorFormModal
        open={editorModalOpen}
        onClose={() => setEditorModalOpen(false)}
        organizationId={orgId}
        editingEditor={editingEditor}
      />

      <CreatePayableModal
        open={payableModalOpen}
        onClose={() => setPayableModalOpen(false)}
        organizationId={orgId}
        defaultCurrency={defaultCurrency}
        preselectedEditorId={payablePreselectEditorId}
        editors={editors}
        projects={projectsQuery.data ?? []}
        onAddEditor={() => {
          setPayableModalOpen(false);
          setEditingEditor(null);
          setEditorModalOpen(true);
        }}
      />

      <RecordPayoutModal
        payable={payoutTarget}
        onClose={() => setPayoutTarget(null)}
        organizationId={orgId}
        userId={userId}
        todayKey={todayKey}
        accounts={accountsQuery.data ?? []}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => {
          if (!cancelPayableMut.isPending) setCancelTarget(null);
        }}
        onConfirm={handleConfirmCancelPayable}
        title="Cancel this editor payable?"
        description="Financial payables are never deleted. Marking this payable cancelled preserves the audit record and removes the unpaid balance from Editor payments outstanding."
        confirmLabel="Cancel payable"
        tone="destructive"
        isLoading={cancelPayableMut.isPending}
      />
    </div>
  );
}
