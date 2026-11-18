import * as React from 'react';
import {
  AlertTriangle,
  Calendar,
  GripVertical,
  Link2,
  Sparkles,
} from 'lucide-react';

import { PriorityPill, StatusBadge } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  AI_PRIORITY_LEVEL_META,
  ESCALATION_STATE_META,
  TASK_STATUSES,
  TASK_STATUS_META,
  type TaskStatus,
} from '@/schemas/enums';
import {
  KANBAN_COLUMNS,
  formatTaskDueLabel,
  getTaskBucket,
  type EnrichedTask,
  type KanbanColumnSpec,
  type OrgDayBoundaries,
} from '@/features/tasks/utils/task-helpers';
import { FounderAvatars } from './founder-avatars';

export interface TaskBoardViewProps {
  items: readonly EnrichedTask[];
  boundaries: OrgDayBoundaries;
  selectedTaskId: string | null;
  disabled?: boolean;
  onSelectTask: (taskId: string) => void;
  onMoveTask: (task: EnrichedTask, nextStatus: TaskStatus) => void;
}

export function TaskBoardView({
  items,
  boundaries,
  selectedTaskId,
  disabled = false,
  onSelectTask,
  onMoveTask,
}: TaskBoardViewProps) {
  const [draggedTaskId, setDraggedTaskId] = React.useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = React.useState<KanbanColumnSpec['id'] | null>(null);

  const itemsById = React.useMemo(() => {
    const map = new Map<string, EnrichedTask>();
    for (const item of items) {
      map.set(item.task.id, item);
    }
    return map;
  }, [items]);

  const handleDropOnColumn = (column: KanbanColumnSpec, e: React.DragEvent) => {
    e.preventDefault();
    setDragOverColumn(null);
    if (disabled) return;

    const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);
    if (!id) return;

    const found = itemsById.get(id);
    if (!found) return;
    if (column.statuses.includes(found.task.status as TaskStatus)) return;

    onMoveTask(found, column.dropStatus);
  };

  return (
    <div className="overflow-x-auto pb-2">
      <div
        aria-label="Task Kanban board"
        className="flex gap-4"
      >
      {KANBAN_COLUMNS.map((column) => {
        const columnItems = items.filter((item) =>
          column.statuses.includes(item.task.status as TaskStatus),
        );
        const isDropActive = dragOverColumn === column.id;

        return (
          <section
            key={column.id}
            aria-label={`${column.label} column`}
            onDragOver={(e) => {
              if (disabled) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dragOverColumn !== column.id) setDragOverColumn(column.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setDragOverColumn((prev) => (prev === column.id ? null : prev));
              }
            }}
            onDrop={(e) => handleDropOnColumn(column, e)}
            className={cn(
              'flex min-h-[420px] min-w-[268px] flex-1 flex-col rounded-md bg-secondary/55 p-3 transition-colors duration-150',
              'dark:bg-secondary/40',
              isDropActive && 'ring-2 ring-ring bg-accent/40',
            )}
          >
            {/* Column Header */}
            <header className="mb-3 flex items-center justify-between gap-2 px-1">
              <h2 className="text-[14px] font-bold text-foreground">{column.label}</h2>
              <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-card px-2 text-[12px] font-semibold text-muted-foreground tabular-nums shadow-card">
                {columnItems.length}
              </span>
            </header>

            {/* Column Cards */}
            <div className="flex flex-1 flex-col gap-2.5">
              {columnItems.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-sm border border-dashed border-border p-4 text-center text-[12px] text-faint">
                  Drop a task here
                </div>
              ) : (
                columnItems.map((item) => {
                  const { task, assignees, clientName, blockedByCount, evaluation } = item;
                  const isCompleted = task.status === 'completed';
                  const isOverdue = getTaskBucket(task, boundaries) === 'overdue';
                  const dueLabel = formatTaskDueLabel(task.due_at, boundaries);
                  const isSelected = selectedTaskId === task.id;
                  const isBeingDragged = draggedTaskId === task.id;

                  return (
                    <article
                      key={task.id}
                      draggable={!disabled}
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDragOverColumn(null);
                      }}
                      className={cn(
                        'rounded-md bg-card p-3 shadow-card transition-all duration-150 ease-brand hover:shadow-float dark:border dark:border-border',
                        isSelected && 'ring-2 ring-ring',
                        isBeingDragged && 'opacity-50',
                        !disabled && 'cursor-grab active:cursor-grabbing',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectTask(task.id)}
                          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
                        >
                          <p
                            className={cn(
                              'text-[14px] font-semibold leading-snug text-foreground line-clamp-2',
                              isCompleted && 'line-through text-muted-foreground',
                            )}
                          >
                            {task.title}
                          </p>
                          {clientName ? (
                            <p className="mt-0.5 text-[12px] text-muted-foreground truncate">
                              Client: {clientName}
                            </p>
                          ) : null}
                        </button>
                        <GripVertical
                          className="mt-0.5 h-4 w-4 shrink-0 text-faint"
                          aria-hidden="true"
                        />
                      </div>

                      {/* Badges */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <PriorityPill priority={task.priority} />
                        {!isCompleted &&
                        (evaluation.level === 'P0' || evaluation.level === 'P1') ? (
                          <Badge
                            variant={AI_PRIORITY_LEVEL_META[evaluation.level].tone}
                            className="gap-1"
                          >
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span className="tabular-nums">{evaluation.level}</span>
                          </Badge>
                        ) : null}
                        {!isCompleted &&
                        (evaluation.escalationState === 'at_risk' ||
                          evaluation.escalationState === 'escalated') ? (
                          <Badge
                            variant={ESCALATION_STATE_META[evaluation.escalationState].tone}
                            className="gap-1"
                          >
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            <span>{ESCALATION_STATE_META[evaluation.escalationState].label}</span>
                          </Badge>
                        ) : null}
                        {column.id === 'blocked_waiting' ? (
                          <StatusBadge domain="task" status={task.status} />
                        ) : null}
                      </div>

                      {/* Meta & avatars */}
                      <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px]">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          {dueLabel ? (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 tabular-nums',
                                isOverdue
                                  ? 'font-semibold text-red-600 dark:text-pill-danger-text'
                                  : 'text-faint',
                              )}
                            >
                              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{dueLabel}</span>
                            </span>
                          ) : null}

                          {blockedByCount > 0 ? (
                            <span className="inline-flex items-center gap-1 text-pill-warn-text font-medium">
                              <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{blockedByCount}</span>
                            </span>
                          ) : null}
                        </div>

                        <FounderAvatars members={assignees} size="xs" />
                      </div>

                      {/* Accessible Move-to dropdown (keyboard & screen-reader friendly) */}
                      <div className="mt-2.5 border-t border-border pt-2">
                        <label htmlFor={`move-task-${task.id}`} className="sr-only">
                          Move &ldquo;{task.title}&rdquo; to status
                        </label>
                        <select
                          id={`move-task-${task.id}`}
                          value={task.status}
                          disabled={disabled}
                          onChange={(e) => onMoveTask(item, e.target.value as TaskStatus)}
                          className="min-h-[44px] w-full rounded-xs border border-input bg-secondary/40 px-2.5 text-[12px] font-medium text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                        >
                          {TASK_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              Move to: {TASK_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
      </div>
    </div>
  );
}
