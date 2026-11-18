import * as React from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CopyPlus,
  Layers,
  Lock,
  Pencil,
  Play,
  Plus,
  Rocket,
  Trash2,
} from 'lucide-react';

import {
  ConfirmDialog,
  DetailSkeleton,
  EmptyState,
  ErrorState,
  ModalSheet,
  PageHeader,
  PriorityPill,
  StatusBadge,
  useToast,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { TASK_PRIORITY_META } from '@/schemas/enums';
import {
  TASK_PRIORITIES,
  canPublishTemplateVersion,
  createWorkflowStageSchema,
  createWorkflowStageTaskSchema,
  type CreateWorkflowStageInput,
  type CreateWorkflowStageTaskInput,
  type CreateWorkflowTemplateInput,
  type TaskPriority,
} from '@/schemas/workflows.schema';
import type {
  WorkflowStageRow,
  WorkflowStageTaskRow,
} from '@/services/workflows.service';
import {
  useCreateTemplateVersion,
  useCreateWorkflowStage,
  useCreateWorkflowStageTask,
  useDeleteWorkflowStage,
  useDeleteWorkflowStageTask,
  usePublishTemplateVersion,
  useSwapWorkflowStageOrder,
  useUpdateWorkflowStage,
  useUpdateWorkflowStageTask,
  useUpdateWorkflowTemplate,
  useWorkflowTemplateDetail,
} from '../hooks/use-workflows';
import { TemplateFormModal } from './template-form-modal';
import { formatWorkflowDateTime } from './workflow-date-utils';

export interface TemplateDetailViewProps {
  organizationId: string;
  userId: string;
  templateId: string;
  timeZone: string;
  onBack: () => void;
  onStartRunFromVersion: (versionId: string) => void;
}

const MODAL_SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[84px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

/**
 * Versioned Workflow Template Builder (Epic 2B — User Story WF-01).
 * Published versions are strictly immutable; edits happen in draft versions (`vN+1`).
 */
export function TemplateDetailView({
  organizationId,
  userId,
  templateId,
  timeZone,
  onBack,
  onStartRunFromVersion,
}: TemplateDetailViewProps) {
  const toast = useToast();
  const detailQuery = useWorkflowTemplateDetail(organizationId, templateId);

  const [selectedVersionId, setSelectedVersionId] = React.useState<string | null>(null);
  const [editTemplateOpen, setEditTemplateOpen] = React.useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = React.useState(false);
  const [stageModal, setStageModal] = React.useState<{
    open: boolean;
    editing: WorkflowStageRow | null;
  }>({ open: false, editing: null });
  const [deletingStage, setDeletingStage] = React.useState<WorkflowStageRow | null>(null);
  const [taskModal, setTaskModal] = React.useState<{
    open: boolean;
    stageId: string | null;
    editing: WorkflowStageTaskRow | null;
  }>({ open: false, stageId: null, editing: null });
  const [deletingTask, setDeletingTask] = React.useState<WorkflowStageTaskRow | null>(null);

  const updateTemplateMutation = useUpdateWorkflowTemplate(organizationId, templateId);
  const createVersionMutation = useCreateTemplateVersion(organizationId, templateId, userId);
  const publishVersionMutation = usePublishTemplateVersion(organizationId, templateId);
  const createStageMutation = useCreateWorkflowStage(organizationId);
  const updateStageMutation = useUpdateWorkflowStage(organizationId);
  const deleteStageMutation = useDeleteWorkflowStage(organizationId);
  const swapStageMutation = useSwapWorkflowStageOrder(organizationId);
  const createTaskMutation = useCreateWorkflowStageTask(organizationId);
  const updateTaskMutation = useUpdateWorkflowStageTask(organizationId);
  const deleteTaskMutation = useDeleteWorkflowStageTask(organizationId);

  const detail = detailQuery.data;

  React.useEffect(() => {
    if (!detail || detail.versions.length === 0) return;
    const stillValid = detail.versions.some((v) => v.id === selectedVersionId);
    if (!stillValid) {
      setSelectedVersionId(detail.versions[0]?.id ?? null);
    }
  }, [detail, selectedVersionId]);

  if (detailQuery.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader title="Workflow template" onBack={onBack} backLabel="Back to templates" />
        <DetailSkeleton />
      </div>
    );
  }

  if (detailQuery.isError || !detail) {
    return (
      <div className="space-y-5">
        <PageHeader title="Workflow template" onBack={onBack} backLabel="Back to templates" />
        <ErrorState
          title="Unable to load template"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const { template, versions } = detail;
  const activeVersion =
    versions.find((v) => v.id === selectedVersionId) ?? versions[0] ?? null;
  const isLocked = Boolean(activeVersion?.is_published);
  const readiness = activeVersion
    ? canPublishTemplateVersion(activeVersion.stageCount, activeVersion.taskCount)
    : { ok: false, reason: 'No version available.' };
  const nextVersionNumber = (versions[0]?.version_number ?? 0) + 1;

  const handleUpdateTemplate = async (values: CreateWorkflowTemplateInput) => {
    await updateTemplateMutation.mutateAsync(values);
    toast.success('Template details updated');
  };

  const handleCreateDraftVersion = async () => {
    try {
      const created = await createVersionMutation.mutateAsync({
        description: activeVersion
          ? `Branched from v${activeVersion.version_number}`
          : 'New draft version',
        clone_from_version_id: activeVersion?.id ?? null,
      });
      setSelectedVersionId(created.id);
      toast.success(`Created draft v${created.version_number}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create draft version.');
    }
  };

  const handlePublishVersion = async () => {
    if (!activeVersion) return;
    try {
      await publishVersionMutation.mutateAsync(activeVersion.id);
      setPublishConfirmOpen(false);
      toast.success(`Published v${activeVersion.version_number} — ready for live runs`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to publish version.');
    }
  };

  const handleMoveStage = async (index: number, direction: -1 | 1) => {
    if (!activeVersion || isLocked) return;
    const targetIdx = index + direction;
    const stageA = activeVersion.stages[index];
    const stageB = activeVersion.stages[targetIdx];
    if (!stageA || !stageB) return;

    try {
      await swapStageMutation.mutateAsync({
        templateVersionId: activeVersion.id,
        stageA: { id: stageA.id, sort_order: index },
        stageB: { id: stageB.id, sort_order: targetIdx },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reorder stage.');
    }
  };

  const handleConfirmDeleteStage = async () => {
    if (!activeVersion || !deletingStage) return;
    try {
      await deleteStageMutation.mutateAsync({
        templateVersionId: activeVersion.id,
        stageId: deletingStage.id,
      });
      toast.success(`Deleted stage "${deletingStage.name}"`);
      setDeletingStage(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete stage.');
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!activeVersion || !deletingTask) return;
    try {
      await deleteTaskMutation.mutateAsync({
        templateVersionId: activeVersion.id,
        taskId: deletingTask.id,
      });
      toast.success(`Deleted task "${deletingTask.title}"`);
      setDeletingTask(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete stage task.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={template.name}
        subtitle={template.category ?? 'Workflow blueprint'}
        onBack={onBack}
        backLabel="Back to templates"
        badge={<StatusBadge domain="workflow_template" status={template.status} />}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => setEditTemplateOpen(true)}
              className="min-h-[44px]"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Edit</span>
            </Button>
            {activeVersion?.is_published ? (
              <Button
                variant="primary"
                onClick={() => onStartRunFromVersion(activeVersion.id)}
                className="min-h-[44px]"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Start run</span>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Template Overview & Version Selector Card */}
      <section className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5">
        {template.description ? (
          <p className="mb-4 max-w-3xl text-body text-muted-foreground whitespace-pre-wrap">
            {template.description}
          </p>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Template versions">
            {versions.map((ver) => {
              const isSelected = ver.id === activeVersion?.id;
              return (
                <button
                  key={ver.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedVersionId(ver.id)}
                  className={cn(
                    'inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'bg-lime-300 text-green-900 shadow-card dark:bg-lime-300/20 dark:text-lime-300'
                      : 'bg-secondary text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span className="tabular-nums">v{ver.version_number}</span>
                  {ver.is_published ? (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <span className="text-[11px] opacity-80">Draft</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeVersion && !activeVersion.is_published ? (
              <Button
                variant="primary"
                disabled={!readiness.ok || publishVersionMutation.isPending}
                onClick={() => setPublishConfirmOpen(true)}
                className="min-h-[44px]"
              >
                <Rocket className="h-4 w-4" aria-hidden="true" />
                <span>Publish v{activeVersion.version_number}</span>
              </Button>
            ) : null}

            <Button
              variant="tinted"
              disabled={createVersionMutation.isPending}
              onClick={() => void handleCreateDraftVersion()}
              className="min-h-[44px]"
            >
              <CopyPlus className="h-4 w-4" aria-hidden="true" />
              <span>
                {createVersionMutation.isPending
                  ? 'Creating…'
                  : `New v${nextVersionNumber} draft`}
              </span>
            </Button>
          </div>
        </div>

        {/* Version lock / publish readiness notice */}
        {activeVersion ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-sm bg-secondary px-3.5 py-2.5 text-caption">
            {isLocked ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Lock className="h-4 w-4 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" />
                <span>
                  <strong className="font-semibold text-foreground">
                    v{activeVersion.version_number} is published
                  </strong>
                  {activeVersion.published_at
                    ? ` (${formatWorkflowDateTime(activeVersion.published_at, timeZone)})`
                    : ''}
                  . Published blueprints stay locked so past runs remain reproducible — create v
                  {nextVersionNumber} draft to evolve it.
                </span>
              </div>
            ) : (
              <span className="text-muted-foreground">
                <strong className="font-semibold text-foreground">
                  Draft v{activeVersion.version_number}
                </strong>{' '}
                ·{' '}
                {readiness.ok
                  ? `${activeVersion.stageCount} stages, ${activeVersion.taskCount} tasks — ready to publish.`
                  : readiness.reason}
              </span>
            )}
          </div>
        ) : null}
      </section>

      {/* Stages & Stage Tasks Builder */}
      {activeVersion ? (
        <section aria-label="Workflow stages" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-h2 text-foreground">
                Stages{' '}
                <span className="font-medium text-muted-foreground tabular-nums">
                  ({activeVersion.stageCount})
                </span>
              </h2>
              <p className="text-meta text-muted-foreground">
                Each stage snapshots into an active run when launched from this version.
              </p>
            </div>

            {!isLocked ? (
              <Button
                variant="primary"
                onClick={() => setStageModal({ open: true, editing: null })}
                className="min-h-[44px]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add stage</span>
              </Button>
            ) : null}
          </div>

          {activeVersion.stages.length === 0 ? (
            <EmptyState
              icon={Layers}
              iconTint="teal"
              title="No stages in this version"
              description={
                isLocked
                  ? 'This published version has no stages.'
                  : 'Add ordered stages (e.g., Discovery, Production, QA) and populate tasks inside each.'
              }
              actionLabel={!isLocked ? 'Add first stage' : undefined}
              onAction={!isLocked ? () => setStageModal({ open: true, editing: null }) : undefined}
            />
          ) : (
            <ol className="space-y-4">
              {activeVersion.stages.map((stage, stageIdx) => (
                <li
                  key={stage.id}
                  className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-green-900 text-[13px] font-bold text-white tabular-nums"
                      >
                        {String(stageIdx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[16px] font-semibold text-foreground">{stage.name}</h3>
                        {stage.description ? (
                          <p className="mt-0.5 text-meta text-muted-foreground">
                            {stage.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {!isLocked ? (
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={stageIdx === 0 || swapStageMutation.isPending}
                          onClick={() => void handleMoveStage(stageIdx, -1)}
                          aria-label={`Move stage "${stage.name}" up`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={
                            stageIdx === activeVersion.stages.length - 1 ||
                            swapStageMutation.isPending
                          }
                          onClick={() => void handleMoveStage(stageIdx, 1)}
                          aria-label={`Move stage "${stage.name}" down`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setStageModal({ open: true, editing: stage })}
                          aria-label={`Edit stage "${stage.name}"`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingStage(stage)}
                          aria-label={`Delete stage "${stage.name}"`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {/* Stage Tasks List */}
                  <div className="mt-4 space-y-2 border-t border-border/70 pt-3">
                    {stage.tasks.length === 0 ? (
                      <p className="text-meta text-faint">
                        No blueprint tasks in this stage yet.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {stage.tasks.map((task) => (
                          <li
                            key={task.id}
                            className="flex flex-col gap-2 rounded-sm bg-background/70 px-3.5 py-2.5 dark:bg-secondary/60 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[14px] font-semibold text-foreground">
                                  {task.title}
                                </span>
                                <PriorityPill priority={task.default_priority} />
                              </div>
                              {task.description ? (
                                <p className="mt-0.5 text-caption text-muted-foreground">
                                  {task.description}
                                </p>
                              ) : null}
                            </div>

                            {!isLocked ? (
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setTaskModal({
                                      open: true,
                                      stageId: stage.id,
                                      editing: task,
                                    })
                                  }
                                  aria-label={`Edit task "${task.title}"`}
                                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  <Pencil className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingTask(task)}
                                  aria-label={`Delete task "${task.title}"`}
                                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}

                    {!isLocked ? (
                      <div className="pt-1">
                        <Button
                          variant="tinted"
                          onClick={() =>
                            setTaskModal({ open: true, stageId: stage.id, editing: null })
                          }
                          className="min-h-[44px] px-4 text-[13px]"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Add stage task</span>
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : null}

      {/* Edit Template Metadata Modal */}
      <TemplateFormModal
        open={editTemplateOpen}
        onClose={() => setEditTemplateOpen(false)}
        mode="edit"
        initialTemplate={template}
        isSubmitting={updateTemplateMutation.isPending}
        onSubmit={handleUpdateTemplate}
      />

      {/* Add / Edit Stage Modal */}
      {activeVersion ? (
        <StageFormModal
          open={stageModal.open}
          onClose={() => setStageModal({ open: false, editing: null })}
          initial={stageModal.editing}
          nextSortOrder={activeVersion.stages.length}
          isSubmitting={createStageMutation.isPending || updateStageMutation.isPending}
          onCreate={async (input) => {
            await createStageMutation.mutateAsync({
              templateVersionId: activeVersion.id,
              input,
            });
            toast.success(`Added stage "${input.name}"`);
          }}
          onUpdate={async (stageId, input) => {
            await updateStageMutation.mutateAsync({
              templateVersionId: activeVersion.id,
              stageId,
              input,
            });
            toast.success('Stage updated');
          }}
        />
      ) : null}

      {/* Add / Edit Stage Task Modal */}
      {activeVersion ? (
        <StageTaskFormModal
          open={taskModal.open}
          onClose={() => setTaskModal({ open: false, stageId: null, editing: null })}
          initial={taskModal.editing}
          nextSortOrder={
            activeVersion.stages.find((s) => s.id === taskModal.stageId)?.tasks.length ?? 0
          }
          isSubmitting={createTaskMutation.isPending || updateTaskMutation.isPending}
          onCreate={async (input) => {
            if (!taskModal.stageId) return;
            await createTaskMutation.mutateAsync({
              templateVersionId: activeVersion.id,
              stageId: taskModal.stageId,
              input,
            });
            toast.success(`Added task "${input.title}"`);
          }}
          onUpdate={async (taskId, input) => {
            await updateTaskMutation.mutateAsync({
              templateVersionId: activeVersion.id,
              taskId,
              input,
            });
            toast.success('Stage task updated');
          }}
        />
      ) : null}

      {/* Publish Version Confirmation */}
      <ConfirmDialog
        open={publishConfirmOpen}
        onClose={() => setPublishConfirmOpen(false)}
        onConfirm={handlePublishVersion}
        title={activeVersion ? `Publish v${activeVersion.version_number}?` : 'Publish version?'}
        description="Publishing locks this version's stages and tasks so live runs always snapshot an immutable blueprint, and activates this template."
        confirmLabel={activeVersion ? `Publish v${activeVersion.version_number}` : 'Publish'}
        isLoading={publishVersionMutation.isPending}
      />

      {/* Delete Stage Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingStage)}
        onClose={() => setDeletingStage(null)}
        onConfirm={handleConfirmDeleteStage}
        title="Delete stage?"
        description={
          deletingStage
            ? `"${deletingStage.name}" and all tasks inside it will be removed from this draft version.`
            : undefined
        }
        confirmLabel="Delete stage"
        tone="destructive"
        isLoading={deleteStageMutation.isPending}
      />

      {/* Delete Stage Task Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingTask)}
        onClose={() => setDeletingTask(null)}
        onConfirm={handleConfirmDeleteTask}
        title="Delete stage task?"
        description={
          deletingTask
            ? `"${deletingTask.title}" will be removed from this draft version.`
            : undefined
        }
        confirmLabel="Delete task"
        tone="destructive"
        isLoading={deleteTaskMutation.isPending}
      />
    </div>
  );
}

/* ========================================================================== */
/* Stage Form Modal                                                           */
/* ========================================================================== */

interface StageFormModalProps {
  open: boolean;
  onClose: () => void;
  initial: WorkflowStageRow | null;
  nextSortOrder: number;
  isSubmitting: boolean;
  onCreate: (input: CreateWorkflowStageInput) => Promise<void>;
  onUpdate: (stageId: string, input: CreateWorkflowStageInput) => Promise<void>;
}

function StageFormModal({
  open,
  onClose,
  initial,
  nextSortOrder,
  isSubmitting,
  onCreate,
  onUpdate,
}: StageFormModalProps) {
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const formId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? '');
    setDescription(initial?.description ?? '');
    setErrorMsg(null);
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload: CreateWorkflowStageInput = {
      name,
      description: description || null,
      sort_order: initial ? initial.sort_order : nextSortOrder,
    };
    const parsed = createWorkflowStageSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check the stage details.');
      return;
    }

    try {
      if (initial) {
        await onUpdate(initial.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof AppError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to save stage.',
      );
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initial ? 'Edit stage' : 'Add workflow stage'}
      description="Stages group ordered blueprint tasks inside this template version."
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting} className="min-h-[44px]">
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting} className="min-h-[44px]">
            {isSubmitting ? 'Saving…' : initial ? 'Save stage' : 'Add stage'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-name`} className="block text-[13px] font-semibold text-foreground">
            Stage name <span className="text-red-600">*</span>
          </label>
          <Input
            id={`${formId}-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Kickoff & Asset Collection"
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-desc`} className="block text-[13px] font-semibold text-foreground">
            Description
          </label>
          <textarea
            id={`${formId}-desc`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What completes this stage before moving forward?"
            className={TEXTAREA_CLASS}
          />
        </div>
      </form>
    </ModalSheet>
  );
}

/* ========================================================================== */
/* Stage Task Form Modal                                                      */
/* ========================================================================== */

interface StageTaskFormModalProps {
  open: boolean;
  onClose: () => void;
  initial: WorkflowStageTaskRow | null;
  nextSortOrder: number;
  isSubmitting: boolean;
  onCreate: (input: CreateWorkflowStageTaskInput) => Promise<void>;
  onUpdate: (taskId: string, input: CreateWorkflowStageTaskInput) => Promise<void>;
}

function StageTaskFormModal({
  open,
  onClose,
  initial,
  nextSortOrder,
  isSubmitting,
  onCreate,
  onUpdate,
}: StageTaskFormModalProps) {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [defaultPriority, setDefaultPriority] = React.useState<TaskPriority>('medium');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const formId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    setTitle(initial?.title ?? '');
    setDescription(initial?.description ?? '');
    setDefaultPriority((initial?.default_priority as TaskPriority) ?? 'medium');
    setErrorMsg(null);
  }, [open, initial]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload: CreateWorkflowStageTaskInput = {
      title,
      description: description || null,
      default_priority: defaultPriority,
      sort_order: initial ? initial.sort_order : nextSortOrder,
    };
    const parsed = createWorkflowStageTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check the task details.');
      return;
    }

    try {
      if (initial) {
        await onUpdate(initial.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof AppError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to save stage task.',
      );
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initial ? 'Edit stage task' : 'Add stage task'}
      description="Blueprint task copied into workflow runs (kept separate from general Tasks)."
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting} className="min-h-[44px]">
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting} className="min-h-[44px]">
            {isSubmitting ? 'Saving…' : initial ? 'Save task' : 'Add task'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-title`} className="block text-[13px] font-semibold text-foreground">
            Task title <span className="text-red-600">*</span>
          </label>
          <Input
            id={`${formId}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Collect brand assets & Google Drive link"
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-priority`} className="block text-[13px] font-semibold text-foreground">
            Default priority
          </label>
          <select
            id={`${formId}-priority`}
            value={defaultPriority}
            onChange={(e) => setDefaultPriority(e.target.value as TaskPriority)}
            className={MODAL_SELECT_CLASS}
          >
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {TASK_PRIORITY_META[p].label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-desc`} className="block text-[13px] font-semibold text-foreground">
            Instructions <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id={`${formId}-desc`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Checklist steps, owner handoff notes, or SOP links…"
            className={TEXTAREA_CLASS}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
