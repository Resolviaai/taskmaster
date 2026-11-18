import * as React from 'react';
import { AlertTriangle, Calendar, Sparkles, UserCheck } from 'lucide-react';

import { ModalSheet, PriorityPill } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { evaluateTaskPriority } from '@/lib/priority-engine';
import { cn } from '@/lib/utils';
import {
  AI_PRIORITY_LEVEL_META,
  TASK_PRIORITIES,
  TASK_TYPES,
  TASK_TYPE_META,
  type TaskPriority,
  type TaskType,
} from '@/schemas/enums';
import {
  quickAddTaskSchema,
  type QuickAddTaskInput,
} from '@/schemas/tasks.schema';
import type {
  AvailabilityEntryRow,
  FounderMember,
  TaskClientOption,
  TaskProjectOption,
} from '@/services/tasks.service';
import {
  computeAssigneeUnavailability,
  datetimeLocalValueToIso,
  isoToDatetimeLocalValue,
} from '@/features/tasks/utils/task-helpers';

export interface QuickAddSheetProps {
  open: boolean;
  onClose: () => void;
  currentUserId: string | null;
  founders: readonly FounderMember[];
  clients: readonly TaskClientOption[];
  projects: readonly TaskProjectOption[];
  availability: readonly AvailabilityEntryRow[];
  supportsExtendedSchema: boolean;
  isSubmitting: boolean;
  isOffline?: boolean;
  onSubmit: (
    input: QuickAddTaskInput,
    clientStatus: TaskClientOption['status'] | null,
  ) => Promise<void>;
}

function buildPresetDatetime(daysAhead: number, hour: number, minute: number): string {
  const target = new Date();
  target.setDate(target.getDate() + daysAhead);
  target.setHours(hour, minute, 0, 0);
  return isoToDatetimeLocalValue(target.toISOString());
}

export function QuickAddSheet({
  open,
  onClose,
  currentUserId,
  founders,
  clients,
  projects,
  availability,
  supportsExtendedSchema,
  isSubmitting,
  isOffline = false,
  onSubmit,
}: QuickAddSheetProps) {
  const titleInputRef = React.useRef<HTMLInputElement>(null);

  const [title, setTitle] = React.useState('');
  const [dueLocal, setDueLocal] = React.useState('');
  const [priority, setPriority] = React.useState<TaskPriority>('medium');
  const [taskType, setTaskType] = React.useState<TaskType>('general');
  const [estimatedMinutes, setEstimatedMinutes] = React.useState('');
  const [assigneeIds, setAssigneeIds] = React.useState<string[]>([]);
  const [clientId, setClientId] = React.useState('');
  const [projectId, setProjectId] = React.useState('');
  const [isPromised, setIsPromised] = React.useState(false);
  const [description, setDescription] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Reset form cleanly when opened
  React.useEffect(() => {
    if (!open) return;
    setTitle('');
    setDueLocal('');
    setPriority('medium');
    setTaskType('general');
    setEstimatedMinutes('');
    setAssigneeIds(currentUserId ? [currentUserId] : []);
    setClientId('');
    setProjectId('');
    setIsPromised(false);
    setDescription('');
    setErrorMsg(null);

    const timer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, currentUserId]);

  const dueIso = React.useMemo(() => datetimeLocalValueToIso(dueLocal), [dueLocal]);

  const selectedClient = React.useMemo(
    () => clients.find((c) => c.id === clientId) ?? null,
    [clients, clientId],
  );

  const filteredProjects = React.useMemo(() => {
    if (!clientId) return projects;
    return projects.filter((p) => p.clientId === clientId || p.clientId === null);
  }, [projects, clientId]);

  const unavailability = React.useMemo(
    () => computeAssigneeUnavailability(assigneeIds, availability, dueIso),
    [assigneeIds, availability, dueIso],
  );

  const livePreview = React.useMemo(() => {
    if (!title.trim()) return null;
    const est = estimatedMinutes ? Number(estimatedMinutes) : null;
    return evaluateTaskPriority({
      title: title.trim(),
      description: description.trim() || null,
      status: 'todo',
      currentPriority: priority,
      taskType,
      dueAt: dueIso,
      estimatedMinutes: est && Number.isFinite(est) && est > 0 ? est : null,
      hasClient: Boolean(clientId),
      clientStatus: selectedClient?.status ?? null,
      isPromisedCommitment: isPromised,
      assigneeUnavailableHours: unavailability.hours,
    });
  }, [
    title,
    description,
    priority,
    taskType,
    dueIso,
    estimatedMinutes,
    clientId,
    selectedClient,
    isPromised,
    unavailability.hours,
  ]);

  const toggleAssignee = (uid: string) => {
    setAssigneeIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload: QuickAddTaskInput = {
      title,
      description: description || undefined,
      status: 'todo',
      priority,
      task_type: taskType,
      due_at: dueIso,
      estimated_minutes: estimatedMinutes ? Number(estimatedMinutes) : null,
      assignee_ids: assigneeIds,
      client_id: supportsExtendedSchema && clientId ? clientId : null,
      project_id: supportsExtendedSchema && projectId ? projectId : null,
      is_promised_commitment: isPromised,
    };

    const parsed = quickAddTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please review the fields and try again.');
      return;
    }

    try {
      await onSubmit(payload, selectedClient?.status ?? null);
      onClose();
    } catch {
      // Error toast is already surfaced by mutation hook
    }
  };

  const unavailableFounderNames = React.useMemo(() => {
    const names = new Set<string>();
    for (const entry of unavailability.entries) {
      const member = founders.find((f) => f.userId === entry.user_id);
      names.add(member?.fullName ?? member?.email ?? 'Assigned founder');
    }
    return [...names];
  }, [unavailability.entries, founders]);

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="New task"
      description="Capture a commitment with owner, deadline, and AI priority check."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {livePreview ? (
            <div className="flex items-center gap-2 text-meta text-muted-foreground">
              <Sparkles className="h-4 w-4 text-green-600 dark:text-green-300 shrink-0" aria-hidden="true" />
              <span>AI suggests</span>
              <Badge variant={AI_PRIORITY_LEVEL_META[livePreview.level].tone}>
                {livePreview.level} · {livePreview.score}
              </Badge>
            </div>
          ) : (
            <span className="text-meta text-faint">Creates in To do</span>
          )}
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="quick-add-task-form"
              variant="primary"
              disabled={isSubmitting || isOffline || !title.trim()}
            >
              {isSubmitting ? 'Saving…' : 'Create task'}
            </Button>
          </div>
        </div>
      }
    >
      <form id="quick-add-task-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4 pb-6">
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {errorMsg}
          </div>
        ) : null}

        {/* Title */}
        <div>
          <label htmlFor="quick-task-title" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Task title
          </label>
          <Input
            ref={titleInputRef}
            id="quick-task-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Send BlockEdge crypto edit sample"
            maxLength={200}
            required
          />
        </div>

        {/* Priority selector */}
        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Priority
          </span>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Task priority">
            {TASK_PRIORITIES.map((level) => {
              const active = priority === level;
              return (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPriority(level)}
                  className={cn(
                    'flex min-h-[44px] items-center justify-center rounded-sm border px-2 transition-all duration-150',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-green-600 bg-accent/60 shadow-card dark:border-green-400'
                      : 'border-border bg-card hover:bg-secondary',
                  )}
                >
                  <PriorityPill priority={level} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Due date & quick presets */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="quick-task-due" className="text-[13px] font-semibold text-foreground">
                Due date &amp; time
              </label>
              {dueLocal ? (
                <button
                  type="button"
                  onClick={() => setDueLocal('')}
                  className="inline-flex min-h-[44px] items-center rounded-xs px-2 text-[12px] font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Clear
                </button>
              ) : null}
            </div>
            <Input
              id="quick-task-due"
              type="datetime-local"
              value={dueLocal}
              onChange={(e) => setDueLocal(e.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setDueLocal(buildPresetDatetime(0, 18, 0))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-secondary px-3.5 text-[12px] font-medium text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Today 6 PM
              </button>
              <button
                type="button"
                onClick={() => setDueLocal(buildPresetDatetime(1, 11, 0))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-secondary px-3.5 text-[12px] font-medium text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Tomorrow 11 AM
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="quick-task-est" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Estimated duration (minutes)
            </label>
            <Input
              id="quick-task-est"
              type="number"
              min={5}
              max={10080}
              step={5}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              placeholder="e.g. 60"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[30, 60, 120, 240].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setEstimatedMinutes(String(mins))}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-secondary px-3.5 text-[12px] font-medium text-foreground tabular-nums hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {mins < 60 ? `${mins}m` : `${mins / 60}h`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Client Commitment toggle */}
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-sm border border-border bg-secondary/50 px-3.5 py-2.5 transition-colors hover:bg-secondary">
          <input
            type="checkbox"
            checked={isPromised}
            onChange={(e) => setIsPromised(e.target.checked)}
            className="mt-0.5 h-5 w-5 rounded border-input accent-green-700"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-foreground">
              Promised commitment to a client
            </span>
            <span className="block text-[12px] text-muted-foreground">
              Flags this for AI escalation guard so promised samples or deliveries never slip.
            </span>
          </span>
        </label>

        {/* Assignees */}
        {founders.length > 0 ? (
          <div>
            <span className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Assign to founder
            </span>
            <div className="flex flex-wrap gap-2">
              {founders.map((founder) => {
                const selected = assigneeIds.includes(founder.userId);
                const label = founder.fullName ?? founder.email ?? 'Founder';
                return (
                  <button
                    key={founder.userId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleAssignee(founder.userId)}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selected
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

            {unavailability.entries.length > 0 ? (
              <div
                role="status"
                className="mt-2 flex items-start gap-2 rounded-sm bg-pill-warn px-3 py-2 text-[12px] font-medium text-pill-warn-text"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {unavailableFounderNames.join(' & ')}{' '}
                  {unavailableFounderNames.length === 1 ? 'has' : 'have'} scheduled unavailability
                  overlapping this window
                  {unavailability.entries[0]?.reason ? ` (${unavailability.entries[0].reason})` : ''}.
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Type + optional Client/Project (when 0005 supported) */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="quick-task-type" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Category
            </label>
            <select
              id="quick-task-type"
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as TaskType)}
              className="flex h-12 w-full rounded-sm border border-input bg-card px-3 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {TASK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TASK_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </div>

          {supportsExtendedSchema && clients.length > 0 ? (
            <div>
              <label htmlFor="quick-task-client" className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Client (optional)
              </label>
              <select
                id="quick-task-client"
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setProjectId('');
                }}
                className="flex h-12 w-full rounded-sm border border-input bg-card px-3 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="">No client linked</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        {supportsExtendedSchema && filteredProjects.length > 0 ? (
          <div>
            <label htmlFor="quick-task-project" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Project (optional)
            </label>
            <select
              id="quick-task-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="flex h-12 w-full rounded-sm border border-input bg-card px-3 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">No project linked</option>
              {filteredProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {/* Optional Notes */}
        <div>
          <label htmlFor="quick-task-desc" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Context / notes (optional)
          </label>
          <textarea
            id="quick-task-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief context or deliverable notes…"
            className="w-full rounded-sm border border-input bg-card px-3.5 py-2.5 text-body text-foreground placeholder:text-faint focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </form>
    </ModalSheet>
  );
}
