import * as React from 'react';
import { Check } from 'lucide-react';

import { ModalSheet, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppError } from '@/lib/api';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PROJECT_STATUS_META, TASK_PRIORITY_META } from '@/schemas/enums';
import {
  PROJECT_STATUSES,
  TASK_PRIORITIES,
  createProjectSchema,
  type CreateProjectInput,
  type ProjectStatus,
  type TaskPriority,
} from '@/schemas/projects.schema';
import type {
  FounderProfile,
  ProjectClientSummary,
  ProjectRow,
} from '@/services/projects.service';

export interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialProject?: ProjectRow | null;
  initialMemberIds?: string[];
  clients: readonly ProjectClientSummary[];
  founders: readonly FounderProfile[];
  defaultFounderId?: string;
  isSubmitting: boolean;
  onSubmit: (values: CreateProjectInput) => Promise<void>;
}

interface FormState {
  name: string;
  description: string;
  client_id: string;
  status: ProjectStatus;
  priority: TaskPriority;
  start_date: string;
  due_date: string;
  member_user_ids: string[];
}

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

const TEXTAREA_CLASS =
  'flex min-h-[92px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

function buildInitialState(
  mode: 'create' | 'edit',
  initialProject: ProjectRow | null | undefined,
  initialMemberIds: string[] | undefined,
  defaultFounderId: string | undefined,
): FormState {
  if (mode === 'edit' && initialProject) {
    return {
      name: initialProject.name,
      description: initialProject.description ?? '',
      client_id: initialProject.client_id ?? '',
      status: (PROJECT_STATUSES.includes(initialProject.status as ProjectStatus)
        ? initialProject.status
        : 'active') as ProjectStatus,
      priority: (TASK_PRIORITIES.includes(initialProject.priority as TaskPriority)
        ? initialProject.priority
        : 'medium') as TaskPriority,
      start_date: initialProject.start_date ?? '',
      due_date: initialProject.due_date ?? '',
      member_user_ids: initialMemberIds ?? [],
    };
  }

  return {
    name: '',
    description: '',
    client_id: '',
    status: 'active',
    priority: 'medium',
    start_date: '',
    due_date: '',
    member_user_ids: defaultFounderId ? [defaultFounderId] : [],
  };
}

/**
 * Create / Edit Project dialog (`AddProjectModal` & `EditProjectModal`).
 * Uses responsive `ModalSheet` (bottom sheet on mobile, centered modal on desktop).
 */
export function ProjectFormModal({
  open,
  onClose,
  mode,
  initialProject,
  initialMemberIds,
  clients,
  founders,
  defaultFounderId,
  isSubmitting,
  onSubmit,
}: ProjectFormModalProps) {
  const toast = useToast();
  const [form, setForm] = React.useState<FormState>(() =>
    buildInitialState(mode, initialProject, initialMemberIds, defaultFounderId),
  );
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [rootError, setRootError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setForm(buildInitialState(mode, initialProject, initialMemberIds, defaultFounderId));
      setFieldErrors({});
      setRootError(null);
    }
  }, [open, mode, initialProject, initialMemberIds, defaultFounderId]);

  const toggleFounder = (founderId: string) => {
    setForm((prev) => {
      const exists = prev.member_user_ids.includes(founderId);
      return {
        ...prev,
        member_user_ids: exists
          ? prev.member_user_ids.filter((id) => id !== founderId)
          : [...prev.member_user_ids, founderId],
      };
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldErrors({});
    setRootError(null);

    const payload: CreateProjectInput = {
      name: form.name,
      description: form.description || null,
      client_id: form.client_id || null,
      status: form.status,
      priority: form.priority,
      start_date: form.start_date || null,
      due_date: form.due_date || null,
      member_user_ids: form.member_user_ids,
    };

    const parsed = createProjectSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '_root');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      if (nextErrors._root) setRootError(nextErrors._root);
      return;
    }

    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      const message =
        err instanceof AppError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to save project. Please try again.';
      setRootError(message);
      toast.error(message);
    }
  };

  const formId = React.useId();

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'New project' : 'Edit project'}
      description={
        mode === 'create'
          ? 'Organize deliverables, milestones, and timelines in one workspace.'
          : 'Update project details, dates, status, or assigned founders.'
      }
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={isSubmitting}
            className="min-h-[44px]"
          >
            {isSubmitting
              ? mode === 'create'
                ? 'Creating…'
                : 'Saving…'
              : mode === 'create'
                ? 'Create project'
                : 'Save changes'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {rootError ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {rootError}
          </div>
        ) : null}

        {/* Project Name */}
        <div className="space-y-1.5">
          <label htmlFor={`${formId}-name`} className="block text-[13px] font-semibold text-foreground">
            Project name <span className="text-red-600">*</span>
          </label>
          <Input
            id={`${formId}-name`}
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="e.g., BlockEdge Q4 YouTube Retainer"
            autoFocus
            aria-invalid={Boolean(fieldErrors.name)}
          />
          {fieldErrors.name ? (
            <p className="text-caption text-red-600 dark:text-pill-danger-text">{fieldErrors.name}</p>
          ) : null}
        </div>

        {/* Client */}
        <div className="space-y-1.5">
          <label htmlFor={`${formId}-client`} className="block text-[13px] font-semibold text-foreground">
            Client <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <select
            id={`${formId}-client`}
            value={form.client_id}
            onChange={(e) => setForm((prev) => ({ ...prev, client_id: e.target.value }))}
            className={SELECT_CLASS}
          >
            <option value="">Internal / No client linked</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.company_name ? `${client.name} (${client.company_name})` : client.name}
              </option>
            ))}
          </select>
          {fieldErrors.client_id ? (
            <p className="text-caption text-red-600 dark:text-pill-danger-text">{fieldErrors.client_id}</p>
          ) : null}
        </div>

        {/* Status & Priority */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-status`} className="block text-[13px] font-semibold text-foreground">
              Status
            </label>
            <select
              id={`${formId}-status`}
              value={form.status}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, status: e.target.value as ProjectStatus }))
              }
              className={SELECT_CLASS}
            >
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PROJECT_STATUS_META[status].label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${formId}-priority`} className="block text-[13px] font-semibold text-foreground">
              Priority
            </label>
            <select
              id={`${formId}-priority`}
              value={form.priority}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, priority: e.target.value as TaskPriority }))
              }
              className={SELECT_CLASS}
            >
              {TASK_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {TASK_PRIORITY_META[priority].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Start & Due Dates */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-start`} className="block text-[13px] font-semibold text-foreground">
              Start date
            </label>
            <Input
              id={`${formId}-start`}
              type="date"
              value={form.start_date}
              onChange={(e) => setForm((prev) => ({ ...prev, start_date: e.target.value }))}
            />
            {fieldErrors.start_date ? (
              <p className="text-caption text-red-600 dark:text-pill-danger-text">
                {fieldErrors.start_date}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${formId}-due`} className="block text-[13px] font-semibold text-foreground">
              Due date
            </label>
            <Input
              id={`${formId}-due`}
              type="date"
              value={form.due_date}
              onChange={(e) => setForm((prev) => ({ ...prev, due_date: e.target.value }))}
              aria-invalid={Boolean(fieldErrors.due_date)}
            />
            {fieldErrors.due_date ? (
              <p className="text-caption text-red-600 dark:text-pill-danger-text">
                {fieldErrors.due_date}
              </p>
            ) : null}
          </div>
        </div>

        {/* Assigned Founders */}
        {founders.length > 0 ? (
          <div className="space-y-2">
            <span className="block text-[13px] font-semibold text-foreground">
              Assigned founders
            </span>
            <div className="flex flex-wrap gap-2">
              {founders.map((founder) => {
                const selected = form.member_user_ids.includes(founder.id);
                const label = founder.full_name ?? founder.email ?? 'Founder';
                return (
                  <button
                    key={founder.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleFounder(founder.id)}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold transition-colors duration-150',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                      selected
                        ? 'border-green-500 bg-accent text-accent-foreground'
                        : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground',
                    )}
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-green-900 text-[10px] font-bold text-white">
                      {initialsOf(founder.full_name, founder.email)}
                    </span>
                    <span>{label}</span>
                    {selected ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Description */}
        <div className="space-y-1.5">
          <label htmlFor={`${formId}-desc`} className="block text-[13px] font-semibold text-foreground">
            Description & scope
          </label>
          <textarea
            id={`${formId}-desc`}
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Key deliverables, format guidelines, or client expectations…"
            className={TEXTAREA_CLASS}
          />
          {fieldErrors.description ? (
            <p className="text-caption text-red-600 dark:text-pill-danger-text">
              {fieldErrors.description}
            </p>
          ) : null}
        </div>
      </form>
    </ModalSheet>
  );
}
