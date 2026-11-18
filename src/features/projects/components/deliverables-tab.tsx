import * as React from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  PackageCheck,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';

import {
  ConfirmDialog,
  EmptyState,
  ModalSheet,
  StatusBadge,
  useToast,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppError, STORAGE_BUCKETS, validateStorageFile } from '@/lib/api';
import { cn } from '@/lib/utils';
import { PROJECT_DELIVERABLE_STATUS_META } from '@/schemas/enums';
import {
  PROJECT_DELIVERABLE_STATUSES,
  createDeliverableSchema,
  extractStorageFileName,
  getNextDeliverableStatus,
  isDateOverdue,
  type CreateDeliverableInput,
  type ProjectDeliverableStatus,
  type UpdateDeliverableInput,
} from '@/schemas/projects.schema';
import {
  getDeliverableDownloadUrl,
  type ProjectDeliverableRow,
} from '@/services/projects.service';
import {
  useAdvanceDeliverableStatus,
  useCreateDeliverable,
  useDeleteDeliverable,
  useUpdateDeliverable,
  useUploadDeliverableAttachment,
} from '../hooks/use-projects';
import {
  formatProjectDate,
  formatProjectDateTime,
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from './project-date-utils';

export interface DeliverablesTabProps {
  organizationId: string;
  projectId: string;
  deliverables: readonly ProjectDeliverableRow[];
  todayKey: string;
  timeZone: string;
}

const SELECT_CLASS =
  'flex h-11 rounded-sm border border-input bg-card px-3 text-[13px] font-medium text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

const MODAL_SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[84px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const ATTACHMENTS_ACCEPT = STORAGE_BUCKETS.attachments.allowedMimes.join(',');

export function DeliverablesTab({
  organizationId,
  projectId,
  deliverables,
  todayKey,
  timeZone,
}: DeliverablesTabProps) {
  const toast = useToast();
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProjectDeliverableRow | null>(null);
  const [deleting, setDeleting] = React.useState<ProjectDeliverableRow | null>(null);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);
  const [uploadingId, setUploadingId] = React.useState<string | null>(null);

  const createMutation = useCreateDeliverable(organizationId, projectId);
  const updateMutation = useUpdateDeliverable(organizationId, projectId);
  const advanceMutation = useAdvanceDeliverableStatus(organizationId, projectId);
  const uploadMutation = useUploadDeliverableAttachment(organizationId, projectId);
  const deleteMutation = useDeleteDeliverable(organizationId, projectId);

  const handleAdvance = async (
    item: ProjectDeliverableRow,
    nextStatus: ProjectDeliverableStatus,
  ) => {
    try {
      await advanceMutation.mutateAsync({ deliverableId: item.id, nextStatus });
      const label = PROJECT_DELIVERABLE_STATUS_META[nextStatus].label;
      toast.success(
        nextStatus === 'delivered'
          ? `Marked "${item.title}" as delivered`
          : `Moved "${item.title}" to ${label}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update deliverable status.');
    }
  };

  const handleDownload = async (item: ProjectDeliverableRow) => {
    if (!item.storage_path) return;
    setDownloadingId(item.id);
    try {
      const signedUrl = await getDeliverableDownloadUrl(item.storage_path);
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to generate download link.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleFileUpload = async (item: ProjectDeliverableRow, file: File | undefined) => {
    if (!file) return;
    try {
      validateStorageFile('attachments', file);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unsupported file.');
      return;
    }

    setUploadingId(item.id);
    try {
      await uploadMutation.mutateAsync({
        deliverableId: item.id,
        file,
        previousPath: item.storage_path,
      });
      toast.success(`Attached "${file.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to upload attachment.');
    } finally {
      setUploadingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteMutation.mutateAsync({
        deliverableId: deleting.id,
        storagePath: deleting.storage_path,
      });
      toast.success(`Deleted "${deleting.title}"`);
      setDeleting(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete deliverable.');
    }
  };

  return (
    <section aria-label="Project deliverables" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-h2 text-foreground">
            Deliverables{' '}
            <span className="font-medium text-muted-foreground tabular-nums">
              ({deliverables.length})
            </span>
          </h2>
          <p className="text-meta text-muted-foreground">
            Advance items through review to delivered — updates live progress across the workspace.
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
          <span>Add deliverable</span>
        </Button>
      </div>

      {deliverables.length === 0 ? (
        <EmptyState
          icon={PackageCheck}
          iconTint="green"
          title="No deliverables yet"
          description="Add concrete deliverables (videos, edits, scripts, files) to track delivery progress."
          actionLabel="Add first deliverable"
          onAction={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        />
      ) : (
        <ul className="space-y-3">
          {deliverables.map((item) => {
            const currentStatus = (item.status ?? 'pending') as ProjectDeliverableStatus;
            const nextStatus = getNextDeliverableStatus(currentStatus);
            const currentIdx = PROJECT_DELIVERABLE_STATUSES.indexOf(currentStatus);
            const overdue = isDateOverdue(item.due_at, currentStatus, todayKey);
            const attachmentName = extractStorageFileName(item.storage_path);
            const isUploadingThis = uploadingId === item.id;
            const isDownloadingThis = downloadingId === item.id;

            return (
              <li
                key={item.id}
                className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-foreground">{item.title}</h3>
                      <StatusBadge domain="project_deliverable" status={currentStatus} />
                    </div>
                    {item.description ? (
                      <p className="text-meta text-muted-foreground whitespace-pre-wrap">
                        {item.description}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-caption">
                      {item.due_at ? (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 tabular-nums',
                            overdue
                              ? 'font-semibold text-red-600 dark:text-pill-danger-text'
                              : 'text-muted-foreground',
                          )}
                        >
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {overdue ? 'Overdue · ' : 'Due '}
                            {formatProjectDate(item.due_at, timeZone, todayKey)}
                          </span>
                        </span>
                      ) : null}
                      {item.delivered_at ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-green-700 dark:text-green-300 tabular-nums">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delivered {formatProjectDateTime(item.delivered_at, timeZone)}</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Quick advance + Edit/Delete */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {nextStatus ? (
                      <Button
                        variant={nextStatus === 'delivered' ? 'primary' : 'tinted'}
                        onClick={() => void handleAdvance(item, nextStatus)}
                        disabled={advanceMutation.isPending}
                        className="min-h-[44px] px-4 text-[13px]"
                      >
                        <span>
                          {nextStatus === 'delivered'
                            ? 'Mark delivered'
                            : `Advance to ${PROJECT_DELIVERABLE_STATUS_META[nextStatus].label}`}
                        </span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => {
                        setEditing(item);
                        setModalOpen(true);
                      }}
                      aria-label={`Edit ${item.title}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleting(item)}
                      aria-label={`Delete ${item.title}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Interactive Pipeline Step Pills */}
                <div className="mt-4 flex flex-col gap-3 border-t border-border/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <div
                    role="group"
                    aria-label={`Pipeline stages for ${item.title}`}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {PROJECT_DELIVERABLE_STATUSES.map((stage, idx) => {
                      const isCurrent = stage === currentStatus;
                      const isPast = currentIdx > idx;
                      return (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => {
                            if (!isCurrent) void handleAdvance(item, stage);
                          }}
                          disabled={advanceMutation.isPending}
                          aria-pressed={isCurrent}
                          className={cn(
                            'inline-flex min-h-[44px] items-center rounded-full px-3.5 text-[12px] font-semibold transition-colors duration-150',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            isCurrent
                              ? 'bg-green-900 text-white dark:bg-green-600'
                              : isPast
                                ? 'bg-accent text-accent-foreground hover:opacity-90'
                                : 'bg-secondary text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {PROJECT_DELIVERABLE_STATUS_META[stage].label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Attachment upload / download controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {item.storage_path ? (
                      <Button
                        variant="secondary"
                        onClick={() => void handleDownload(item)}
                        disabled={isDownloadingThis}
                        className="min-h-[44px] max-w-full px-3.5 text-[13px]"
                      >
                        <FileText className="h-4 w-4 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" />
                        <span className="max-w-[160px] truncate">{attachmentName || 'Attachment'}</span>
                        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </Button>
                    ) : null}

                    <label
                      className={cn(
                        'inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-secondary focus-within:ring-2 focus-within:ring-ring',
                        isUploadingThis && 'pointer-events-none opacity-60',
                      )}
                    >
                      {item.storage_path ? (
                        <Upload className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Paperclip className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {isUploadingThis
                          ? 'Uploading…'
                          : item.storage_path
                            ? 'Replace file'
                            : 'Attach file'}
                      </span>
                      <input
                        type="file"
                        accept={ATTACHMENTS_ACCEPT}
                        className="sr-only"
                        disabled={isUploadingThis}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          void handleFileUpload(item, file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Add / Edit Deliverable Modal */}
      <DeliverableFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        initial={editing}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onCreate={async (input, file) => {
          await createMutation.mutateAsync({ input, file });
          toast.success(`Added deliverable "${input.title}"`);
        }}
        onUpdate={async (deliverableId, input) => {
          await updateMutation.mutateAsync({ deliverableId, input });
          toast.success('Deliverable updated');
        }}
      />

      {/* Delete Deliverable Confirm */}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleConfirmDelete}
        title="Delete deliverable?"
        description={
          deleting
            ? `"${deleting.title}" and any attached file will be permanently removed from this project.`
            : undefined
        }
        confirmLabel="Delete deliverable"
        tone="destructive"
        isLoading={deleteMutation.isPending}
      />
    </section>
  );
}

/* ========================================================================== */
/* Deliverable Create / Edit Modal                                            */
/* ========================================================================== */

interface DeliverableFormModalProps {
  open: boolean;
  onClose: () => void;
  initial: ProjectDeliverableRow | null;
  isSubmitting: boolean;
  onCreate: (input: CreateDeliverableInput, file?: File | null) => Promise<void>;
  onUpdate: (deliverableId: string, input: UpdateDeliverableInput) => Promise<void>;
}

function DeliverableFormModal({
  open,
  onClose,
  initial,
  isSubmitting,
  onCreate,
  onUpdate,
}: DeliverableFormModalProps) {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [status, setStatus] = React.useState<ProjectDeliverableStatus>('pending');
  const [dueLocal, setDueLocal] = React.useState('');
  const [file, setFile] = React.useState<File | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const formId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    if (initial) {
      setTitle(initial.title);
      setDescription(initial.description ?? '');
      setStatus((initial.status ?? 'pending') as ProjectDeliverableStatus);
      setDueLocal(toDateTimeLocalValue(initial.due_at));
    } else {
      setTitle('');
      setDescription('');
      setStatus('pending');
      setDueLocal('');
    }
    setFile(null);
    setErrorMsg(null);
  }, [open, initial]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    if (file) {
      try {
        validateStorageFile('attachments', file);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Invalid file.');
        return;
      }
    }

    const payload: CreateDeliverableInput = {
      title,
      description: description || null,
      status,
      due_at: fromDateTimeLocalValue(dueLocal),
    };

    const parsed = createDeliverableSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check the form fields.');
      return;
    }

    try {
      if (initial) {
        await onUpdate(initial.id, payload);
      } else {
        await onCreate(payload, file);
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof AppError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to save deliverable.',
      );
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initial ? 'Edit deliverable' : 'Add deliverable'}
      description="Track each client-facing item through to final delivery."
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting} className="min-h-[44px]">
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting} className="min-h-[44px]">
            {isSubmitting ? 'Saving…' : initial ? 'Save changes' : 'Add deliverable'}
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
            Title <span className="text-red-600">*</span>
          </label>
          <Input
            id={`${formId}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Episode 04 final cut (16:9)"
            autoFocus
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-status`} className="block text-[13px] font-semibold text-foreground">
              Stage
            </label>
            <select
              id={`${formId}-status`}
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectDeliverableStatus)}
              className={MODAL_SELECT_CLASS}
            >
              {PROJECT_DELIVERABLE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PROJECT_DELIVERABLE_STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${formId}-due`} className="block text-[13px] font-semibold text-foreground">
              Due date & time
            </label>
            <Input
              id={`${formId}-due`}
              type="datetime-local"
              value={dueLocal}
              onChange={(e) => setDueLocal(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-desc`} className="block text-[13px] font-semibold text-foreground">
            Notes
          </label>
          <textarea
            id={`${formId}-desc`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Export specs, feedback summary, or delivery link notes…"
            className={TEXTAREA_CLASS}
          />
        </div>

        {!initial ? (
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-file`} className="block text-[13px] font-semibold text-foreground">
              Attachment <span className="font-normal text-muted-foreground">(optional · max 50 MB)</span>
            </label>
            <input
              id={`${formId}-file`}
              type="file"
              accept={ATTACHMENTS_ACCEPT}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className={cn(SELECT_CLASS, 'w-full py-2 file:mr-3 file:rounded-full file:border-0 file:bg-accent file:px-3 file:py-1 file:text-caption file:font-semibold file:text-accent-foreground')}
            />
          </div>
        ) : null}
      </form>
    </ModalSheet>
  );
}
