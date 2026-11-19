import * as React from 'react';
import { Calendar, CheckCircle2, Flag, Info, Plus, Target } from 'lucide-react';

import {
  CardListSkeleton,
  EmptyState,
  ErrorState,
  FilterChips,
  Money,
  PageHeader,
  ProgressBar,
  StatusBadge,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import { useSession } from '@/hooks/use-session';
import {
  MONEY_GOAL_STATUS_META,
  MONEY_GOAL_STATUSES,
  MONEY_GOAL_TYPE_META,
  MONEY_GOAL_TYPES,
} from '@/schemas/enums';
import type { EnrichedMoneyGoal } from '@/services/money-goals.service';
import {
  useGoalFoundersLookup,
  useGoalLinkablePayments,
  useMoneyGoals,
} from '../hooks/use-money-goals';
import { GoalDetailModal } from '../components/goal-detail-modal';
import { GoalFormModal } from '../components/goal-form-modal';

function formatGoalDate(dateKey: string | null): string {
  if (!dateKey) return 'No deadline';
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
 * Money Goals & Targets (`/money-goals`) — Wave 3C (Epic 3C / MG-01).
 *
 * Financial-safety invariants:
 * - Pure BigInt string arithmetic (`sumDecimalStrings`, `subDecimalStrings`,
 *   `percentOfDecimalStrings`) — zero JS floating-point math.
 * - Progress strictly derives from `money_goal_contributions` ONLY (never raw
 *   income aggregates).
 * - Zero DELETE buttons on goals or contributions (status transitions only).
 */
export function MoneyGoalsPage() {
  const { user, organization } = useSession();
  const orgId = organization?.id;
  const userId = user?.id;
  const timeZone = organization?.timezone ?? 'Asia/Kolkata';
  const defaultCurrency = organization?.default_currency ?? 'INR';
  const { todayKey } = useDashboardDay(timeZone);

  const [statusFilter, setStatusFilter] = React.useState('active');
  const [typeFilter, setTypeFilter] = React.useState('all');

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingGoal, setEditingGoal] = React.useState<EnrichedMoneyGoal | null>(null);
  const [selectedGoalId, setSelectedGoalId] = React.useState<string | null>(null);

  const goalsQuery = useMoneyGoals(orgId);
  const foundersQuery = useGoalFoundersLookup(orgId);
  const linkablePaymentsQuery = useGoalLinkablePayments(orgId, Boolean(selectedGoalId));

  const allGoals = goalsQuery.data ?? [];

  const statusCounts = React.useMemo(() => {
    const counts: Record<string, number> = { all: allGoals.length };
    for (const s of MONEY_GOAL_STATUSES) counts[s] = 0;
    for (const g of allGoals) {
      counts[g.status] = (counts[g.status] ?? 0) + 1;
    }
    return counts;
  }, [allGoals]);

  const filteredGoals = React.useMemo(
    () =>
      allGoals.filter((g) => {
        if (statusFilter !== 'all' && g.status !== statusFilter) return false;
        if (typeFilter !== 'all' && g.goal_type !== typeFilter) return false;
        return true;
      }),
    [allGoals, statusFilter, typeFilter],
  );

  // Keep detail modal synced with live React Query cache after mutations
  const selectedGoal = React.useMemo(
    () => (selectedGoalId ? (allGoals.find((g) => g.id === selectedGoalId) ?? null) : null),
    [allGoals, selectedGoalId],
  );

  const openCreateModal = () => {
    setEditingGoal(null);
    setFormOpen(true);
  };

  const openEditModal = (goal: EnrichedMoneyGoal) => {
    setSelectedGoalId(null);
    setEditingGoal(goal);
    setFormOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Money Goals"
        subtitle="Revenue, savings, and reserve targets tracked via verified contributions."
        actions={
          <Button variant="primary" onClick={openCreateModal} className="min-h-[44px]">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New goal</span>
          </Button>
        }
      />

      {/* Explicit contributions-only honesty banner */}
      <div className="flex items-start gap-2.5 rounded-md border border-border/70 bg-secondary/60 p-3.5 text-[13px] text-muted-foreground dark:border-white/10">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
          aria-hidden="true"
        />
        <p>
          Goal progress is computed strictly from recorded{' '}
          <strong className="font-semibold text-foreground">contributions</strong> (which may
          optionally link a Finance payment record) and is never derived from raw monthly income.
        </p>
      </div>

      {/* Filters row */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <FilterChips
          ariaLabel="Filter goals by status"
          options={[
            { value: 'active', label: MONEY_GOAL_STATUS_META.active.label, count: statusCounts.active },
            {
              value: 'completed',
              label: MONEY_GOAL_STATUS_META.completed.label,
              count: statusCounts.completed,
            },
            { value: 'paused', label: MONEY_GOAL_STATUS_META.paused.label, count: statusCounts.paused },
            {
              value: 'cancelled',
              label: MONEY_GOAL_STATUS_META.cancelled.label,
              count: statusCounts.cancelled,
            },
            { value: 'all', label: 'All', count: statusCounts.all },
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
          activeTone="lime"
        />

        <select
          aria-label="Filter goals by type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-11 rounded-full border border-input bg-secondary/40 px-4 text-[13px] font-medium text-foreground shadow-card transition-colors focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="all">All goal types</option>
          {MONEY_GOAL_TYPES.map((t) => (
            <option key={t} value={t}>
              {MONEY_GOAL_TYPE_META[t].label}
            </option>
          ))}
        </select>
      </div>

      {/* Goals Grid */}
      {goalsQuery.isLoading ? (
        <CardListSkeleton rows={3} />
      ) : goalsQuery.error ? (
        <ErrorState
          title="Could not load money goals"
          error={goalsQuery.error}
          onRetry={() => void goalsQuery.refetch()}
        />
      ) : filteredGoals.length === 0 ? (
        <EmptyState
          icon={Target}
          iconTint="green"
          title={
            allGoals.length === 0
              ? 'No money goals set yet'
              : statusFilter !== 'all' || typeFilter !== 'all'
                ? 'No matching money goals'
                : 'No money goals set yet'
          }
          description={
            allGoals.length === 0
              ? 'Set your first revenue, savings, or company reserve goal and track contributions toward it.'
              : statusFilter !== 'all' || typeFilter !== 'all'
                ? 'Switch status or type filters to view other goals.'
                : 'Set your first revenue, savings, or company reserve goal and track contributions toward it.'
          }
          actionLabel="Create money goal"
          onAction={openCreateModal}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredGoals.map((goal) => (
            <Card
              key={goal.id}
              className="flex flex-col justify-between gap-4 transition-shadow hover:shadow-float"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <IconTile tint="green" size="md">
                    <Target className="h-5 w-5" aria-hidden="true" />
                  </IconTile>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="truncate text-[16px] font-bold text-foreground">
                        {goal.title}
                      </h2>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <StatusBadge domain="money_goal" status={goal.status} />
                      <StatusBadge domain="money_goal_type" status={goal.goal_type} />
                      {goal.target_date ? (
                        <span className="inline-flex items-center gap-1 text-[12px] text-muted-foreground">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          by {formatGoalDate(goal.target_date)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <span className="shrink-0 text-[18px] font-extrabold text-green-700 tabular-nums dark:text-green-300">
                  {goal.progressPercent}%
                </span>
              </div>

              {/* Reference Screen 4 progress block */}
              <div className="space-y-2">
                <ProgressBar
                  value={goal.progressPercent}
                  ariaLabel={`${goal.title} progress`}
                  size="md"
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px] tabular-nums">
                  <p className="font-semibold text-foreground">
                    <Money amount={goal.contributedAmount} currency={goal.currency} />{' '}
                    <span className="font-normal text-muted-foreground">
                      / <Money amount={goal.target_amount} currency={goal.currency} />
                    </span>
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    {goal.isTargetReached ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-green-700 dark:text-green-300">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Target reached
                      </span>
                    ) : (
                      <>
                        Remaining:{' '}
                        <Money
                          amount={goal.remainingAmount}
                          currency={goal.currency}
                          className="font-semibold text-foreground"
                        />
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* Milestone checkpoint preview */}
              {goal.milestones.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 rounded-sm bg-secondary/60 px-3 py-2 text-[12px]">
                  <Flag className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span className="font-medium text-muted-foreground">
                    Milestones {goal.reachedMilestonesCount}/{goal.milestones.length}:
                  </span>
                  {goal.milestones.slice(0, 3).map((ev) => (
                    <span
                      key={ev.milestone.id}
                      className={
                        ev.reached
                          ? 'rounded-full bg-green-100 px-2 py-0.5 font-semibold text-pill-success-text dark:bg-green-500/20'
                          : 'rounded-full bg-card px-2 py-0.5 text-muted-foreground'
                      }
                    >
                      {ev.milestone.title}
                    </span>
                  ))}
                  {goal.milestones.length > 3 ? (
                    <span className="text-faint">+{goal.milestones.length - 3} more</span>
                  ) : null}
                </div>
              ) : null}

              {/* Card footer actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <span className="min-w-0 truncate text-[12px] text-faint tabular-nums">
                  {goal.contributions.length}{' '}
                  {goal.contributions.length === 1 ? 'contribution' : 'contributions'}
                  {goal.ownerName ? ` · ${goal.ownerName}` : ''}
                </span>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditModal(goal)}
                    className="min-h-[44px]"
                  >
                    Edit
                  </Button>
                  <Button
                    variant="tinted"
                    size="sm"
                    onClick={() => setSelectedGoalId(goal.id)}
                    className="min-h-[44px]"
                  >
                    Manage & contribute
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <GoalFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        organizationId={orgId}
        organizationName={organization?.name}
        defaultCurrency={defaultCurrency}
        todayKey={todayKey}
        editingGoal={editingGoal}
        founders={foundersQuery.data ?? []}
      />

      {/* Goal Detail, Contributions & Milestones Modal */}
      <GoalDetailModal
        goal={selectedGoal}
        onClose={() => setSelectedGoalId(null)}
        organizationId={orgId}
        organizationName={organization?.name}
        userId={userId}
        todayKey={todayKey}
        linkablePayments={linkablePaymentsQuery.data ?? []}
        onEditGoal={openEditModal}
      />
    </div>
  );
}
