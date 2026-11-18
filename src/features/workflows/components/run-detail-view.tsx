import * as React from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  History,
  Layers,
  Pause,
  Play,
  SkipForward,
  User,
  XCircle,
} from 'lucide-react';

import {
  ConfirmDialog,
  DetailSkeleton,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  PriorityPill,
  ProgressBar,
  StatusBadge,
  useToast,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ProfileRow } from '@/providers/session-provider';
import { WORKFLOW_STEP_STATUS_META } from '@/schemas/enums';
import {
  WORKFLOW_STEP_STATUSES,
  formatWorkflowEventLabel,
  type WorkflowRunStatus,
  type WorkflowStepStatus,
} from '@/schemas/workflows.schema';
import type { WorkflowRunTaskRow } from '@/services/workflows.service';
import {
  useUpdateWorkflowRunStageStatus,
  useUpdateWorkflowRunStatus,
  useUpdateWorkflowRunTask,
  useWorkflowRunDetail,
} from '../hooks/use-workflows';
import {
  dateInputToIso,
  formatWorkflowDateTime,
  isRunTaskOverdue,
  toDateInputValue,
} from './workflow-date-utils';

export interface RunDetailViewProps {
  organizationId: string;
  userId: string;
  runId: string;
  orgMembers: readonly ProfileRow[];
  todayKey: string;
  timeZone: string;
  onBack: () => void;
}

type RunSubTab = 'stages' | 'events';

const INLINE_SELECT_CLASS =
  'h-11 rounded-sm border border-input bg-card px-3 text-[13px] font-medium text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

/**
 * Live Workflow Run Execution Detail (Epic 2B — User Story WF-02).
 * Executes isolated `workflow_run_stages` & `workflow_run_tasks` snapshots
 * and displays the immutable `workflow_run_events` timeline.
 */
export function RunDetailView({
  organizationId,
  userId,
  runId,
  orgMembers,
  todayKey,
  timeZone,
  onBack,
}: RunDetailViewProps) {
  const toast = useToast();
  const detailQuery = useWorkflowRunDetail(organizationId, runId);

  const [subTab, setSubTab] = React.useState<RunSubTab>('stages');
  const [confirmAction, setConfirmAction] = React.useState<'complete' | 'cancel' | null>(null);

  const updateRunStatusMutation = useUpdateWorkflowRunStatus(organizationId, runId, userId);
  const updateStageStatusMutation = useUpdateWorkflowRunStageStatus(organizationId, runId, userId);
  const updateTaskMutation = useUpdateWorkflowRunTask(organizationId, runId, userId);

  const memberById = React.useMemo(() => {
    const map = new Map<string, ProfileRow>();
    for (const member of orgMembers) {
      map.set(member.id, member);
    }
    return map;
  }, [orgMembers]);

  const detail = detailQuery.data;

  const subTabOptions: FilterChipOption<RunSubTab>[] = React.useMemo(
    () => [
      { value: 'stages', label: 'Stages & Tasks', count: detail?.stages.length ?? 0 },
      { value: 'events', label: 'Event Timeline', count: detail?.events.length ?? 0 },
    ],
    [detail],
  );

  if (detailQuery.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader title="Workflow run" onBack={onBack} backLabel="Back to active runs" />
        <DetailSkeleton />
      </div>
    );
  }

  if (detailQuery.isError || !detail) {
    return (
      <div className="space-y-5">
        <PageHeader title="Workflow run" onBack={onBack} backLabel="Back to active runs" />
        <ErrorState
          title="Unable to load workflow run"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const { run, templateName, versionNumber, stages, events, progress } = detail;
  const currentStatus = run.status as WorkflowRunStatus;
  const isTerminal = currentStatus === 'completed' || currentStatus === 'cancelled';

  const handleRunStatusTransition = async (nextStatus: WorkflowRunStatus) => {
    try {
      await updateRunStatusMutation.mutateAsync({
        oldStatus: currentStatus,
        nextStatus,
      });
      setConfirmAction(null);
      toast.success(
        nextStatus === 'paused'
          ? 'Workflow run paused'
          : nextStatus === 'active'
            ? 'Workflow run resumed'
            : nextStatus === 'completed'
              ? 'Workflow run completed'
              : 'Workflow run cancelled',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update run status.');
    }
  };

  const handleTaskUpdate = async (
    task: WorkflowRunTaskRow,
    stageContext: { id: string; name: string; status: string },
    patch: {
      status?: WorkflowStepStatus;
      assigned_to?: string | null;
      due_date?: string | null;
    },
  ) => {
    try {
      await updateTaskMutation.mutateAsync({
        task,
        input: patch,
        stageContext,
      });
      if (patch.status) {
        toast.success(
          `"${task.title}" marked ${WORKFLOW_STEP_STATUS_META[patch.status].label.toLowerCase()}`,
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update run task.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={run.name}
        subtitle={`${templateName}${versionNumber ? ` · v${versionNumber}` : ''}`}
        onBack={onBack}
        backLabel="Back to active runs"
        badge={<StatusBadge domain="workflow_run" status={currentStatus} />}
        actions={
          !isTerminal ? (
            <div className="flex flex-wrap items-center gap-2">
              {currentStatus === 'active' ? (
                <Button
                  variant="secondary"
                  disabled={updateRunStatusMutation.isPending}
                  onClick={() => void handleRunStatusTransition('paused')}
                  className="min-h-[44px]"
                >
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Pause</span>
                </Button>
              ) : (
                <Button
                  variant="tinted"
                  disabled={updateRunStatusMutation.isPending}
                  onClick={() => void handleRunStatusTransition('active')}
                  className="min-h-[44px]"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Resume</span>
                </Button>
              )}

              <Button
                variant="primary"
                disabled={updateRunStatusMutation.isPending}
                onClick={() => setConfirmAction('complete')}
                className="min-h-[44px]"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Complete</span>
              </Button>

              <Button
                variant="secondary"
                disabled={updateRunStatusMutation.isPending}
                onClick={() => setConfirmAction('cancel')}
                className="min-h-[44px] text-red-600 hover:bg-pill-danger dark:text-pill-danger-text"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Cancel</span>
              </Button>
            </div>
          ) : null
        }
      />

      {/* Run Progress Overview Card */}
      <section className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5">
        {run.description ? (
          <p className="mb-4 max-w-3xl text-body text-muted-foreground whitespace-pre-wrap">
            {run.description}
          </p>
        ) : null}

        <ProgressBar
          value={progress.percentage}
          label="Execution progress"
          meta={`${progress.resolved} / ${progress.total} ${progress.total === 1 ? 'task' : 'tasks'} resolved`}
          showPercent
          ariaLabel={`Workflow run progress: ${progress.resolved} of ${progress.total} tasks resolved (${progress.percentage}%)`}
        />

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/70 pt-3 text-caption text-muted-foreground tabular-nums">
          <span>
            <strong className="font-semibold text-foreground">{progress.completed}</strong>{' '}
            completed
          </span>
          {progress.skipped > 0 ? (
            <span>
              <strong className="font-semibold text-foreground">{progress.skipped}</strong> skipped
            </span>
          ) : null}
          {progress.blocked > 0 ? (
            <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-pill-danger-text">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{progress.blocked} blocked</span>
            </span>
          ) : null}
          {run.started_at ? (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Started {formatWorkflowDateTime(run.started_at, timeZone)}</span>
            </span>
          ) : null}
          {run.completed_at ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-green-700 dark:text-green-300">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Completed {formatWorkflowDateTime(run.completed_at, timeZone)}</span>
            </span>
          ) : null}
        </div>
      </section>

      {/* Stages vs Event Timeline Toggle */}
      <FilterChips
        options={subTabOptions}
        value={subTab}
        onChange={setSubTab}
        activeTone="lime"
        ariaLabel="Workflow run sections"
      />

      {subTab === 'stages' ? (
        stages.length === 0 ? (
          <EmptyState
            icon={Layers}
            iconTint="neutral"
            title="No stages snapshotted"
            description="This workflow run has no execution stages."
          />
        ) : (
          <ol className="space-y-4">
            {stages.map((stage, stageIdx) => {
              const stageProgress = stage.tasks.filter(
                (t) => t.status === 'completed' || t.status === 'skipped',
              ).length;

              return (
                <li
                  key={stage.id}
                  className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-green-900 text-[13px] font-bold text-white tabular-nums"
                      >
                        {String(stageIdx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[16px] font-semibold text-foreground">
                            {stage.name}
                          </h3>
                          <StatusBadge domain="workflow_step" status={stage.status} />
                          <span className="text-caption text-muted-foreground tabular-nums">
                            {stageProgress}/{stage.tasks.length}
                          </span>
                        </div>
                        {stage.description ? (
                          <p className="mt-0.5 text-meta text-muted-foreground">
                            {stage.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {!isTerminal ? (
                      <select
                        aria-label={`Stage status for ${stage.name}`}
                        value={stage.status}
                        disabled={updateStageStatusMutation.isPending}
                        onChange={(e) =>
                          void updateStageStatusMutation
                            .mutateAsync({
                              stageId: stage.id,
                              stageName: stage.name,
                              oldStatus: stage.status as WorkflowStepStatus,
                              nextStatus: e.target.value as WorkflowStepStatus,
                            })
                            .catch((err: unknown) => {
                              toast.error(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to update stage status.',
                              );
                            })
                        }
                        className={INLINE_SELECT_CLASS}
                      >
                        {WORKFLOW_STEP_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {WORKFLOW_STEP_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>

                  {/* Stage Run Tasks */}
                  <ul className="mt-4 space-y-2.5 border-t border-border/70 pt-3">
                    {stage.tasks.map((task) => {
                      const taskStatus = task.status as WorkflowStepStatus;
                      const isDone = taskStatus === 'completed';
                      const isSkipped = taskStatus === 'skipped';
                      const overdue = isRunTaskOverdue(
                        task.due_date,
                        taskStatus,
                        timeZone,
                        todayKey,
                      );

                      return (
                        <li
                          key={task.id}
                          className="flex flex-col gap-3 rounded-sm bg-background/70 p-3.5 dark:bg-secondary/60 lg:flex-row lg:items-center lg:justify-between"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2">
                            <button
                              type="button"
                              disabled={isTerminal || updateTaskMutation.isPending}
                              onClick={() =>
                                void handleTaskUpdate(
                                  task,
                                  { id: stage.id, name: stage.name, status: stage.status },
                                  { status: isDone ? 'pending' : 'completed' },
                                )
                              }
                              aria-label={
                                isDone
                                  ? `Mark "${task.title}" pending`
                                  : `Mark "${task.title}" completed`
                              }
                              className="inline-flex h-11 w-11 shrink-0 -ml-2 -mt-1.5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                            >
                              {isDone ? (
                                <CheckCircle2
                                  className="h-5 w-5 text-green-600 dark:text-green-300"
                                  aria-hidden="true"
                                />
                              ) : isSkipped ? (
                                <SkipForward className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                              ) : (
                                <Circle className="h-5 w-5" aria-hidden="true" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={cn(
                                    'text-[14px] font-semibold',
                                    isDone || isSkipped
                                      ? 'text-muted-foreground line-through'
                                      : 'text-foreground',
                                  )}
                                >
                                  {task.title}
                                </span>
                                <PriorityPill priority={task.priority} />
                                <StatusBadge domain="workflow_step" status={taskStatus} />
                              </div>
                              {task.description ? (
                                <p className="mt-0.5 text-caption text-muted-foreground">
                                  {task.description}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          {/* Per-task Status, Founder Owner & Due Date Controls */}
                          <div className="flex flex-wrap items-center gap-2 pl-9 lg:pl-0">
                            <select
                              aria-label={`Status for ${task.title}`}
                              value={taskStatus}
                              disabled={isTerminal || updateTaskMutation.isPending}
                              onChange={(e) =>
                                void handleTaskUpdate(
                                  task,
                                  { id: stage.id, name: stage.name, status: stage.status },
                                  { status: e.target.value as WorkflowStepStatus },
                                )
                              }
                              className={INLINE_SELECT_CLASS}
                            >
                              {WORKFLOW_STEP_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {WORKFLOW_STEP_STATUS_META[st].label}
                                </option>
                              ))}
                            </select>

                            <div className="relative flex items-center">
                              <User
                                aria-hidden="true"
                                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-faint"
                              />
                              <select
                                aria-label={`Assignee for ${task.title}`}
                                value={task.assigned_to ?? ''}
                                disabled={isTerminal || updateTaskMutation.isPending}
                                onChange={(e) =>
                                  void handleTaskUpdate(
                                    task,
                                    { id: stage.id, name: stage.name, status: stage.status },
                                    { assigned_to: e.target.value || null },
                                  )
                                }
                                className={cn(INLINE_SELECT_CLASS, 'pl-8')}
                              >
                                <option value="">Unassigned</option>
                                {orgMembers.map((member) => (
                                  <option key={member.id} value={member.id}>
                                    {member.full_name ?? member.email ?? 'Founder'}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="relative flex items-center">
                              <Calendar
                                aria-hidden="true"
                                className={cn(
                                  'pointer-events-none absolute left-2.5 h-3.5 w-3.5',
                                  overdue
                                    ? 'text-red-600 dark:text-pill-danger-text'
                                    : 'text-faint',
                                )}
                              />
                              <input
                                type="date"
                                aria-label={`Due date for ${task.title}`}
                                value={toDateInputValue(task.due_date, timeZone)}
                                disabled={isTerminal || updateTaskMutation.isPending}
                                onChange={(e) =>
                                  void handleTaskUpdate(
                                    task,
                                    { id: stage.id, name: stage.name, status: stage.status },
                                    { due_date: dateInputToIso(e.target.value) },
                                  )
                                }
                                className={cn(
                                  INLINE_SELECT_CLASS,
                                  'pl-8 tabular-nums',
                                  overdue &&
                                    'border-red-600 text-red-600 dark:text-pill-danger-text',
                                )}
                              />
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ol>
        )
      ) : events.length === 0 ? (
        <EmptyState
          icon={History}
          iconTint="neutral"
          title="No events recorded yet"
          description="Every status change, assignment, and milestone logs automatically here."
        />
      ) : (
        <ol className="relative space-y-3 before:absolute before:bottom-4 before:left-[19px] before:top-4 before:w-px before:bg-border">
          {events.map((event) => {
            const actor = event.created_by ? memberById.get(event.created_by) : null;
            const actorName = actor?.full_name ?? actor?.email ?? 'Founder';
            const initials = initialsOf(actor?.full_name, actor?.email);

            return (
              <li key={event.id} className="relative flex items-start gap-3.5">
                <span
                  aria-hidden="true"
                  className="relative z-10 mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-background bg-accent text-caption font-bold text-accent-foreground"
                >
                  {initials}
                </span>

                <div className="min-w-0 flex-1 rounded-md bg-card p-4 shadow-card dark:border dark:border-border">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-caption font-semibold text-foreground">
                      {formatWorkflowEventLabel(event.event_type)}
                    </span>
                    <span className="text-caption text-muted-foreground tabular-nums">
                      {formatWorkflowDateTime(event.created_at, timeZone)}
                    </span>
                  </div>
                  {event.description ? (
                    <p className="mt-2 text-body text-foreground">{event.description}</p>
                  ) : null}
                  <p className="mt-1 text-caption text-muted-foreground">By {actorName}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {/* Confirm Complete / Cancel Run */}
      <ConfirmDialog
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction === 'complete') {
            return handleRunStatusTransition('completed');
          }
          if (confirmAction === 'cancel') {
            return handleRunStatusTransition('cancelled');
          }
        }}
        title={
          confirmAction === 'complete' ? 'Mark workflow run completed?' : 'Cancel workflow run?'
        }
        description={
          confirmAction === 'complete'
            ? 'Completing this run closes it cleanly and records a completion event in the audit log.'
            : 'Cancelling stops execution and preserves all recorded run events for audit.'
        }
        confirmLabel={confirmAction === 'complete' ? 'Complete run' : 'Cancel run'}
        tone={confirmAction === 'cancel' ? 'destructive' : 'primary'}
        isLoading={updateRunStatusMutation.isPending}
      />
    </div>
  );
}
