import { Calendar, Check } from 'lucide-react';
import type { BadgeProps } from '@/components/ui/badge';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { initialsOf } from '@/lib/format';
import {
  capitalizeLabel,
  formatInstantMeta,
  isTaskOverdue,
  type DashboardDay,
  type TaskAssigneeView,
  type TaskRow,
} from '@/hooks/use-tasks-shared';
import { PriorityPill } from './priority-pill';

/**
 * TaskRow — tasks.md §4: 44px circle checkbox · title (body 600, struck
 * through + muted once completed) · meta line (calendar icon + org-timezone
 * due label, RED when overdue, then type + assignees) · trailing status chip
 * (Blocked amber / Waiting neutral / Inbox neutral) and PriorityPill.
 * Tapping the row opens the detail (sheet on mobile, right panel on desktop).
 */

/** §2.5 status chip for non todo/in_progress statuses. */
function statusChip(status: string): { variant: NonNullable<BadgeProps['variant']>; label: string } | null {
  switch (status) {
    case 'blocked':
      return { variant: 'warn', label: 'Blocked' };
    case 'waiting':
      return { variant: 'muted', label: 'Waiting' };
    case 'inbox':
      return { variant: 'muted', label: 'Inbox' };
    case 'cancelled':
      return { variant: 'danger', label: 'Cancelled' };
    default:
      return null; // todo / in_progress / completed rows carry no chip
  }
}

export interface TaskRowProps {
  task: TaskRow;
  assignees: TaskAssigneeView[];
  day: DashboardDay;
  selected?: boolean;
  onSelect: (taskId: string) => void;
  /** Omitted on read-only surfaces; the checkbox disappears without it. */
  onToggleComplete?: (task: TaskRow) => void;
  toggling?: boolean;
}

export function TaskRow({
  task,
  assignees,
  day,
  selected = false,
  onSelect,
  onToggleComplete,
  toggling = false,
}: TaskRowProps) {
  const completed = task.status === 'completed';
  const todayStartMs = Date.parse(day.todayStartIso);
  const overdue = isTaskOverdue(task, todayStartMs);
  const dueLabel = task.due_at === null ? 'No due date' : formatInstantMeta(task.due_at, day);
  const chip = statusChip(task.status);
  const assigneeLabel = assignees
    .map((assignee) => {
      const source = assignee.fullName?.trim() || assignee.email?.split('@')[0] || '';
      return source.split(/\s+/)[0] ?? '';
    })
    .filter((name) => name.length > 0)
    .slice(0, 2)
    .join(', ');

  return (
    <li>
      <div
        className={cn(
          'flex items-center gap-1 rounded-md p-3 transition-shadow duration-150',
          selected
            ? 'bg-accent ring-1 ring-inset ring-ring'
            : 'bg-card shadow-card hover:shadow-float',
        )}
      >
        {onToggleComplete !== undefined && (
          <button
            type="button"
            role="checkbox"
            aria-checked={completed}
            aria-label={completed ? `Mark "${task.title}" not complete` : `Mark "${task.title}" complete`}
            disabled={toggling}
            onClick={() => onToggleComplete(task)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors duration-150',
                completed
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-faint hover:border-ring',
              )}
            >
              {completed && <Check className="h-3.5 w-3.5" />}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelect(task.id)}
          aria-current={selected ? 'true' : undefined}
          className="flex min-h-[44px] min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-sm text-left pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            className={cn(
              'truncate text-body font-semibold',
              completed ? 'text-faint line-through' : 'text-foreground',
            )}
          >
            {task.title}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-meta">
            <span
              className={cn(
                'flex min-w-0 items-center gap-1',
                overdue ? 'font-medium text-pill-danger-text' : 'text-faint',
              )}
            >
              <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{dueLabel}</span>
            </span>
            {task.task_type.trim().length > 0 && !completed && (
              <span className="hidden shrink-0 text-faint sm:inline">
                · {capitalizeLabel(task.task_type.trim())}
              </span>
            )}
            {assigneeLabel.length > 0 && !completed && (
              <span className="hidden shrink-0 truncate text-faint sm:inline">· {assigneeLabel}</span>
            )}
          </span>
        </button>

        <span className="flex shrink-0 items-center gap-1.5">
          {chip !== null && !completed && <Badge variant={chip.variant}>{chip.label}</Badge>}
          <PriorityPill priority={task.priority} />
        </span>
      </div>
    </li>
  );
}

/** §7 loading pattern — skeleton matching TaskRow's anatomy (no spinners). */
export function TaskRowSkeleton({ withCheckbox = true }: { withCheckbox?: boolean }) {
  return (
    <li className="flex items-center gap-3 rounded-md bg-card p-3 shadow-card" aria-hidden="true">
      {withCheckbox && <Skeleton className="h-6 w-6 rounded-full" />}
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
      <Skeleton className="h-5 w-16 rounded-full" />
    </li>
  );
}

/** Compact initials stack for board cards. */
export function AssigneeInitials({ assignees }: { assignees: TaskAssigneeView[] }) {
  if (assignees.length === 0) return null;
  return (
    <span className="flex -space-x-1.5" aria-label={`${assignees.length} assignee(s)`}>
      {assignees.slice(0, 3).map((assignee) => (
        <span
          key={assignee.userId}
          aria-hidden="true"
          className="flex h-6 w-6 items-center justify-center rounded-full bg-green-900 text-[10px] font-bold text-white ring-2 ring-card"
        >
          {initialsOf(assignee.fullName, assignee.email)}
        </span>
      ))}
    </span>
  );
}
