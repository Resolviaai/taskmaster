import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Plus,
  RotateCcw,
  UserPlus,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { initialsOf } from '@/lib/format';
import type { DashboardDay } from '@/hooks/use-dashboard-day';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  formatInstantMeta,
  isoToOrgWall,
  orgWallToIso,
  type TaskActivityDraft,
  type TaskRow,
} from '@/hooks/use-tasks-shared';
import {
  useChangeTaskStatus,
  useCreateSubtask,
  useSaveTask,
  useSoftDeleteTask,
  useTaskDependencies,
  useTaskDetail,
  useTaskSubtasks,
  type TaskSavePatch,
} from '@/hooks/use-task-detail';
import {
  useAddTaskAssignee,
  useRemoveTaskAssignee,
  useTaskAssigneeList,
} from '@/hooks/use-task-assignees';
import { useAddTaskComment, useTaskComments } from '@/hooks/use-task-comments';
import {
  useAddChecklistItem,
  useRemoveChecklistItem,
  useTaskChecklist,
  useToggleChecklistItem,
} from '@/hooks/use-task-checklist';
import { ConfirmDialog } from './confirm-dialog';
import { PriorityPill } from './priority-pill';
import {
  Field,
  InlineAddInput,
  TaskDateTimeInput,
  TaskNumberInput,
  TaskSelect,
  TaskTextArea,
} from './task-form-fields';

/**
 * Task detail editor (tasks.md §4 TaskDetailSheet / TaskDetailPanel — one
 * shared implementation, mounted inside a BottomSheet on mobile and a
 * persistent right panel on desktop ≥1024).
 *
 * PATTERN DECISION (recorded per spec §5): the detail uses an EXPLICIT Save
 * button with dirty-state tracking. Immediate saves happen only for checkbox
 * toggles and board drags. Save writes title/description/status/priority/
 * start_at/due_at/estimated_minutes + app-managed stamps, and appends
 * task_activity events when status/priority changed.
 *
 * Delete is confirm-guarded and always a SOFT delete (deleted_at).
 */

interface TaskFormState {
  title: string;
  description: string;
  status: string;
  priority: string;
  startWall: string;
  dueWall: string;
  estimate: string;
}

function formFromTask(task: TaskRow, timeZone: string): TaskFormState {
  return {
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    startWall: isoToOrgWall(timeZone, task.start_at),
    dueWall: isoToOrgWall(timeZone, task.due_at),
    estimate: task.estimated_minutes === null ? '' : String(task.estimated_minutes),
  };
}

function formsEqual(a: TaskFormState, b: TaskFormState): boolean {
  return (
    a.title === b.title &&
    a.description === b.description &&
    a.status === b.status &&
    a.priority === b.priority &&
    a.startWall === b.startWall &&
    a.dueWall === b.dueWall &&
    a.estimate === b.estimate
  );
}

type SaveBuild =
  | { ok: true; patch: TaskSavePatch; activity: TaskActivityDraft[] }
  | { ok: false; reason: 'title' | 'estimate' };

/** Diffs the form against the live task row into a patch + activity events. */
function buildSavePayload(
  form: TaskFormState,
  task: TaskRow,
  timeZone: string,
): SaveBuild {
  const title = form.title.trim();
  if (title.length === 0) return { ok: false, reason: 'title' };

  const estimateText = form.estimate.trim();
  let estimateValue: number | null = null;
  if (estimateText.length > 0) {
    if (!/^\d+$/.test(estimateText)) return { ok: false, reason: 'estimate' };
    estimateValue = Number.parseInt(estimateText, 10);
  }

  const patch: TaskSavePatch = {};
  const activity: TaskActivityDraft[] = [];

  if (title !== task.title) patch.title = title;

  const description = form.description.trim();
  const descriptionValue = description.length === 0 ? null : description;
  if (descriptionValue !== task.description) patch.description = descriptionValue;

  if (form.status !== task.status) {
    patch.status = form.status;
    activity.push({
      eventType: 'status_changed',
      oldValue: { status: task.status },
      newValue: { status: form.status },
    });
  }

  if (form.priority !== task.priority) {
    patch.priority = form.priority;
    activity.push({
      eventType: 'priority_changed',
      oldValue: { priority: task.priority },
      newValue: { priority: form.priority },
    });
  }

  const startIso = orgWallToIso(timeZone, form.startWall);
  if ((startIso ?? null) !== task.start_at) patch.start_at = startIso;

  const dueIso = orgWallToIso(timeZone, form.dueWall);
  if ((dueIso ?? null) !== task.due_at) patch.due_at = dueIso;

  if (estimateValue !== task.estimated_minutes) patch.estimated_minutes = estimateValue;

  return { ok: true, patch, activity };
}

/* ------------------------------------------------------------------ */
/* Small presentational helpers                                         */
/* ------------------------------------------------------------------ */

function SectionTitle({ title, count }: { title: string; count?: number }) {
  return (
    <h3 className="flex min-h-[28px] items-center gap-2 text-body font-semibold text-foreground">
      {title}
      {count !== undefined && (
        <span className="text-meta font-medium text-faint tabular-nums">({count})</span>
      )}
    </h3>
  );
}

function DetailSectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-2 rounded-sm bg-pill-danger p-3">
      <AlertCircle className="h-4 w-4 shrink-0 text-pill-danger-text" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-caption font-semibold text-pill-danger-text">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-card px-3 text-caption font-semibold text-foreground shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}

/** 44px circle checkbox matching TaskRow's language. */
function CircleToggle({
  checked,
  label,
  onToggle,
  disabled,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors duration-150',
          checked ? 'border-primary bg-primary text-primary-foreground' : 'border-faint hover:border-ring',
        )}
      >
        {checked && <Check className="h-3.5 w-3.5" />}
      </span>
    </button>
  );
}

function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 py-1" aria-hidden="true">
      <Skeleton className="h-6 w-6 rounded-full" />
      <Skeleton className="h-5 flex-1" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                                */
/* ------------------------------------------------------------------ */

export interface TaskDetailPanelProps {
  task: TaskRow;
  organizationId: string;
  userId: string | null;
  day: DashboardDay;
  /** Opens another task (subtask navigation). */
  onNavigateToTask: (taskId: string) => void;
  /** Fires after a successful soft delete (close sheet / clear panel). */
  onDeleted: () => void;
  /** Padding/footer full-bleed adapt to the mount surface. */
  inSheet: boolean;
}

export function TaskDetailPanel({
  task,
  organizationId,
  userId,
  day,
  onNavigateToTask,
  onDeleted,
  inSheet,
}: TaskDetailPanelProps) {
  const timeZone = day.timeZone;

  /* ---------------- form state (explicit Save, dirty-driven) ---------------- */
  const [form, setForm] = useState<TaskFormState>(() => formFromTask(task, timeZone));
  const initial = useMemo(() => formFromTask(task, timeZone), [task, timeZone]);
  const dirty = useMemo(() => !formsEqual(initial, form), [initial, form]);

  // Switching tasks discards in-progress edits (keyed on the task id only).
  const taskRef = useRef(task);
  taskRef.current = task;
  useEffect(() => {
    setForm(formFromTask(taskRef.current, timeZone));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id]);

  // While the form is clean it follows server truth (refetches, external
  // completions); a dirty form is never clobbered by background updates.
  useEffect(() => {
    if (!dirty) setForm(initial);
  }, [initial, dirty]);

  const estimateInvalid =
    form.estimate.trim().length > 0 && !/^\d+$/.test(form.estimate.trim());
  const titleInvalid = form.title.trim().length === 0;

  const saveState = useSaveTask({ organizationId, userId: userId ?? undefined });
  const deleteState = useSoftDeleteTask({ organizationId, userId: userId ?? undefined });
  const statusChange = useChangeTaskStatus({ organizationId, userId: userId ?? undefined });

  const handleSave = (): void => {
    const payload = buildSavePayload(form, task, timeZone);
    if (!payload.ok) return;
    if (Object.keys(payload.patch).length === 0) return; // nothing after normalization
    saveState.save({ taskId: task.id, patch: payload.patch, activity: payload.activity });
  };

  /* ---------------- delete (confirm-guarded soft delete) ---------------- */
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [awaitingDelete, setAwaitingDelete] = useState(false);
  const onDeletedRef = useRef(onDeleted);
  useEffect(() => {
    onDeletedRef.current = onDeleted;
  });
  useEffect(() => {
    if (!awaitingDelete) return;
    if (deleteState.removing) return;
    setAwaitingDelete(false);
    if (deleteState.deleteError === null) onDeletedRef.current();
  }, [awaitingDelete, deleteState.removing, deleteState.deleteError]);

  const handleConfirmDelete = (): void => {
    if (userId === null) return;
    setAwaitingDelete(true);
    deleteState.remove(task.id);
  };

  /* ---------------- dependencies (read-only) ---------------- */
  const dependencies = useTaskDependencies(organizationId, task.id);

  /* ---------------- assignees ---------------- */
  const assigneeList = useTaskAssigneeList(organizationId, task.id);
  const addAssignee = useAddTaskAssignee({ organizationId, userId: userId ?? undefined });
  const removeAssignee = useRemoveTaskAssignee({ organizationId });
  const currentUserAssigned =
    userId !== null && assigneeList.assignees.some((assignee) => assignee.userId === userId);

  /* ---------------- subtasks ---------------- */
  const subtasks = useTaskSubtasks(organizationId, task.id);
  const subtaskCreate = useCreateSubtask({ organizationId, userId: userId ?? undefined });
  const [subtaskDraft, setSubtaskDraft] = useState('');

  /* ---------------- checklist ---------------- */
  const checklist = useTaskChecklist(organizationId, task.id);
  const checklistAdd = useAddChecklistItem({ organizationId, userId: userId ?? undefined });
  const checklistToggle = useToggleChecklistItem({ organizationId, userId: userId ?? undefined });
  const checklistRemove = useRemoveChecklistItem({ organizationId });
  const [checklistDraft, setChecklistDraft] = useState('');

  /* ---------------- comments ---------------- */
  const comments = useTaskComments(organizationId, task.id);
  const commentAdd = useAddTaskComment({ organizationId, userId: userId ?? undefined });
  const [commentDraft, setCommentDraft] = useState('');

  const footerClass = cn(
    'sticky bottom-0 z-10 mt-2 border-t border-border bg-card',
    inSheet ? '-mx-4 px-4' : 'px-5',
    'py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]',
  );
  const contentClass = cn(
    'flex min-w-0 flex-col gap-5',
    inSheet ? '' : 'p-5',
  );

  const inlineError = saveState.saveError ?? deleteState.deleteError;

  return (
    <div className="flex w-full flex-col">
      <div className={contentClass}>
        {/* Blocked-by banner (read-only dependencies, spec §9.4) */}
        {dependencies.blockedBy.length > 0 && (
          <div role="note" className="flex flex-col gap-1 rounded-sm bg-pill-warn p-3">
            <span className="text-caption font-semibold text-pill-warn-text">
              Blocked by {dependencies.blockedBy.length}{' '}
              {dependencies.blockedBy.length === 1 ? 'task' : 'tasks'}
            </span>
            {dependencies.blockedBy.map((dependency) => (
              <span key={dependency.id} className="text-meta font-medium text-pill-warn-text">
                {dependency.title}
              </span>
            ))}
          </div>
        )}

        <Field label="Title" htmlFor="task-title" hint={titleInvalid ? 'A title is required.' : undefined}>
          <Input
            id="task-title"
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            aria-invalid={titleInvalid}
            className={cn(titleInvalid && 'border-destructive')}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Status" htmlFor="task-status">
            <TaskSelect
              id="task-status"
              value={form.status}
              onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
            >
              {TASK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {TASK_STATUS_LABELS[status] ?? status}
                </option>
              ))}
            </TaskSelect>
          </Field>
          <Field label="Priority" htmlFor="task-priority">
            <TaskSelect
              id="task-priority"
              value={form.priority}
              onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}
            >
              {TASK_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {TASK_PRIORITY_LABELS[priority] ?? priority}
                </option>
              ))}
            </TaskSelect>
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Starts at" htmlFor="task-start">
            <TaskDateTimeInput
              id="task-start"
              value={form.startWall}
              onChange={(event) => setForm((prev) => ({ ...prev, startWall: event.target.value }))}
            />
          </Field>
          <Field label="Due at" htmlFor="task-due">
            <TaskDateTimeInput
              id="task-due"
              value={form.dueWall}
              onChange={(event) => setForm((prev) => ({ ...prev, dueWall: event.target.value }))}
            />
          </Field>
        </div>

        <Field
          label="Estimated minutes"
          htmlFor="task-estimate"
          hint={estimateInvalid ? 'Whole minutes, 0 or more.' : undefined}
        >
          <TaskNumberInput
            id="task-estimate"
            min={0}
            step={1}
            inputMode="numeric"
            placeholder="e.g. 45"
            value={form.estimate}
            onChange={(event) => setForm((prev) => ({ ...prev, estimate: event.target.value }))}
            aria-invalid={estimateInvalid}
            className={cn(estimateInvalid && 'border-destructive')}
          />
        </Field>

        <Field label="Description" htmlFor="task-description">
          <TaskTextArea
            id="task-description"
            placeholder="Add context, links or acceptance notes…"
            value={form.description}
            onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
          />
        </Field>

        {/* ---------------- Assignees ---------------- */}
        <section aria-labelledby="task-assignees-heading" className="flex flex-col gap-2">
          <SectionTitle title="Assignees" />
          <span id="task-assignees-heading" className="sr-only">
            Assignees
          </span>
          {assigneeList.isLoading ? (
            <>
              <RowSkeleton />
              <RowSkeleton />
            </>
          ) : assigneeList.isError ? (
            <DetailSectionError
              message="Assignees couldn't be loaded."
              onRetry={assigneeList.refetch}
            />
          ) : (
            <>
              <ul className="flex flex-col gap-1">
                {assigneeList.assignees.map((assignee) => {
                  const displayName =
                    assignee.fullName ?? assignee.email ?? (assignee.userId === userId ? 'You' : 'Member');
                  return (
                    <li
                      key={assignee.userId}
                      className="flex items-center gap-3 rounded-sm bg-secondary/60 px-2 py-1"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-900 text-[11px] font-bold text-white"
                      >
                        {initialsOf(assignee.fullName, assignee.email)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-body text-foreground">
                        {displayName}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${displayName} from this task`}
                        disabled={removeAssignee.removing}
                        onClick={() => removeAssignee.remove(task.id, assignee.userId)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-faint transition-colors hover:bg-card hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
                {assigneeList.assignees.length === 0 && (
                  <li className="text-meta text-muted-foreground">Nobody assigned yet.</li>
                )}
              </ul>
              {userId !== null && !currentUserAssigned && (
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="min-h-[44px]"
                    disabled={addAssignee.adding}
                    onClick={() => addAssignee.add(task.id, userId)}
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    Assign to me
                  </Button>
                </div>
              )}
              {addAssignee.error !== null && (
                <p role="alert" className="text-caption font-medium text-pill-danger-text">
                  {addAssignee.error}
                </p>
              )}
              {removeAssignee.error !== null && (
                <p role="alert" className="text-caption font-medium text-pill-danger-text">
                  {removeAssignee.error}
                </p>
              )}
            </>
          )}
        </section>

        {/* ---------------- Subtasks ---------------- */}
        <section aria-label="Subtasks" className="flex flex-col gap-2">
          <SectionTitle title="Subtasks" count={subtasks.data?.length ?? 0} />
          {subtasks.isLoading ? (
            <>
              <RowSkeleton />
              <RowSkeleton />
            </>
          ) : subtasks.isError ? (
            <DetailSectionError message="Subtasks couldn't be loaded." onRetry={subtasks.refetch} />
          ) : (
            <>
              <ul className="flex flex-col gap-1">
                {(subtasks.data ?? []).map((subtask) => {
                  const done = subtask.status === 'completed';
                  return (
                    <li
                      key={subtask.id}
                      className="flex items-center gap-1 rounded-sm bg-secondary/60 px-1 py-0.5"
                    >
                      <CircleToggle
                        checked={done}
                        label={done ? `Reopen "${subtask.title}"` : `Complete subtask "${subtask.title}"`}
                        disabled={userId === null || statusChange.changing}
                        onToggle={() =>
                          statusChange.change(subtask.id, done ? 'todo' : 'completed')
                        }
                      />
                      <button
                        type="button"
                        onClick={() => onNavigateToTask(subtask.id)}
                        className="min-h-[44px] min-w-0 flex-1 truncate rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          className={cn(
                            'text-body',
                            done ? 'text-faint line-through' : 'text-foreground',
                          )}
                        >
                          {subtask.title}
                        </span>
                      </button>
                      <span className="shrink-0 pr-1">
                        <PriorityPill priority={subtask.priority} />
                      </span>
                    </li>
                  );
                })}
                {(subtasks.data ?? []).length === 0 && (
                  <li className="text-meta text-muted-foreground">
                    No subtasks yet — break the work down below.
                  </li>
                )}
              </ul>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const title = subtaskDraft.trim();
                  if (title.length === 0 || userId === null) return;
                  subtaskCreate.add(task.id, title);
                  setSubtaskDraft('');
                }}
              >
                <InlineAddInput
                  value={subtaskDraft}
                  onChange={(event) => setSubtaskDraft(event.target.value)}
                  placeholder="Add a subtask"
                  aria-label="Add a subtask"
                />
                <Button
                  variant="secondary"
                  className="shrink-0"
                  disabled={subtaskDraft.trim().length === 0 || subtaskCreate.adding || userId === null}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </form>
              {subtaskCreate.error !== null && (
                <p role="alert" className="text-caption font-medium text-pill-danger-text">
                  {subtaskCreate.error}
                </p>
              )}
            </>
          )}
        </section>

        {/* ---------------- Checklist ---------------- */}
        <section aria-label="Checklist" className="flex flex-col gap-2">
          <SectionTitle
            title="Checklist"
            count={checklist.items.length > 0 ? checklist.items.length : undefined}
          />
          {checklist.isLoading ? (
            <>
              <RowSkeleton />
              <RowSkeleton />
            </>
          ) : checklist.isError ? (
            <DetailSectionError message="Checklist couldn't be loaded." onRetry={checklist.refetch} />
          ) : (
            <>
              <ul className="flex flex-col gap-1">
                {checklist.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-1 rounded-sm bg-secondary/60 px-1 py-0.5"
                  >
                    <CircleToggle
                      checked={item.is_completed}
                      label={item.is_completed ? `Uncheck "${item.title}"` : `Check "${item.title}"`}
                      disabled={
                        userId === null || checklistToggle.toggling || checklistRemove.removing
                      }
                      onToggle={() => checklistToggle.toggle(task.id, item.id, !item.is_completed)}
                    />
                    <span
                      className={cn(
                        'min-h-[44px] min-w-0 flex-1 truncate text-body leading-[44px]',
                        item.is_completed ? 'text-faint line-through' : 'text-foreground',
                      )}
                    >
                      {item.title}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove checklist item "${item.title}"`}
                      disabled={checklistRemove.removing}
                      onClick={() => checklistRemove.remove(task.id, item.id)}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-faint transition-colors hover:bg-card hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
                {checklist.items.length === 0 && (
                  <li className="text-meta text-muted-foreground">
                    No checklist yet — capture the repeatable steps.
                  </li>
                )}
              </ul>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const title = checklistDraft.trim();
                  if (title.length === 0 || userId === null) return;
                  checklistAdd.add(task.id, title);
                  setChecklistDraft('');
                }}
              >
                <InlineAddInput
                  value={checklistDraft}
                  onChange={(event) => setChecklistDraft(event.target.value)}
                  placeholder="Add a checklist item"
                  aria-label="Add a checklist item"
                />
                <Button
                  variant="secondary"
                  className="shrink-0"
                  disabled={checklistDraft.trim().length === 0 || checklistAdd.adding || userId === null}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </form>
              {checklistAdd.error !== null && (
                <p role="alert" className="text-caption font-medium text-pill-danger-text">
                  {checklistAdd.error}
                </p>
              )}
              {checklistToggle.error !== null && (
                <p role="alert" className="text-caption font-medium text-pill-danger-text">
                  {checklistToggle.error}
                </p>
              )}
              {checklistRemove.error !== null && (
                <p role="alert" className="text-caption font-medium text-pill-danger-text">
                  {checklistRemove.error}
                </p>
              )}
            </>
          )}
        </section>

        {/* ---------------- Comments ---------------- */}
        <section aria-label="Comments" className="flex flex-col gap-2">
          <SectionTitle
            title="Comments"
            count={comments.comments.length > 0 ? comments.comments.length : undefined}
          />
          {comments.isLoading ? (
            <>
              <RowSkeleton />
              <RowSkeleton />
            </>
          ) : comments.isError ? (
            <DetailSectionError message="Comments couldn't be loaded." onRetry={comments.refetch} />
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {comments.comments.map((entry) => {
                  const authorLabel =
                    entry.comment.user_id === userId
                      ? 'You'
                      : (entry.author?.fullName ?? entry.author?.email ?? 'Member');
                  return (
                    <li key={entry.comment.id} className="rounded-sm bg-secondary/60 p-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-caption font-semibold text-foreground">
                          {authorLabel}
                        </span>
                        <span className="shrink-0 text-caption text-faint">
                          {formatInstantMeta(entry.comment.created_at, day)}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-meta text-muted-foreground">
                        {entry.comment.content}
                      </p>
                    </li>
                  );
                })}
                {comments.comments.length === 0 && (
                  <li className="text-meta text-muted-foreground">
                    No comments yet — leave the first note.
                  </li>
                )}
              </ul>
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const content = commentDraft.trim();
                  if (content.length === 0 || userId === null) return;
                  commentAdd.add(task.id, content);
                  setCommentDraft('');
                }}
              >
                <TaskTextArea
                  rows={2}
                  aria-label="Add a comment"
                  placeholder="Add a comment…"
                  value={commentDraft}
                  onChange={(event) => setCommentDraft(event.target.value)}
                  className="min-h-[64px]"
                />
                <div className="flex justify-end">
                  <Button
                    className="min-h-[44px] px-5"
                    disabled={commentDraft.trim().length === 0 || commentAdd.adding || userId === null}
                  >
                    Post comment
                  </Button>
                </div>
              </form>
              {commentAdd.error !== null && (
                <p role="alert" className="text-caption font-medium text-pill-danger-text">
                  {commentAdd.error}
                </p>
              )}
            </>
          )}
        </section>
      </div>

      {/* Footer: Save · Delete (confirm-guarded) */}
      <div className={footerClass}>
        {inlineError !== null && (
          <p role="alert" className="mb-2 text-meta font-medium text-pill-danger-text">
            {inlineError}
          </p>
        )}
        <div className="flex gap-2">
          <Button
            className="min-h-[44px] flex-1"
            disabled={!dirty || saveState.saving || titleInvalid || estimateInvalid}
            onClick={handleSave}
          >
            {saveState.saving ? 'Saving…' : 'Save changes'}
          </Button>
          <Button
            variant="secondary"
            className="min-h-[44px] shrink-0 text-pill-danger-text"
            disabled={deleteState.removing}
            onClick={() => setConfirmDelete(true)}
          >
            Delete
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleConfirmDelete}
        title="Delete this task?"
        description={`"${task.title}" will be removed from your lists. This can't be undone from the app.`}
        confirmLabel="Delete task"
        destructive
        busy={deleteState.removing || awaitingDelete}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Detail surface (query states + fallback row)                          */
/* ------------------------------------------------------------------ */

export interface TaskDetailSurfaceProps {
  taskId: string;
  /** Row already in hand from the list cache — keeps the panel instant. */
  fallbackTask: TaskRow | null;
  organizationId: string;
  userId: string | null;
  day: DashboardDay;
  onNavigateToTask: (taskId: string) => void;
  onDeleted: () => void;
  /** Closes sheet / clears the desktop panel on "not found". */
  onDismiss: () => void;
  inSheet: boolean;
}

/**
 * Renders the detail panel across its query states: instant fallback row →
 * fresh read; loading skeleton; error + retry; and an honest "not found"
 * card when the task was soft-deleted elsewhere.
 */
export function TaskDetailSurface({
  taskId,
  fallbackTask,
  organizationId,
  userId,
  day,
  onNavigateToTask,
  onDeleted,
  onDismiss,
  inSheet,
}: TaskDetailSurfaceProps) {
  const detail = useTaskDetail(organizationId, taskId);
  const task = detail.data ?? fallbackTask;

  if (task === null) {
    if (detail.isPending) {
      return (
        <div className={cn('flex flex-col gap-4', inSheet ? '' : 'p-5')} role="status">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-24 w-full" />
          <span className="sr-only">Loading task details…</span>
        </div>
      );
    }
    if (detail.isError) {
      return (
        <div className={cn('flex flex-col gap-3', inSheet ? '' : 'p-5')}>
          <DetailSectionError
            message="Task details couldn't be loaded."
            onRetry={() => void detail.refetch()}
          />
        </div>
      );
    }
    return (
      <div className={cn('flex flex-col items-center gap-3 p-8 text-center', inSheet ? '' : 'p-8')}>
        <AlertCircle className="h-6 w-6 text-faint" aria-hidden="true" />
        <p className="text-body font-semibold text-foreground">Task not found</p>
        <p className="text-meta text-muted-foreground">
          It may have been deleted. Your lists are already up to date.
        </p>
        <Button variant="secondary" className="min-h-[44px]" onClick={onDismiss}>
          Close
        </Button>
      </div>
    );
  }

  return (
    <TaskDetailPanel
      task={task}
      organizationId={organizationId}
      userId={userId}
      day={day}
      onNavigateToTask={onNavigateToTask}
      onDeleted={onDeleted}
      inSheet={inSheet}
    />
  );
}
