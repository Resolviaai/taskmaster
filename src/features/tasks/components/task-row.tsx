import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  GitBranch,
  Link2,
  Sparkles,
  UserX,
} from 'lucide-react';

import { PriorityPill, StatusBadge } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  AI_PRIORITY_LEVEL_META,
  ESCALATION_STATE_META,
  type TaskStatus,
} from '@/schemas/enums';
import {
  formatEstimatedMinutes,
  formatTaskDueLabel,
  getTaskBucket,
  type EnrichedTask,
  type OrgDayBoundaries,
} from '@/features/tasks/utils/task-helpers';
import { FounderAvatars } from './founder-avatars';

export interface TaskRowProps {
  item: EnrichedTask;
  boundaries: OrgDayBoundaries;
  selected?: boolean;
  disabled?: boolean;
  onSelect: (taskId: string) => void;
  onToggleComplete: (taskId: string, previousStatus: TaskStatus, completed: boolean) => void;
}

/**
 * Reference Screen 2 task row card:
 * - White radius-md card with shadow-card
 * - 44×44 circular checkbox target (optimistic toggle)
 * - Bold title + client/context subtitle + calendar due date (red when overdue)
 * - Trailing PriorityPill + AI P0–P4 & escalation indicator + founder avatars
 */
export function TaskRow({
  item,
  boundaries,
  selected = false,
  disabled = false,
  onSelect,
  onToggleComplete,
}: TaskRowProps) {
  const {
    task,
    assignees,
    clientName,
    projectName,
    blockedByCount,
    subtaskCount,
    completedSubtaskCount,
    unavailableEntries,
    evaluation,
  } = item;

  const isCompleted = task.status === 'completed';
  const bucket = getTaskBucket(task, boundaries);
  const isOverdue = bucket === 'overdue';
  const dueLabel = formatTaskDueLabel(task.due_at, boundaries);
  const durationLabel = formatEstimatedMinutes(task.estimated_minutes);

  const showStatusChip =
    task.status === 'blocked' ||
    task.status === 'waiting' ||
    task.status === 'inbox' ||
    task.status === 'cancelled';

  const showEscalationChip =
    !isCompleted &&
    task.status !== 'cancelled' &&
    (evaluation.escalationState === 'at_risk' || evaluation.escalationState === 'escalated');

  const showAiChip =
    !isCompleted &&
    task.status !== 'cancelled' &&
    (evaluation.level === 'P0' ||
      evaluation.level === 'P1' ||
      evaluation.suggestedDbPriority !== task.priority);

  const subtitleParts: string[] = [];
  if (clientName) subtitleParts.push(`Client: ${clientName}`);
  if (projectName) subtitleParts.push(projectName);
  if (subtitleParts.length === 0 && task.description) {
    subtitleParts.push(task.description);
  }
  const subtitle = subtitleParts.join(' · ');

  return (
    <div
      className={cn(
        'group relative flex items-start gap-2 rounded-md border border-border/70 bg-card p-3.5 shadow-card transition-all duration-150 ease-brand',
        'hover:border-border hover:shadow-float',
        'dark:border-white/10 dark:hover:border-white/20',
        selected && 'ring-2 ring-ring border-primary/50 bg-accent/40',
        isCompleted && 'opacity-75',
      )}
    >
      {/* 44×44 circular completion checkbox */}
      <button
        type="button"
        role="checkbox"
        aria-checked={isCompleted}
        aria-label={isCompleted ? `Mark "${task.title}" as to do` : `Mark "${task.title}" complete`}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          onToggleComplete(task.id, task.status as TaskStatus, !isCompleted);
        }}
        className={cn(
          'inline-flex h-11 w-11 -ml-2 -mt-1.5 shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-95',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
          'disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <span
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors duration-150',
            isCompleted
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-muted-foreground/75 bg-transparent group-hover:border-primary',
          )}
        >
          {isCompleted ? <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" /> : null}
        </span>
      </button>

      {/* Main clickable body */}
      <button
        type="button"
        onClick={() => onSelect(task.id)}
        className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card rounded-xs"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <p
            className={cn(
              'text-[15px] font-semibold leading-snug text-foreground line-clamp-2',
              isCompleted && 'line-through text-muted-foreground',
            )}
          >
            {task.title}
          </p>

          {subtitle ? (
            <p className="text-meta text-muted-foreground line-clamp-1">{subtitle}</p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[12px] text-muted-foreground">
            {dueLabel ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1 font-mono font-medium tabular-nums',
                  isOverdue ? 'text-pill-danger-text font-semibold' : 'text-faint',
                )}
              >
                <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{dueLabel}</span>
              </span>
            ) : null}

            {durationLabel ? (
              <span className="inline-flex items-center gap-1 font-mono text-faint tabular-nums">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{durationLabel}</span>
              </span>
            ) : null}

            {subtaskCount > 0 ? (
              <span className="inline-flex items-center gap-1 text-faint tabular-nums">
                <GitBranch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {completedSubtaskCount}/{subtaskCount}
                </span>
              </span>
            ) : null}

            {blockedByCount > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-pill-warn-text">
                <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Blocked by {blockedByCount} {blockedByCount === 1 ? 'task' : 'tasks'}
                </span>
              </span>
            ) : null}

            {unavailableEntries.length > 0 && !isCompleted ? (
              <span
                className="inline-flex items-center gap-1 font-medium text-pill-warn-text"
                title="Assigned founder has scheduled unavailability before due date"
              >
                <UserX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Assignee away</span>
              </span>
            ) : null}
          </div>

          {/* Inline secondary chips for status / AI / escalation */}
          {showStatusChip || showEscalationChip || showAiChip ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {showStatusChip ? (
                <StatusBadge domain="task" status={task.status} />
              ) : null}

              {showAiChip ? (
                <Badge
                  variant={AI_PRIORITY_LEVEL_META[evaluation.level].tone}
                  className="gap-1"
                  title={evaluation.summary}
                >
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    AI {evaluation.level} ({evaluation.score})
                  </span>
                </Badge>
              ) : null}

              {showEscalationChip ? (
                <Badge
                  variant={ESCALATION_STATE_META[evaluation.escalationState].tone}
                  className="gap-1"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{ESCALATION_STATE_META[evaluation.escalationState].label}</span>
                </Badge>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Trailing priority pill + founder avatars */}
        <div className="flex shrink-0 flex-col items-end justify-between gap-2 self-stretch">
          <PriorityPill priority={task.priority} />
          <FounderAvatars members={assignees} size="xs" />
        </div>
      </button>
    </div>
  );
}
