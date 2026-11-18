import * as React from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  GitBranch,
  History,
  Link2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

import {
  ConfirmDialog,
  DetailSkeleton,
  ErrorState,
  PriorityPill,
  StatusBadge,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  TASK_STATUSES,
  TASK_STATUS_META,
  TASK_TYPES,
  TASK_TYPE_META,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from '@/schemas/enums';
import { updateTaskSchema } from '@/schemas/tasks.schema';
import type {
  AvailabilityEntryRow,
  FounderMember,
  TaskActivityRow,
  TaskClientOption,
  TaskProjectOption,
  TaskRow,
} from '@/services/tasks.service';
import {
  useApplyAiPriorityDecision,
  useChecklistMutations,
  useCreateSubtask,
  useSoftDeleteTask,
  useSyncTaskAssignees,
  useTaskCommentMutations,
  useTaskDependencyMutations,
  useTaskDetail,
  useToggleTaskCompletion,
  useUpdateTask,
} from '@/features/tasks/hooks/use-tasks';
import {
  computeAssigneeUnavailability,
  datetimeLocalValueToIso,
  formatRelativeTimestamp,
  isoToDatetimeLocalValue,
  type EnrichedTask,
  type OrgDayBoundaries,
} from '@/features/tasks/utils/task-helpers';
import { AiPriorityCard } from './ai-priority-card';

export interface TaskDetailContentProps {
  organizationId: string;
  currentUserId: string;
  item: EnrichedTask;
  allTasks: readonly TaskRow[];
  founders: readonly FounderMember[];
  clients: readonly TaskClientOption[];
  projects: readonly TaskProjectOption[];
  availability: readonly AvailabilityEntryRow[];
  supportsExtendedSchema: boolean;
  boundaries: OrgDayBoundaries;
  isOffline?: boolean;
  onDeleted: () => void;
  onSelectOtherTask?: (taskId: string) => void;
}

const SELECT_CLASSES =
  'flex h-11 w-full rounded-sm border border-input bg-card px-3 text-[14px] text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

function formatActivityMessage(
  row: TaskActivityRow,
  founderNameById: Map<string, string>,
): string {
  const actor = row.actor_id ? (founderNameById.get(row.actor_id) ?? 'Founder') : 'System';
  const newVal =
    row.new_value && typeof row.new_value === 'object' && !Array.isArray(row.new_value)
      ? (row.new_value as Record<string, unknown>)
      : {};
  const oldVal =
    row.old_value && typeof row.old_value === 'object' && !Array.isArray(row.old_value)
      ? (row.old_value as Record<string, unknown>)
      : {};

  switch (row.event_type) {
    case 'created':
      return `${actor} created this task`;
    case 'status_changed': {
      const from = typeof oldVal.status === 'string' ? oldVal.status : '';
      const to = typeof newVal.status === 'string' ? newVal.status : '';
      const fromLabel =
        (TASK_STATUS_META as Record<string, { label: string }>)[from]?.label ?? from;
      const toLabel =
        (TASK_STATUS_META as Record<string, { label: string }>)[to]?.label ?? to;
      return `${actor} changed status from ${fromLabel} to ${toLabel}`;
    }
    case 'priority_changed': {
      const from = typeof oldVal.priority === 'string' ? oldVal.priority : '';
      const to = typeof newVal.priority === 'string' ? newVal.priority : '';
      const fromLabel =
        (TASK_PRIORITY_META as Record<string, { label: string }>)[from]?.label ?? from;
      const toLabel =
        (TASK_PRIORITY_META as Record<string, { label: string }>)[to]?.label ?? to;
      return `${actor} changed priority from ${fromLabel} to ${toLabel}`;
    }
    case 'ai_priority_accepted':
      return `${actor} accepted the AI priority suggestion`;
    case 'ai_priority_override':
    case 'priority_overridden': {
      const chosen = typeof newVal.founder_priority === 'string' ? newVal.founder_priority : '';
      const chosenLabel =
        (TASK_PRIORITY_META as Record<string, { label: string }>)[chosen]?.label ?? chosen;
      const reason = typeof newVal.reason === 'string' ? ` — “${newVal.reason}”` : '';
      return `${actor} overrode AI priority to ${chosenLabel}${reason}`;
    }
    case 'assignees_updated':
      return `${actor} updated assignees`;
    case 'subtask_added':
      return `${actor} added subtask “${String(newVal.title ?? '')}”`;
    case 'dependency_added':
      return `${actor} added a blocking dependency`;
    case 'dependency_removed':
      return `${actor} removed a dependency`;
    case 'soft_deleted':
      return `${actor} deleted this task`;
    default:
      return `${actor} updated this task (${row.event_type.replace(/_/g, ' ')})`;
  }
}

export function TaskDetailContent({
  organizationId,
  currentUserId,
  item,
  allTasks,
  founders,
  clients,
  projects,
  availability,
  supportsExtendedSchema,
  boundaries,
  isOffline = false,
  onDeleted,
  onSelectOtherTask,
}: TaskDetailContentProps) {
  const { task, assignees, evaluation } = item;

  // Detail sub-resources query
  const detailQuery = useTaskDetail(organizationId, task.id);

  // Mutations
  const updateMutation = useUpdateTask(organizationId, currentUserId);
  const toggleCompleteMutation = useToggleTaskCompletion(organizationId, currentUserId);
  const deleteMutation = useSoftDeleteTask(organizationId, currentUserId);
  const assigneesMutation = useSyncTaskAssignees(organizationId, currentUserId);
  const createSubtaskMutation = useCreateSubtask(organizationId, currentUserId);
  const checklistMuts = useChecklistMutations(organizationId, currentUserId, task.id);
  const commentMuts = useTaskCommentMutations(organizationId, currentUserId, task.id);
  const depMuts = useTaskDependencyMutations(organizationId, currentUserId, task.id);
  const aiDecisionMutation = useApplyAiPriorityDecision(organizationId, currentUserId);

  // Local editable form state synced when task changes
  const [title, setTitle] = React.useState(task.title);
  const [description, setDescription] = React.useState(task.description ?? '');
  const [status, setStatus] = React.useState<TaskStatus>(task.status as TaskStatus);
  const [priority, setPriority] = React.useState<TaskPriority>(task.priority as TaskPriority);
  const [taskType, setTaskType] = React.useState<TaskType>(
    (task.task_type as TaskType) || 'general',
  );
  const [startLocal, setStartLocal] = React.useState(isoToDatetimeLocalValue(task.start_at));
  const [dueLocal, setDueLocal] = React.useState(isoToDatetimeLocalValue(task.due_at));
  const [estimatedMinutes, setEstimatedMinutes] = React.useState(
    task.estimated_minutes ? String(task.estimated_minutes) : '',
  );
  const [clientId, setClientId] = React.useState(task.client_id ?? '');
  const [projectId, setProjectId] = React.useState(task.project_id ?? '');
  const [formError, setFormError] = React.useState<string | null>(null);

  // Sub-section inline form inputs
  const [newSubtaskTitle, setNewSubtaskTitle] = React.useState('');
  const [newChecklistTitle, setNewChecklistTitle] = React.useState('');
  const [showAddChecklist, setShowAddChecklist] = React.useState(false);
  const [newItemByChecklist, setNewItemByChecklist] = React.useState<Record<string, string>>({});
  const [selectedDepTaskId, setSelectedDepTaskId] = React.useState('');
  const [newComment, setNewComment] = React.useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [checklistToDelete, setChecklistToDelete] = React.useState<{
    id: string;
    title: string;
    itemCount: number;
  } | null>(null);
  const [commentToDelete, setCommentToDelete] = React.useState<{ id: string } | null>(null);

  React.useEffect(() => {
    setTitle(task.title);
    setDescription(task.description ?? '');
    setStatus(task.status as TaskStatus);
    setPriority(task.priority as TaskPriority);
    setTaskType(((task.task_type as TaskType) || 'general') as TaskType);
    setStartLocal(isoToDatetimeLocalValue(task.start_at));
    setDueLocal(isoToDatetimeLocalValue(task.due_at));
    setEstimatedMinutes(task.estimated_minutes ? String(task.estimated_minutes) : '');
    setClientId(task.client_id ?? '');
    setProjectId(task.project_id ?? '');
    setFormError(null);
    setNewSubtaskTitle('');
    setNewChecklistTitle('');
    setShowAddChecklist(false);
    setNewItemByChecklist({});
    setSelectedDepTaskId('');
    setNewComment('');
  }, [
    task.id,
    task.title,
    task.description,
    task.status,
    task.priority,
    task.task_type,
    task.start_at,
    task.due_at,
    task.estimated_minutes,
    task.client_id,
    task.project_id,
  ]);

  const isDirty = React.useMemo(() => {
    const startIso = datetimeLocalValueToIso(startLocal);
    const dueIso = datetimeLocalValueToIso(dueLocal);
    const estNum = estimatedMinutes ? Number(estimatedMinutes) : null;

    return (
      title.trim() !== task.title ||
      (description.trim() || null) !== (task.description ?? null) ||
      status !== task.status ||
      priority !== task.priority ||
      taskType !== task.task_type ||
      startIso !== (task.start_at ? new Date(task.start_at).toISOString() : null) ||
      dueIso !== (task.due_at ? new Date(task.due_at).toISOString() : null) ||
      estNum !== (task.estimated_minutes ?? null) ||
      (supportsExtendedSchema && (clientId || null) !== (task.client_id ?? null)) ||
      (supportsExtendedSchema && (projectId || null) !== (task.project_id ?? null))
    );
  }, [
    title,
    description,
    status,
    priority,
    taskType,
    startLocal,
    dueLocal,
    estimatedMinutes,
    clientId,
    projectId,
    supportsExtendedSchema,
    task,
  ]);

  const founderNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const f of founders) {
      map.set(f.userId, f.fullName ?? f.email ?? 'Founder');
    }
    return map;
  }, [founders]);

  const taskById = React.useMemo(() => {
    const map = new Map<string, TaskRow>();
    for (const t of allTasks) {
      map.set(t.id, t);
    }
    return map;
  }, [allTasks]);

  const currentAssigneeIds = React.useMemo(
    () => assignees.map((a) => a.userId),
    [assignees],
  );

  // Re-evaluate founder unavailability dynamically against current form dueLocal
  const liveDueIso = React.useMemo(() => datetimeLocalValueToIso(dueLocal), [dueLocal]);
  const liveUnavailability = React.useMemo(
    () => computeAssigneeUnavailability(currentAssigneeIds, availability, liveDueIso),
    [currentAssigneeIds, availability, liveDueIso],
  );

  const filteredProjects = React.useMemo(() => {
    if (!clientId) return projects;
    return projects.filter((p) => p.clientId === clientId || p.clientId === null);
  }, [projects, clientId]);

  const existingDepIds = React.useMemo(
    () => new Set((detailQuery.data?.dependencies ?? []).map((d) => d.depends_on_task_id)),
    [detailQuery.data?.dependencies],
  );

  const availableDependencyOptions = React.useMemo(
    () =>
      allTasks.filter(
        (t) =>
          t.id !== task.id &&
          t.parent_task_id !== task.id &&
          !existingDepIds.has(t.id),
      ),
    [allTasks, task.id, existingDepIds],
  );

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const payload = {
      title,
      description,
      status,
      priority,
      task_type: taskType,
      start_at: datetimeLocalValueToIso(startLocal),
      due_at: liveDueIso,
      estimated_minutes: estimatedMinutes ? Number(estimatedMinutes) : null,
      ...(supportsExtendedSchema
        ? {
            client_id: clientId || null,
            project_id: projectId || null,
          }
        : {}),
    };

    const parsed = updateTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check the fields and try again.');
      return;
    }

    await updateMutation.mutateAsync({
      taskId: task.id,
      previous: {
        status: task.status,
        priority: task.priority,
        title: task.title,
      },
      input: payload,
    });
  };

  const handleToggleAssignee = (uid: string) => {
    if (isOffline) return;
    const next = currentAssigneeIds.includes(uid)
      ? currentAssigneeIds.filter((id) => id !== uid)
      : [...currentAssigneeIds, uid];

    assigneesMutation.mutate({
      taskId: task.id,
      currentAssigneeUserIds: currentAssigneeIds,
      nextAssigneeUserIds: next,
    });
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    await createSubtaskMutation.mutateAsync({
      parent_task_id: task.id,
      title: trimmed,
      priority: 'medium',
    });
    setNewSubtaskTitle('');
  };

  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newChecklistTitle.trim();
    if (!trimmed) return;
    await checklistMuts.addChecklist.mutateAsync(trimmed);
    setNewChecklistTitle('');
    setShowAddChecklist(false);
  };

  const handleAddChecklistItem = async (e: React.FormEvent, checklistId: string) => {
    e.preventDefault();
    const trimmed = (newItemByChecklist[checklistId] ?? '').trim();
    if (!trimmed) return;
    await checklistMuts.addItem.mutateAsync({ checklistId, title: trimmed });
    setNewItemByChecklist((prev) => ({ ...prev, [checklistId]: '' }));
  };

  const handleAddDependency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDepTaskId) return;
    await depMuts.addDependency.mutateAsync(selectedDepTaskId);
    setSelectedDepTaskId('');
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newComment.trim();
    if (!trimmed) return;
    await commentMuts.addComment.mutateAsync(trimmed);
    setNewComment('');
  };

  const isCompleted = task.status === 'completed';

  return (
    <div className="space-y-6">
      {/* Top status & quick actions bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={isCompleted ? 'secondary' : 'tinted'}
            size="sm"
            className="min-h-[44px]"
            disabled={isOffline || toggleCompleteMutation.isPending}
            onClick={() =>
              toggleCompleteMutation.mutate({
                taskId: task.id,
                previousStatus: task.status as TaskStatus,
                completed: !isCompleted,
              })
            }
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{isCompleted ? 'Reopen task' : 'Mark complete'}</span>
          </Button>
          <StatusBadge domain="task" status={task.status} />
        </div>

        <Button
          variant="ghost"
          size="sm"
          className="min-h-[44px] text-red-600 hover:bg-pill-danger hover:text-pill-danger-text dark:text-pill-danger-text"
          disabled={isOffline || deleteMutation.isPending}
          onClick={() => setDeleteDialogOpen(true)}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Delete</span>
        </Button>
      </div>

      {/* Core editable form */}
      <form onSubmit={(e) => void handleSaveTask(e)} className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {formError}
          </div>
        ) : null}

        <div>
          <label htmlFor={`detail-title-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
            Title
          </label>
          <Input
            id={`detail-title-${task.id}`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            className="font-semibold"
          />
        </div>

        <div>
          <label htmlFor={`detail-desc-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
            Description
          </label>
          <textarea
            id={`detail-desc-${task.id}`}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add context, links, acceptance criteria, or client notes…"
            className="w-full rounded-sm border border-input bg-card px-3.5 py-2.5 text-[14px] text-foreground placeholder:text-faint focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`detail-status-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
              Status
            </label>
            <select
              id={`detail-status-${task.id}`}
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className={SELECT_CLASSES}
            >
              {TASK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {TASK_STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`detail-priority-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
              Priority
            </label>
            <select
              id={`detail-priority-${task.id}`}
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className={SELECT_CLASSES}
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {TASK_PRIORITY_META[p].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`detail-start-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
              Start date & time
            </label>
            <Input
              id={`detail-start-${task.id}`}
              type="datetime-local"
              value={startLocal}
              onChange={(e) => setStartLocal(e.target.value)}
              className="h-11"
            />
          </div>

          <div>
            <label htmlFor={`detail-due-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
              Due date & time
            </label>
            <Input
              id={`detail-due-${task.id}`}
              type="datetime-local"
              value={dueLocal}
              onChange={(e) => setDueLocal(e.target.value)}
              className="h-11"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`detail-est-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
              Est. minutes
            </label>
            <Input
              id={`detail-est-${task.id}`}
              type="number"
              min={1}
              max={10080}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              placeholder="e.g. 60"
              className="h-11"
            />
          </div>

          <div>
            <label htmlFor={`detail-type-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
              Category
            </label>
            <select
              id={`detail-type-${task.id}`}
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as TaskType)}
              className={SELECT_CLASSES}
            >
              {TASK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TASK_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {supportsExtendedSchema && (clients.length > 0 || projects.length > 0) ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {clients.length > 0 ? (
              <div>
                <label htmlFor={`detail-client-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
                  Client
                </label>
                <select
                  id={`detail-client-${task.id}`}
                  value={clientId}
                  onChange={(e) => {
                    setClientId(e.target.value);
                    setProjectId('');
                  }}
                  className={SELECT_CLASSES}
                >
                  <option value="">No client</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {filteredProjects.length > 0 ? (
              <div>
                <label htmlFor={`detail-project-${task.id}`} className="mb-1 block text-[12px] font-semibold text-muted-foreground">
                  Project
                </label>
                <select
                  id={`detail-project-${task.id}`}
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className={SELECT_CLASSES}
                >
                  <option value="">No project</option>
                  {filteredProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        ) : null}

        {isDirty ? (
          <div className="flex items-center justify-end gap-2 rounded-sm bg-secondary/60 px-3 py-2">
            <Button
              variant="ghost"
              size="sm"
              className="min-h-[44px]"
              onClick={() => {
                setTitle(task.title);
                setDescription(task.description ?? '');
                setStatus(task.status as TaskStatus);
                setPriority(task.priority as TaskPriority);
                setTaskType(((task.task_type as TaskType) || 'general') as TaskType);
                setStartLocal(isoToDatetimeLocalValue(task.start_at));
                setDueLocal(isoToDatetimeLocalValue(task.due_at));
                setEstimatedMinutes(task.estimated_minutes ? String(task.estimated_minutes) : '');
                setClientId(task.client_id ?? '');
                setProjectId(task.project_id ?? '');
                setFormError(null);
              }}
              disabled={updateMutation.isPending}
            >
              Discard
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              className="min-h-[44px]"
              disabled={isOffline || updateMutation.isPending}
            >
              {updateMutation.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        ) : null}
      </form>

      {/* Assignees + Founder Unavailability Warning */}
      <section aria-label="Task assignees" className="space-y-2">
        <h3 className="text-[13px] font-semibold text-foreground">Assignees</h3>
        <div className="flex flex-wrap gap-2">
          {founders.map((founder) => {
            const active = currentAssigneeIds.includes(founder.userId);
            const label = founder.fullName ?? founder.email ?? 'Founder';
            return (
              <button
                key={founder.userId}
                type="button"
                aria-pressed={active}
                disabled={isOffline || assigneesMutation.isPending}
                onClick={() => handleToggleAssignee(founder.userId)}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
                  active
                    ? 'border-green-600 bg-accent text-accent-foreground dark:border-green-400'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {liveUnavailability.entries.length > 0 ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-sm bg-pill-warn px-3.5 py-2.5 text-[12px] font-medium text-pill-warn-text"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold">Founder unavailability conflict</p>
              {liveUnavailability.entries.map((entry) => (
                <p key={entry.id}>
                  {founderNameById.get(entry.user_id) ?? 'Founder'} is marked unavailable
                  {entry.reason ? ` (${entry.reason})` : ''} during this deadline window.
                </p>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* AI Prioritization Card (BUILD-BRIEF §5) */}
      <AiPriorityCard
        taskId={task.id}
        currentPriority={task.priority as TaskPriority}
        evaluation={evaluation}
        overrides={detailQuery.data?.overrides ?? []}
        founders={founders}
        boundaries={boundaries}
        isSubmitting={aiDecisionMutation.isPending}
        disabled={isOffline}
        onAcceptRecommendation={async () => {
          await aiDecisionMutation.mutateAsync({
            previousPriority: task.priority as TaskPriority,
            input: {
              task_id: task.id,
              ai_priority_level: evaluation.level,
              ai_priority_score: evaluation.score,
              ai_suggested_priority: evaluation.suggestedDbPriority,
              ai_reasoning: evaluation.summary,
              ai_confidence: evaluation.confidence,
              escalation_state: evaluation.escalationState,
              founder_priority: evaluation.suggestedDbPriority,
              decision: 'accepted',
            },
          });
        }}
        onSubmitOverride={async (founderPriority, reason) => {
          await aiDecisionMutation.mutateAsync({
            previousPriority: task.priority as TaskPriority,
            input: {
              task_id: task.id,
              ai_priority_level: evaluation.level,
              ai_priority_score: evaluation.score,
              ai_suggested_priority: evaluation.suggestedDbPriority,
              ai_reasoning: evaluation.summary,
              ai_confidence: evaluation.confidence,
              escalation_state: evaluation.escalationState,
              founder_priority: founderPriority,
              decision: 'overridden',
              reason,
            },
          });
        }}
      />

      {/* Rich sub-resources (Subtasks, Checklists, Dependencies, Comments, Activity) */}
      {detailQuery.isLoading ? (
        <DetailSkeleton />
      ) : detailQuery.isError ? (
        <ErrorState
          compact
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detailQuery.data ? (
        <>
          {/* Subtasks */}
          <section aria-label="Subtasks" className="space-y-2.5 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-foreground">
                <GitBranch className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>
                  Subtasks ({detailQuery.data.subtasks.filter((s) => s.status === 'completed').length}/
                  {detailQuery.data.subtasks.length})
                </span>
              </h3>
            </div>

            {detailQuery.data.subtasks.length > 0 ? (
              <ul className="space-y-1.5">
                {detailQuery.data.subtasks.map((sub) => {
                  const subDone = sub.status === 'completed';
                  return (
                    <li
                      key={sub.id}
                      className="flex items-center justify-between gap-2 rounded-sm bg-secondary/50 px-2.5 py-1.5"
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={subDone}
                        disabled={isOffline}
                        onClick={() =>
                          toggleCompleteMutation.mutate({
                            taskId: sub.id,
                            previousStatus: sub.status as TaskStatus,
                            completed: !subDone,
                            parentTaskId: task.id,
                          })
                        }
                        className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-xs text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
                            subDone
                              ? 'border-green-600 bg-green-600 text-white'
                              : 'border-muted-foreground/75',
                          )}
                        >
                          {subDone ? <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" /> : null}
                        </span>
                        <span
                          className={cn(
                            'text-[14px] font-medium text-foreground truncate',
                            subDone && 'line-through text-muted-foreground',
                          )}
                        >
                          {sub.title}
                        </span>
                      </button>
                      <PriorityPill priority={sub.priority} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-meta text-faint">No subtasks yet.</p>
            )}

            <form onSubmit={(e) => void handleAddSubtask(e)} className="flex gap-2">
              <Input
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                placeholder="Add a subtask…"
                aria-label="New subtask title"
                disabled={isOffline || createSubtaskMutation.isPending}
                className="h-11"
              />
              <Button
                type="submit"
                variant="secondary"
                className="min-h-[44px] shrink-0"
                disabled={isOffline || createSubtaskMutation.isPending || !newSubtaskTitle.trim()}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add</span>
              </Button>
            </form>
          </section>

          {/* Checklists */}
          <section aria-label="Checklists" className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-foreground">
                <CheckSquare className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Checklists ({detailQuery.data.checklists.length})</span>
              </h3>
              <Button
                variant="ghost"
                size="sm"
                className="min-h-[44px]"
                disabled={isOffline}
                onClick={() => setShowAddChecklist((prev) => !prev)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New checklist</span>
              </Button>
            </div>

            {showAddChecklist ? (
              <form onSubmit={(e) => void handleAddChecklist(e)} className="flex gap-2">
                <Input
                  value={newChecklistTitle}
                  onChange={(e) => setNewChecklistTitle(e.target.value)}
                  placeholder="Checklist title (e.g. Delivery QA)"
                  aria-label="New checklist title"
                  className="h-11"
                  autoFocus
                />
                <Button
                  type="submit"
                  variant="primary"
                  className="min-h-[44px] shrink-0"
                  disabled={checklistMuts.addChecklist.isPending || !newChecklistTitle.trim()}
                >
                  Create
                </Button>
              </form>
            ) : null}

            {detailQuery.data.checklists.length > 0 ? (
              <div className="space-y-3">
                {detailQuery.data.checklists.map((cl) => {
                  const doneCount = cl.items.filter((i) => i.is_completed).length;
                  return (
                    <div
                      key={cl.id}
                      className="rounded-sm border border-border bg-secondary/35 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-semibold text-foreground">
                          {cl.title}{' '}
                          <span className="font-normal text-muted-foreground tabular-nums">
                            ({doneCount}/{cl.items.length})
                          </span>
                        </p>
                        <button
                          type="button"
                          aria-label={`Delete checklist ${cl.title}`}
                          disabled={isOffline}
                          onClick={() =>
                            setChecklistToDelete({
                              id: cl.id,
                              title: cl.title,
                              itemCount: cl.items.length,
                            })
                          }
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-pill-danger-text"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      {cl.items.length > 0 ? (
                        <ul className="space-y-1">
                          {cl.items.map((clItem) => (
                            <li key={clItem.id} className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={clItem.is_completed}
                                disabled={isOffline}
                                onClick={() =>
                                  checklistMuts.toggleItem.mutate({
                                    itemId: clItem.id,
                                    isCompleted: !clItem.is_completed,
                                  })
                                }
                                className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-xs text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <span
                                  className={cn(
                                    'flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border',
                                    clItem.is_completed
                                      ? 'border-green-600 bg-green-600 text-white'
                                      : 'border-muted-foreground/75 bg-card',
                                  )}
                                >
                                  {clItem.is_completed ? (
                                    <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                                  ) : null}
                                </span>
                                <span
                                  className={cn(
                                    'text-[13px] text-foreground',
                                    clItem.is_completed && 'line-through text-muted-foreground',
                                  )}
                                >
                                  {clItem.title}
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${clItem.title}`}
                                disabled={isOffline}
                                onClick={() => checklistMuts.removeItem.mutate(clItem.id)}
                                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-faint hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <X className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      <form
                        onSubmit={(e) => void handleAddChecklistItem(e, cl.id)}
                        className="flex gap-2 pt-1"
                      >
                        <Input
                          value={newItemByChecklist[cl.id] ?? ''}
                          onChange={(e) =>
                            setNewItemByChecklist((prev) => ({
                              ...prev,
                              [cl.id]: e.target.value,
                            }))
                          }
                          placeholder="Add checklist item…"
                          aria-label={`Add item to ${cl.title}`}
                          disabled={isOffline}
                          className="h-11 text-[13px]"
                        />
                        <Button
                          type="submit"
                          variant="secondary"
                          size="sm"
                          className="min-h-[44px] shrink-0"
                          disabled={
                            isOffline || !(newItemByChecklist[cl.id] ?? '').trim()
                          }
                        >
                          Add
                        </Button>
                      </form>
                    </div>
                  );
                })}
              </div>
            ) : !showAddChecklist ? (
              <p className="text-meta text-faint">No checklists added yet.</p>
            ) : null}
          </section>

          {/* Blocking Dependencies */}
          <section aria-label="Blocking dependencies" className="space-y-2.5 border-t border-border pt-4">
            <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-foreground">
              <Link2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Blocked by ({detailQuery.data.dependencies.length})</span>
            </h3>

            {detailQuery.data.dependencies.length > 0 ? (
              <ul className="space-y-1.5">
                {detailQuery.data.dependencies.map((dep) => {
                  const target = taskById.get(dep.depends_on_task_id);
                  return (
                    <li
                      key={dep.id}
                      className="flex items-center justify-between gap-2 rounded-sm bg-secondary/50 px-3 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => target && onSelectOtherTask?.(target.id)}
                        className="inline-flex min-h-[44px] min-w-0 flex-1 items-center rounded-xs text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <p className="truncate text-[13px] font-semibold text-foreground">
                          {target?.title ?? 'Linked task'}
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {target ? <StatusBadge domain="task" status={target.status} /> : null}
                        <button
                          type="button"
                          aria-label="Remove blocking dependency"
                          disabled={isOffline}
                          onClick={() => depMuts.removeDependency.mutate(dep.id)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-faint hover:bg-secondary hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-pill-danger-text"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-meta text-faint">No blocking dependencies.</p>
            )}

            {availableDependencyOptions.length > 0 ? (
              <form onSubmit={(e) => void handleAddDependency(e)} className="flex gap-2">
                <select
                  aria-label="Select blocking task"
                  value={selectedDepTaskId}
                  onChange={(e) => setSelectedDepTaskId(e.target.value)}
                  disabled={isOffline}
                  className={SELECT_CLASSES}
                >
                  <option value="">Add blocking task…</option>
                  {availableDependencyOptions.slice(0, 60).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({TASK_STATUS_META[t.status as TaskStatus]?.label ?? t.status})
                    </option>
                  ))}
                </select>
                <Button
                  type="submit"
                  variant="secondary"
                  className="min-h-[44px] shrink-0"
                  disabled={isOffline || !selectedDepTaskId || depMuts.addDependency.isPending}
                >
                  Link
                </Button>
              </form>
            ) : null}
          </section>

          {/* Comments */}
          <section aria-label="Comments" className="space-y-3 border-t border-border pt-4">
            <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-foreground">
              <MessageSquare className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Comments ({detailQuery.data.comments.length})</span>
            </h3>

            {detailQuery.data.comments.length > 0 ? (
              <ul className="space-y-2">
                {detailQuery.data.comments.map((comment) => {
                  const author = comment.user_id
                    ? (founderNameById.get(comment.user_id) ?? 'Founder')
                    : 'Founder';
                  const isOwn = comment.user_id === currentUserId;
                  return (
                    <li
                      key={comment.id}
                      className="rounded-sm bg-secondary/45 px-3 py-2.5 text-[13px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{author}</span>
                        <div className="flex items-center gap-1">
                          <span className="text-[12px] text-faint">
                            {formatRelativeTimestamp(comment.created_at, boundaries.timeZone)}
                          </span>
                          {isOwn ? (
                            <button
                              type="button"
                              aria-label="Delete comment"
                              disabled={isOffline}
                              onClick={() => setCommentToDelete({ id: comment.id })}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-faint hover:bg-secondary hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-pill-danger-text"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-foreground/90">
                        {comment.content}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-meta text-faint">No comments yet. Leave a note for your co-founder.</p>
            )}

            <form onSubmit={(e) => void handleAddComment(e)} className="flex gap-2">
              <Input
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Write a comment…"
                aria-label="Write a comment"
                disabled={isOffline || commentMuts.addComment.isPending}
                className="h-11"
              />
              <Button
                type="submit"
                variant="primary"
                className="min-h-[44px] shrink-0"
                disabled={isOffline || commentMuts.addComment.isPending || !newComment.trim()}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Post</span>
              </Button>
            </form>
          </section>

          {/* Activity Timeline */}
          <section aria-label="Activity timeline" className="space-y-2.5 border-t border-border pt-4">
            <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-foreground">
              <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>Activity ({detailQuery.data.activity.length})</span>
            </h3>

            {detailQuery.data.activity.length > 0 ? (
              <ul className="space-y-2">
                {detailQuery.data.activity.slice(0, 15).map((event) => (
                  <li
                    key={event.id}
                    className="flex items-start justify-between gap-3 text-[12px] text-muted-foreground"
                  >
                    <span>{formatActivityMessage(event, founderNameById)}</span>
                    <span className="shrink-0 text-[12px] text-faint tabular-nums">
                      {formatRelativeTimestamp(event.created_at, boundaries.timeZone)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-meta text-faint">No activity recorded yet.</p>
            )}
          </section>
        </>
      ) : null}

      {/* Confirmed soft delete dialog */}
      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={async () => {
          await deleteMutation.mutateAsync({ taskId: task.id, title: task.title });
          setDeleteDialogOpen(false);
          onDeleted();
        }}
        title="Delete this task?"
        description="The task will be removed from active views while preserving audit history. Completed or cancelled status is preferred if you want to keep it visible."
        confirmLabel="Delete task"
        tone="destructive"
        isLoading={deleteMutation.isPending}
      />

      {/* Confirmed checklist delete dialog */}
      <ConfirmDialog
        open={Boolean(checklistToDelete)}
        onClose={() => setChecklistToDelete(null)}
        onConfirm={async () => {
          if (!checklistToDelete) return;
          await checklistMuts.removeChecklist.mutateAsync(checklistToDelete.id);
          setChecklistToDelete(null);
        }}
        title={checklistToDelete ? `Delete checklist “${checklistToDelete.title}”?` : 'Delete checklist?'}
        description={
          checklistToDelete && checklistToDelete.itemCount > 0
            ? `This will permanently remove this checklist and its ${checklistToDelete.itemCount} ${checklistToDelete.itemCount === 1 ? 'item' : 'items'}.`
            : 'This checklist will be permanently removed from this task.'
        }
        confirmLabel="Delete checklist"
        tone="destructive"
        isLoading={checklistMuts.removeChecklist.isPending}
      />

      {/* Confirmed comment delete dialog */}
      <ConfirmDialog
        open={Boolean(commentToDelete)}
        onClose={() => setCommentToDelete(null)}
        onConfirm={async () => {
          if (!commentToDelete) return;
          await commentMuts.removeComment.mutateAsync(commentToDelete.id);
          setCommentToDelete(null);
        }}
        title="Delete this comment?"
        description="This comment will be removed from the task discussion."
        confirmLabel="Delete comment"
        tone="destructive"
        isLoading={commentMuts.removeComment.isPending}
      />
    </div>
  );
}
