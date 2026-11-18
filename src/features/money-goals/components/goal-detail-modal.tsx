import * as React from 'react';
import {
  CheckCircle2,
  Circle,
  Flag,
  Link2,
  Plus,
  Sparkles,
  Target,
} from 'lucide-react';

import {
  ModalSheet,
  Money,
  ProgressBar,
  StatusBadge,
  useToast,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { normalizeSupabaseError } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  MONEY_GOAL_STATUS_META,
  MONEY_GOAL_STATUSES,
  type MoneyGoalStatus,
} from '@/schemas/enums';
import type { EnrichedMoneyGoal, GoalLinkablePayment } from '@/services/money-goals.service';
import {
  useAddGoalContribution,
  useCreateGoalMilestone,
  useToggleGoalMilestone,
  useUpdateMoneyGoalStatus,
} from '../hooks/use-money-goals';

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

function formatGoalDate(dateKey: string | null | undefined): string {
  if (!dateKey) return '—';
  const instant = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(instant.getTime())) return dateKey;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(instant);
}

export interface GoalDetailModalProps {
  goal: EnrichedMoneyGoal | null;
  onClose: () => void;
  organizationId: string | undefined;
  organizationName?: string;
  userId: string | undefined;
  todayKey: string;
  linkablePayments: GoalLinkablePayment[];
  onEditGoal: (goal: EnrichedMoneyGoal) => void;
}

export function GoalDetailModal({
  goal,
  onClose,
  organizationId,
  organizationName,
  userId,
  todayKey,
  linkablePayments,
  onEditGoal,
}: GoalDetailModalProps) {
  const toast = useToast();
  const addContribMut = useAddGoalContribution(organizationId, userId);
  const createMilestoneMut = useCreateGoalMilestone(organizationId);
  const toggleMilestoneMut = useToggleGoalMilestone(organizationId);
  const updateStatusMut = useUpdateMoneyGoalStatus(organizationId);

  // Add contribution state
  const [contribAmount, setContribAmount] = React.useState('');
  const [contribDate, setContribDate] = React.useState(todayKey);
  const [contribPaymentId, setContribPaymentId] = React.useState('');
  const [contribNotes, setContribNotes] = React.useState('');
  const [contribErr, setContribErr] = React.useState<string | null>(null);

  // Add milestone state
  const [msTitle, setMsTitle] = React.useState('');
  const [msAmount, setMsAmount] = React.useState('');
  const [msDate, setMsDate] = React.useState('');
  const [msErr, setMsErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!goal) return;
    setContribAmount('');
    setContribDate(todayKey);
    setContribPaymentId('');
    setContribNotes('');
    setContribErr(null);
    setMsTitle('');
    setMsAmount('');
    setMsDate('');
    setMsErr(null);
  }, [goal?.id, todayKey]);

  if (!goal) return null;

  const handlePaymentSelect = (paymentId: string) => {
    setContribPaymentId(paymentId);
    const chosen = linkablePayments.find((p) => p.id === paymentId);
    if (chosen && !contribAmount.trim()) {
      setContribAmount(chosen.amount);
      setContribDate(chosen.payment_date);
    }
  };

  const handleAddContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    setContribErr(null);
    try {
      await addContribMut.mutateAsync({
        goal_id: goal.id,
        amount: contribAmount,
        currency: goal.currency,
        contribution_date: contribDate,
        payment_id: contribPaymentId || null,
        notes: contribNotes || null,
      });
      toast.success('Contribution recorded and goal progress updated.');
      setContribAmount('');
      setContribPaymentId('');
      setContribNotes('');
    } catch (err) {
      setContribErr(normalizeSupabaseError(err).message);
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsErr(null);
    try {
      await createMilestoneMut.mutateAsync({
        goal_id: goal.id,
        title: msTitle,
        target_amount: msAmount || null,
        target_date: msDate || null,
      });
      toast.success('Milestone added.');
      setMsTitle('');
      setMsAmount('');
      setMsDate('');
    } catch (err) {
      setMsErr(normalizeSupabaseError(err).message);
    }
  };

  const handleStatusTransition = async (nextStatus: MoneyGoalStatus) => {
    try {
      await updateStatusMut.mutateAsync({ goalId: goal.id, status: nextStatus });
      toast.success(`Goal marked ${MONEY_GOAL_STATUS_META[nextStatus].label.toLowerCase()}.`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  return (
    <ModalSheet
      open={Boolean(goal)}
      onClose={onClose}
      title={goal.title}
      description={
        goal.target_date
          ? `Target date: ${formatGoalDate(goal.target_date)}${goal.ownerName ? ` · Owner: ${goal.ownerName}` : ''}`
          : goal.ownerName
            ? `Owner: ${goal.ownerName}`
            : `${organizationName ?? 'Workspace'} shared money goal`
      }
      size="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="secondary"
            onClick={() => onEditGoal(goal)}
            className="min-h-[44px]"
          >
            Edit goal details
          </Button>
          <Button variant="secondary" onClick={onClose} className="min-h-[44px]">
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Hero progress summary */}
        <div className="space-y-3 rounded-md bg-secondary p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge domain="money_goal" status={goal.status} />
              <StatusBadge domain="money_goal_type" status={goal.goal_type} />
            </div>

            {/* Status transitions — ZERO delete button! */}
            <div className="flex items-center gap-2">
              <label htmlFor="goal-status-select" className="text-[12px] text-muted-foreground">
                Status:
              </label>
              <select
                id="goal-status-select"
                value={goal.status}
                disabled={updateStatusMut.isPending}
                onChange={(e) => void handleStatusTransition(e.target.value as MoneyGoalStatus)}
                className="min-h-[44px] rounded-full border border-input bg-card px-3.5 text-[13px] font-semibold text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {MONEY_GOAL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {MONEY_GOAL_STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
            <div>
              <p className="text-[12px] font-semibold text-muted-foreground">Contributed</p>
              <p className="mt-0.5 text-[16px] font-bold text-green-700 dark:text-green-300">
                <Money amount={goal.contributedAmount} currency={goal.currency} />
              </p>
            </div>
            <div>
              <p className="text-[12px] font-semibold text-muted-foreground">Target</p>
              <p className="mt-0.5 text-[16px] font-bold text-foreground">
                <Money amount={goal.target_amount} currency={goal.currency} />
              </p>
            </div>
            <div>
              <p className="text-[12px] font-semibold text-muted-foreground">Remaining</p>
              <p className="mt-0.5 text-[16px] font-bold text-foreground">
                <Money amount={goal.remainingAmount} currency={goal.currency} />
              </p>
            </div>
          </div>

          <ProgressBar
            value={goal.progressPercent}
            label="Contribution progress"
            showPercent
            size="md"
          />

          {goal.description ? (
            <p className="text-meta text-muted-foreground">{goal.description}</p>
          ) : null}
        </div>

        {/* Add Contribution Form */}
        {goal.status !== 'cancelled' ? (
          <Card className="border border-border bg-card p-4 shadow-none">
            <form onSubmit={handleAddContribution} className="space-y-3">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-green-700 dark:text-green-300" aria-hidden="true" />
                <h3 className="text-[14px] font-bold text-foreground">Add contribution</h3>
              </div>

              {contribErr ? (
                <p role="alert" className="text-[12px] text-pill-danger-text">
                  {contribErr}
                </p>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="mc-amount" className="mb-1 block text-[12px] font-semibold">
                    Amount ({goal.currency}) *
                  </label>
                  <Input
                    id="mc-amount"
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="100000"
                    value={contribAmount}
                    onChange={(e) => setContribAmount(e.target.value.replace(/,/g, ''))}
                    className="tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="mc-date" className="mb-1 block text-[12px] font-semibold">
                    Contribution date *
                  </label>
                  <Input
                    id="mc-date"
                    type="date"
                    required
                    value={contribDate}
                    onChange={(e) => setContribDate(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mc-payment" className="mb-1 block text-[12px] font-semibold">
                  Link completed Finance payment (optional)
                </label>
                <select
                  id="mc-payment"
                  value={contribPaymentId}
                  onChange={(e) => handlePaymentSelect(e.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="">Standalone contribution (unlinked)</option>
                  {linkablePayments.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.payment_date} · {p.currency} {p.amount}
                      {p.description ? ` — ${p.description}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  aria-label="Contribution notes"
                  placeholder="Optional note (e.g. Nov client retainer allocation)"
                  value={contribNotes}
                  onChange={(e) => setContribNotes(e.target.value)}
                />
                <Button
                  type="submit"
                  disabled={addContribMut.isPending}
                  className="min-h-[48px] shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{addContribMut.isPending ? 'Adding…' : 'Add'}</span>
                </Button>
              </div>
            </form>
          </Card>
        ) : null}

        {/* Milestones Section */}
        <section aria-label="Goal milestones" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-foreground">
              <Flag className="h-4 w-4 text-green-700 dark:text-green-300" aria-hidden="true" />
              <span>
                Milestones ({goal.reachedMilestonesCount}/{goal.milestones.length})
              </span>
            </h3>
          </div>

          {goal.milestones.length > 0 ? (
            <ul className="divide-y divide-border rounded-sm border border-border">
              {goal.milestones.map((ev) => {
                const m = ev.milestone;
                return (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        aria-label={
                          ev.manuallyCompleted
                            ? `Unmark ${m.title} completed`
                            : `Mark ${m.title} completed`
                        }
                        disabled={toggleMilestoneMut.isPending}
                        onClick={() =>
                          void toggleMilestoneMut.mutateAsync({
                            milestoneId: m.id,
                            completed: !ev.manuallyCompleted,
                          })
                        }
                        className="inline-flex h-11 w-11 -ml-2 shrink-0 items-center justify-center rounded-full text-green-600 transition-colors hover:bg-secondary dark:text-green-300"
                      >
                        {ev.reached ? (
                          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <Circle className="h-5 w-5 text-faint" aria-hidden="true" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <p
                          className={cn(
                            'truncate text-[14px] font-semibold text-foreground',
                            ev.reached && 'text-green-700 dark:text-green-300',
                          )}
                        >
                          {m.title}
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {m.target_amount ? (
                            <Money amount={m.target_amount} currency={goal.currency} />
                          ) : (
                            'Checkpoint'
                          )}
                          {m.target_date ? ` · By ${formatGoalDate(m.target_date)}` : ''}
                          {ev.autoReached && !ev.manuallyCompleted ? ' · Auto-reached' : ''}
                        </p>
                      </div>
                    </div>

                    {ev.reached ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-semibold text-pill-success-text dark:bg-green-500/20">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Reached
                      </span>
                    ) : (
                      <span className="shrink-0 text-[12px] font-semibold text-muted-foreground tabular-nums">
                        {ev.progressPercent}%
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-meta text-muted-foreground">
              No milestones yet. Add checkpoints (e.g. 25%, 50%, ₹10L) to track intermediate wins.
            </p>
          )}

          {/* Add milestone inline form */}
          <form
            onSubmit={handleAddMilestone}
            className="grid grid-cols-1 gap-2 rounded-sm border border-border bg-secondary/40 p-3 sm:grid-cols-12"
          >
            {msErr ? (
              <p role="alert" className="text-[12px] text-pill-danger-text sm:col-span-12">
                {msErr}
              </p>
            ) : null}
            <div className="sm:col-span-5">
              <Input
                aria-label="Milestone title"
                required
                placeholder="Milestone title (e.g. First ₹10L)"
                value={msTitle}
                onChange={(e) => setMsTitle(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                aria-label="Milestone target amount"
                type="text"
                inputMode="decimal"
                placeholder={`Amount (${goal.currency})`}
                value={msAmount}
                onChange={(e) => setMsAmount(e.target.value.replace(/,/g, ''))}
                className="tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                aria-label="Milestone target date"
                type="date"
                value={msDate}
                onChange={(e) => setMsDate(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                variant="secondary"
                disabled={createMilestoneMut.isPending}
                className="min-h-[48px] w-full"
              >
                Add
              </Button>
            </div>
          </form>
        </section>

        {/* Contributions History */}
        <section aria-label="Contributions history" className="space-y-2.5">
          <h3 className="text-[15px] font-bold text-foreground">
            Contributions ({goal.contributions.length})
          </h3>
          {goal.contributions.length === 0 ? (
            <p className="text-meta text-muted-foreground">
              No contributions recorded yet. Add your first contribution above.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-sm border border-border">
              {goal.contributions.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-3 text-meta"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">
                      {formatGoalDate(c.contribution_date)}
                    </p>
                    {c.notes ? (
                      <p className="truncate text-muted-foreground">{c.notes}</p>
                    ) : null}
                    {c.payment_id ? (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-green-700 dark:text-green-300">
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        <span>
                          Linked payment
                          {c.paymentDescription ? `: ${c.paymentDescription}` : ''}
                        </span>
                      </p>
                    ) : null}
                  </div>
                  <Money
                    amount={c.amount}
                    currency={c.currency}
                    sign="positive"
                    alignRight
                    className="shrink-0 text-[15px] font-bold"
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ModalSheet>
  );
}
