import * as React from 'react';
import { Calendar, CheckCircle2, Circle, Flag, Pencil, Plus, Trash2 } from 'lucide-react';

import {
  ConfirmDialog,
  EmptyState,
  ModalSheet,
  StatusBadge,
  useToast,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { PROJECT_MILESTONE_STATUS_META } from '@/schemas/enums';
import {
  PROJECT_MILESTONE_STATUSES,
  createMilestoneSchema,
  isDateOverdue,
  type CreateMilestoneInput,
  type ProjectMilestoneStatus,
  type UpdateMilestoneInput,
} from '@/schemas/projects.schema';
import type { ProjectMilestoneRow } from '@/services/projects.service';
import {
  useCreateMilestone,
  useDeleteMilestone,
  useUpdateMilestone,
} from '../hooks/use-projects';
import { formatProjectDate } from './project-date-utils';

export interface MilestonesTabProps {
  organizationId: string;
  projectId: string;
  milestones: readonly ProjectMilestoneRow[];
  todayKey: string;
  timeZone: string;
}

const SELECT_CLASS =
  'flex h-11 rounded-sm border border-input bg-card px-3 text-[13px] font-medium text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const MODAL_SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[84px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export function MilestonesTab({
  organizationId,
  projectId,
  milestones,
  todayKey,
  timeZone,
}: MilestonesTabProps) {
  const toast = useToast();
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProjectMilestoneRow | null>(null);
  const [deleting, setDeleting] = React.useState<ProjectMilestoneRow | null>(null);

  const createMutation = useCreateMilestone(organizationId, projectId);
  const updateMutation = useUpdateMilestone(organizationId, projectId);
  const deleteMutation = useDeleteMilestone(organizationId, projectId);

  const completedCount = milestones.filter((m) => m.status === 'completed').length;

  const handleToggleComplete = async (milestone: ProjectMilestoneRow) => {
    const nextStatus: ProjectMilestoneStatus =
      milestone.status === 'completed' ? 'pending' : 'completed';
    try {
      await updateMutation.mutateAsync({
        milestoneId: milestone.id,
        input: { status: nextStatus },
      });
      toast.success(
        nextStatus === 'completed'
          ? `Completed "${milestone.title}"`
          : `Reopened "${milestone.title}"`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update milestone.');
    }
  };

  const handleStatusSelect = async (
    milestone: ProjectMilestoneRow,
    nextStatus: ProjectMilestoneStatus,
  ) => {
    try {
      await updateMutation.mutateAsync({
        milestoneId: milestone.id,
        input: { status: nextStatus },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update milestone status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteMutation.mutateAsync(deleting.id);
      toast.success(`Deleted milestone "${deleting.title}"`);
      setDeleting(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete milestone.');
    }
  };

  return (
    <section aria-label="Project milestones" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-h2 text-foreground">
            Milestones{' '}
            <span className="font-medium text-muted-foreground tabular-nums">
              ({completedCount}/{milestones.length})
            </span>
          </h2>
          <p className="text-meta text-muted-foreground">
            Key checkpoints and phase dates across this engagement.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="min-h-[44px]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add milestone</span>
        </Button>
      </div>

      {milestones.length === 0 ? (
        <EmptyState
          icon={Flag}
          iconTint="amber"
          title="No milestones yet"
          description="Break the project into concrete checkpoints with target dates."
          actionLabel="Add first milestone"
          onAction={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        />
      ) : (
        <ul className="space-y-3">
          {milestones.map((milestone) => {
            const status = (milestone.status ?? 'pending') as ProjectMilestoneStatus;
            const isCompleted = status === 'completed';
            const overdue = isDateOverdue(milestone.due_date, status, todayKey);

            return (
              <li
                key={milestone.id}
                className="flex flex-col gap-3 rounded-md bg-card p-4 shadow-card dark:border dark:border-border sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleToggleComplete(milestone)}
                    aria-label={
                      isCompleted
                        ? `Mark "${milestone.title}" as pending`
                        : `Mark "${milestone.title}" as completed`
                    }
                    className="inline-flex h-11 w-11 shrink-0 -ml-2 -mt-1.5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {isCompleted ? (
                      <CheckCircle2
                        className="h-5 w-5 text-green-600 dark:text-green-300"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={cn(
                          'text-[15px] font-semibold',
                          isCompleted
                            ? 'text-muted-foreground line-through'
                            : 'text-foreground',
                        )}
                      >
                        {milestone.title}
                      </h3>
                      <StatusBadge domain="project_milestone" status={status} />
                    </div>
                    {milestone.description ? (
                      <p className="mt-1 text-meta text-muted-foreground whitespace-pre-wrap">
                        {milestone.description}
                      </p>
                    ) : null}
                    {milestone.due_date ? (
                      <p
                        className={cn(
                          'mt-1.5 inline-flex items-center gap-1.5 text-caption tabular-nums',
                          overdue
                            ? 'font-semibold text-red-600 dark:text-pill-danger-text'
                            : 'text-muted-foreground',
                        )}
                      >
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {overdue ? 'Overdue · ' : 'Target '}
                          {formatProjectDate(milestone.due_date, timeZone, todayKey)}
                        </span>
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 pl-9 sm:pl-0">
                  <select
                    aria-label={`Status for ${milestone.title}`}
                    value={status}
                    onChange={(e) =>
                      void handleStatusSelect(milestone, e.target.value as ProjectMilestoneStatus)
                    }
                    className={SELECT_CLASS}
                  >
                    {PROJECT_MILESTONE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {PROJECT_MILESTONE_STATUS_META[s].label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setEditing(milestone);
                      setModalOpen(true);
                    }}
                    aria-label={`Edit ${milestone.title}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleting(milestone)}
                    aria-label={`Delete ${milestone.title}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <MilestoneFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        initial={editing}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onCreate={async (input) => {
          await createMutation.mutateAsync(input);
          toast.success(`Added milestone "${input.title}"`);
        }}
        onUpdate={async (milestoneId, input) => {
          await updateMutation.mutateAsync({ milestoneId, input });
          toast.success('Milestone updated');
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleConfirmDelete}
        title="Delete milestone?"
        description={
          deleting ? `"${deleting.title}" will be removed from this project.` : undefined
        }
        confirmLabel="Delete milestone"
        tone="destructive"
        isLoading={deleteMutation.isPending}
      />
    </section>
  );
}

/* ========================================================================== */
/* Milestone Create / Edit Modal                                              */
/* ========================================================================== */

interface MilestoneFormModalProps {
  open: boolean;
  onClose: () => void;
  initial: ProjectMilestoneRow | null;
  isSubmitting: boolean;
  onCreate: (input: CreateMilestoneInput) => Promise<void>;
  onUpdate: (milestoneId: string, input: UpdateMilestoneInput) => Promise<void>;
}

function MilestoneFormModal({
  open,
  onClose,
  initial,
  isSubmitting,
  onCreate,
  onUpdate,
}: MilestoneFormModalProps) {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [dueDate, setDueDate] = React.useState('');
  const [status, setStatus] = React.useState<ProjectMilestoneStatus>('pending');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const formId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    if (initial) {
      setTitle(initial.title);
      setDescription(initial.description ?? '');
      setDueDate(initial.due_date ?? '');
      setStatus((initial.status ?? 'pending') as ProjectMilestoneStatus);
    } else {
      setTitle('');
      setDescription('');
      setDueDate('');
      setStatus('pending');
    }
    setErrorMsg(null);
  }, [open, initial]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    const payload: CreateMilestoneInput = {
      title,
      description: description || null,
      due_date: dueDate || null,
      status,
    };

    const parsed = createMilestoneSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check the form fields.');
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
            : 'Unable to save milestone.',
      );
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initial ? 'Edit milestone' : 'Add milestone'}
      description="Define a measurable checkpoint for this project."
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting} className="min-h-[44px]">
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting} className="min-h-[44px]">
            {isSubmitting ? 'Saving…' : initial ? 'Save changes' : 'Add milestone'}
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
            Milestone title <span className="text-red-600">*</span>
          </label>
          <Input
            id={`${formId}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., First 4 edits approved by client"
            autoFocus
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-status`} className="block text-[13px] font-semibold text-foreground">
              Status
            </label>
            <select
              id={`${formId}-status`}
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectMilestoneStatus)}
              className={MODAL_SELECT_CLASS}
            >
              {PROJECT_MILESTONE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PROJECT_MILESTONE_STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${formId}-due`} className="block text-[13px] font-semibold text-foreground">
              Target date
            </label>
            <Input
              id={`${formId}-due`}
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-desc`} className="block text-[13px] font-semibold text-foreground">
            Details
          </label>
          <textarea
            id={`${formId}-desc`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Acceptance criteria or notes for this milestone…"
            className={TEXTAREA_CLASS}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
