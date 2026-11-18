import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Sparkles,
} from 'lucide-react';

import { PriorityPill, StatusBadge } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  TASK_TYPES,
  TASK_TYPE_META,
  type TaskPriority,
  type TaskType,
} from '@/schemas/enums';
import type {
  AssistantTaskDraft,
  ConfirmDraftTaskInput,
} from '@/schemas/assistant.schema';

export interface TaskDraftCardProps {
  draft: AssistantTaskDraft;
  createdTaskId: string | null;
  createdTaskTitle: string | null;
  isConfirming: boolean;
  onConfirm: (payload: ConfirmDraftTaskInput) => void;
}

const SELECT_CLASS =
  'flex h-11 w-full rounded-sm border border-input bg-card px-3 text-[13px] text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

function toDateTimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Reviewable task draft card (BUILD-BRIEF §4.17):
 * Strictly requires explicit user click on "Confirm & Create Task" before any
 * task row is written to Supabase.
 */
export function TaskDraftCard({
  draft,
  createdTaskId,
  createdTaskTitle,
  isConfirming,
  onConfirm,
}: TaskDraftCardProps) {
  const idPrefix = React.useId();
  const titleId = `${idPrefix}-title`;
  const priorityId = `${idPrefix}-priority`;
  const categoryId = `${idPrefix}-category`;
  const dueDateId = `${idPrefix}-due`;
  const estimateId = `${idPrefix}-estimate`;

  const [editing, setEditing] = React.useState(false);
  const [title, setTitle] = React.useState(draft.title);
  const [priority, setPriority] = React.useState<TaskPriority>(draft.priority);
  const [taskType, setTaskType] = React.useState<TaskType>(draft.task_type);
  const [dueLocal, setDueLocal] = React.useState(() => toDateTimeLocalValue(draft.due_at));
  const [estimatedMinutes, setEstimatedMinutes] = React.useState<string>(
    draft.estimated_minutes ? String(draft.estimated_minutes) : '',
  );

  if (createdTaskId) {
    return (
      <div className="mt-3 rounded-md border border-green-500/30 bg-green-50/70 p-4 dark:bg-green-500/10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <CheckCircle2
              className="h-5 w-5 shrink-0 text-green-600 dark:text-green-300"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-caption font-semibold text-green-800 dark:text-green-300">
                Task created after confirmation
              </p>
              <p className="truncate text-body font-semibold text-foreground">
                {createdTaskTitle ?? draft.title}
              </p>
            </div>
          </div>
          <Link
            to={`/tasks?task=${encodeURIComponent(createdTaskId)}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Open task</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  const handleConfirmClick = () => {
    const parsedMinutes = estimatedMinutes.trim()
      ? Number.parseInt(estimatedMinutes.trim(), 10)
      : null;
    const dueIso = dueLocal ? new Date(dueLocal).toISOString() : null;

    onConfirm({
      title: title.trim() || draft.title,
      description: draft.description,
      priority,
      task_type: taskType,
      due_at: dueIso,
      estimated_minutes:
        parsedMinutes !== null && Number.isFinite(parsedMinutes) && parsedMinutes > 0
          ? parsedMinutes
          : null,
      is_promised_commitment: draft.is_promised_commitment,
    });
  };

  return (
    <div className="mt-3 rounded-md border border-border bg-secondary/50 p-4 dark:bg-secondary/35">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-green-700 dark:text-green-300" aria-hidden="true" />
          <span className="text-caption font-semibold text-muted-foreground">
            Proposed task · Not saved yet
          </span>
        </div>
        <PriorityPill
          priority={priority}
          aiLevel={draft.ai_level}
          showAiLevel
          score={draft.ai_score}
        />
      </div>

      {editing ? (
        <div className="mt-3 space-y-3">
          <div>
            <label htmlFor={titleId} className="mb-1 block text-caption text-muted-foreground">
              Task title
            </label>
            <Input
              id={titleId}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              className="h-11"
            />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor={priorityId} className="mb-1 block text-caption text-muted-foreground">
                Priority
              </label>
              <select
                id={priorityId}
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className={SELECT_CLASS}
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {TASK_PRIORITY_META[p].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={categoryId} className="mb-1 block text-caption text-muted-foreground">
                Category
              </label>
              <select
                id={categoryId}
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as TaskType)}
                className={SELECT_CLASS}
              >
                {TASK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TASK_TYPE_META[t].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={dueDateId} className="mb-1 block text-caption text-muted-foreground">
                Due date
              </label>
              <input
                id={dueDateId}
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                className={SELECT_CLASS}
              />
            </div>
            <div>
              <label htmlFor={estimateId} className="mb-1 block text-caption text-muted-foreground">
                Estimated minutes
              </label>
              <Input
                id={estimateId}
                type="number"
                min={5}
                max={10080}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="e.g. 60"
                className="h-11"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 space-y-2">
          <p className="text-[15px] font-semibold text-foreground">{title}</p>
          <p className="text-meta text-muted-foreground">{draft.ai_reasoning}</p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-caption text-muted-foreground">
            <StatusBadge domain="task_type" status={taskType} />
            {dueLocal ? (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {new Date(dueLocal).toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </span>
            ) : null}
            {estimatedMinutes ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{estimatedMinutes}m est.</span>
              </span>
            ) : null}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-3">
        <Button
          variant="secondary"
          size="sm"
          disabled={isConfirming}
          onClick={() => setEditing((prev) => !prev)}
          className="min-h-[44px]"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
          <span>{editing ? 'Done editing' : 'Edit draft'}</span>
        </Button>

        <Button
          variant="primary"
          size="sm"
          disabled={isConfirming || !title.trim()}
          onClick={handleConfirmClick}
          className="min-h-[44px]"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>{isConfirming ? 'Creating task…' : 'Confirm & Create Task'}</span>
        </Button>
      </div>
    </div>
  );
}
