import { Check, MoreVertical } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import {
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  formatInstantMeta,
  isTaskOverdue,
  type DashboardDay,
  type TaskAssigneeView,
  type TaskRow,
} from '@/hooks/use-tasks-shared';
import { PriorityPill } from './priority-pill';
import { AssigneeInitials } from './task-row';

/**
 * Kanban board (desktop ≥1024 — tasks.md §3/§9.4, included in v1 by owner
 * decision 2026-11-16). Columns: Inbox · To do · In progress · Blocked/Waiting
 * (both statuses; each card keeps a sub-label chip with its exact status) ·
 * Done (completed, completed_at desc).
 *
 * Drag & drop is native HTML5 (card draggable → column drop). Because pointer
 * drag never works on touch input, every card also carries a status menu
 * (§13 accessible fallback) that performs the same mutation — DnD alone is
 * never the only way to move a task.
 */

export interface BoardColumnDef {
  id: string;
  title: string;
  /** Statuses the column holds; a drop assigns the first (columns are ordered). */
  statuses: string[];
  rows: TaskRow[];
}

export interface TaskBoardProps {
  columns: BoardColumnDef[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  day: DashboardDay;
  assigneesByTask: Map<string, TaskAssigneeView[]>;
  selectedTaskId: string | null;
  onSelect: (taskId: string) => void;
  onMoveTask: (taskId: string, status: string) => void;
  moving: boolean;
}

function BoardCard({
  task,
  day,
  assignees,
  selected,
  onSelect,
  onMoveTask,
  showStatusChip,
}: {
  task: TaskRow;
  day: DashboardDay;
  assignees: TaskAssigneeView[];
  selected: boolean;
  onSelect: (taskId: string) => void;
  onMoveTask: (taskId: string, status: string) => void;
  showStatusChip: boolean;
}) {
  const overdue = isTaskOverdue(task, Date.parse(day.todayStartIso));
  const dueLabel = task.due_at === null ? 'No due date' : formatInstantMeta(task.due_at, day);

  return (
    <div
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', task.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      className={cn(
        'rounded-md bg-card p-3 shadow-card transition-shadow hover:shadow-float',
        selected && 'ring-1 ring-inset ring-ring',
      )}
    >
      <div className="flex items-start gap-1">
        <button
          type="button"
          onClick={() => onSelect(task.id)}
          aria-current={selected ? 'true' : undefined}
          className="flex min-h-[44px] min-w-0 flex-1 flex-col items-start gap-1.5 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="line-clamp-2 text-body font-semibold text-foreground">{task.title}</span>
          <span
            className={cn(
              'flex items-center gap-1 text-meta',
              overdue ? 'font-medium text-pill-danger-text' : 'text-faint',
            )}
          >
            {dueLabel}
          </span>
          <span className="flex w-full items-center justify-between gap-2">
            <PriorityPill priority={task.priority} />
            <AssigneeInitials assignees={assignees} />
          </span>
          {showStatusChip && task.status !== 'in_progress' && (
            <Badge variant={task.status === 'blocked' ? 'warn' : 'muted'}>
              {TASK_STATUS_LABELS[task.status] ?? task.status}
            </Badge>
          )}
        </button>

        {/* Accessible move control — same mutation as dragging (§13). */}
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Move "${task.title}" to another status`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-faint transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreVertical className="h-4 w-4" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-[320px] overflow-y-auto">
            <DropdownMenuLabel>
              <span className="text-caption text-faint">Move to</span>
            </DropdownMenuLabel>
            {TASK_STATUSES.map((status) => (
              <DropdownMenuItem
                key={status}
                disabled={status === task.status}
                onSelect={() => onMoveTask(task.id, status)}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  {TASK_STATUS_LABELS[status] ?? status}
                  {status === task.status && (
                    <Check className="h-4 w-4 shrink-0 text-green-600" aria-hidden="true" />
                  )}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function BoardColumn({
  column,
  day,
  assigneesByTask,
  selectedTaskId,
  onSelect,
  onMoveTask,
  moving,
}: {
  column: BoardColumnDef;
  day: DashboardDay;
  assigneesByTask: Map<string, TaskAssigneeView[]>;
  selectedTaskId: string | null;
  onSelect: (taskId: string) => void;
  onMoveTask: (taskId: string, status: string) => void;
  moving: boolean;
}) {
  const [dropHint, setDropHint] = useState(false);
  // Blocked/Waiting shows each card's exact status; single-status columns don't.
  const showStatusChip = column.statuses.length > 1;

  return (
    <section
      aria-label={`${column.title} column, ${column.rows.length} tasks`}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setDropHint(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropHint(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDropHint(false);
        const taskId = event.dataTransfer.getData('text/plain');
        if (taskId.length === 0 || moving) return;
        onMoveTask(taskId, column.statuses[0] ?? 'todo');
      }}
      className={cn(
        'flex w-64 shrink-0 flex-col gap-2 rounded-md bg-secondary p-2.5 transition-colors duration-150',
        dropHint && 'bg-accent ring-1 ring-inset ring-ring',
      )}
    >
      <div className="flex min-h-[36px] items-center justify-between gap-2 px-1">
        <h3 className="text-caption text-muted-foreground">{column.title}</h3>
        <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-semibold text-faint tabular-nums">
          {column.rows.length}
        </span>
      </div>
      <div className="flex min-h-[80px] flex-col gap-2">
        {column.rows.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-caption text-faint">
            {dropHint ? 'Drop here' : 'No tasks'}
          </p>
        ) : (
          column.rows.map((task) => (
            <BoardCard
              key={task.id}
              task={task}
              day={day}
              assignees={assigneesByTask.get(task.id) ?? []}
              selected={selectedTaskId === task.id}
              onSelect={onSelect}
              onMoveTask={onMoveTask}
              showStatusChip={showStatusChip}
            />
          ))
        )}
      </div>
    </section>
  );
}

/** §7 loading pattern — skeleton columns + cards matching final shapes. */
function BoardSkeleton() {
  return (
    <div className="flex gap-3 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 5 }, (_, columnIndex) => (
        <div key={columnIndex} className="flex w-64 shrink-0 flex-col gap-2 rounded-md bg-secondary p-2.5">
          <Skeleton className="h-6 w-20 rounded-full" />
          {Array.from({ length: 3 }, (_, cardIndex) => (
            <div key={cardIndex} className="space-y-2 rounded-md bg-card p-3 shadow-card">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-4 w-1/2" />
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-14 rounded-full" />
                <Skeleton className="h-6 w-6 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function TaskBoard({
  columns,
  isLoading,
  isError,
  onRetry,
  day,
  assigneesByTask,
  selectedTaskId,
  onSelect,
  onMoveTask,
  moving,
}: TaskBoardProps) {
  if (isLoading) return <BoardSkeleton />;
  if (isError) {
    return (
      <div role="alert" className="flex items-center gap-3 rounded-md bg-pill-danger p-4">
        <p className="min-w-0 flex-1 text-body font-semibold text-pill-danger-text">
          The board couldn't be loaded.
        </p>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {columns.map((column) => (
        <BoardColumn
          key={column.id}
          column={column}
          day={day}
          assigneesByTask={assigneesByTask}
          selectedTaskId={selectedTaskId}
          onSelect={onSelect}
          onMoveTask={onMoveTask}
          moving={moving}
        />
      ))}
    </div>
  );
}
