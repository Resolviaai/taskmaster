import * as React from 'react';
import { Layers, ListChecks, Play } from 'lucide-react';

import { ModalSheet, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppError } from '@/lib/api';
import {
  startWorkflowRunSchema,
  type StartWorkflowRunInput,
} from '@/schemas/workflows.schema';
import type { PublishedTemplateVersionOption } from '@/services/workflows.service';

export interface StartRunModalProps {
  open: boolean;
  onClose: () => void;
  publishedVersions: readonly PublishedTemplateVersionOption[];
  preselectedVersionId?: string | null;
  isSubmitting: boolean;
  onGoToTemplates?: () => void;
  onStartRun: (input: StartWorkflowRunInput) => Promise<void>;
}

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[84px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

/**
 * Starts a live workflow execution (`workflow_runs`) from a PUBLISHED template version.
 * Snapshots stages & tasks into `workflow_run_stages` and `workflow_run_tasks` without
 * mutating the source blueprint or `public.tasks`.
 */
export function StartRunModal({
  open,
  onClose,
  publishedVersions,
  preselectedVersionId,
  isSubmitting,
  onGoToTemplates,
  onStartRun,
}: StartRunModalProps) {
  const toast = useToast();
  const [selectedVersionId, setSelectedVersionId] = React.useState('');
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const formId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const initialOption =
      publishedVersions.find((v) => v.versionId === preselectedVersionId) ??
      publishedVersions[0] ??
      null;
    setSelectedVersionId(initialOption?.versionId ?? '');
    setName(initialOption ? `${initialOption.templateName} — ` : '');
    setDescription('');
    setErrorMsg(null);
  }, [open, preselectedVersionId, publishedVersions]);

  const activeOption = publishedVersions.find((v) => v.versionId === selectedVersionId) ?? null;

  const handleVersionChange = (nextVersionId: string) => {
    const prevOption = activeOption;
    const nextOption = publishedVersions.find((v) => v.versionId === nextVersionId) ?? null;
    setSelectedVersionId(nextVersionId);
    if (
      nextOption &&
      (!name.trim() || (prevOption && name.trim() === `${prevOption.templateName} —`))
    ) {
      setName(`${nextOption.templateName} — `);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    if (!activeOption) {
      setErrorMsg('Select a published template version to launch.');
      return;
    }

    const payload: StartWorkflowRunInput = {
      template_id: activeOption.templateId,
      template_version_id: activeOption.versionId,
      name,
      description: description || null,
    };

    const parsed = startWorkflowRunSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check the form fields.');
      return;
    }

    try {
      await onStartRun(payload);
      onClose();
    } catch (err) {
      const msg =
        err instanceof AppError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to start workflow run.';
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Start workflow run"
      description="Launches an isolated live execution snapshotted from a published blueprint version."
      footer={
        publishedVersions.length > 0 ? (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose} disabled={isSubmitting} className="min-h-[44px]">
              Cancel
            </Button>
            <Button type="submit" form={formId} disabled={isSubmitting} className="min-h-[44px]">
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>{isSubmitting ? 'Starting…' : 'Start run'}</span>
            </Button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose} className="min-h-[44px]">
              Close
            </Button>
            {onGoToTemplates ? (
              <Button
                variant="primary"
                onClick={() => {
                  onClose();
                  onGoToTemplates();
                }}
                className="min-h-[44px]"
              >
                Go to Templates
              </Button>
            ) : null}
          </div>
        )
      }
    >
      {publishedVersions.length === 0 ? (
        <div className="rounded-md bg-secondary p-4 text-meta text-muted-foreground">
          <p className="font-semibold text-foreground">No published template versions yet</p>
          <p className="mt-1">
            Create a workflow template, add stages and stage tasks, and publish v1 before launching
            a live run.
          </p>
        </div>
      ) : (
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
            <label htmlFor={`${formId}-version`} className="block text-[13px] font-semibold text-foreground">
              Published template version <span className="text-red-600">*</span>
            </label>
            <select
              id={`${formId}-version`}
              value={selectedVersionId}
              onChange={(e) => handleVersionChange(e.target.value)}
              className={SELECT_CLASS}
            >
              {publishedVersions.map((opt) => (
                <option key={opt.versionId} value={opt.versionId}>
                  {opt.templateName} (v{opt.versionNumber})
                </option>
              ))}
            </select>
          </div>

          {activeOption ? (
            <div className="flex flex-wrap items-center gap-4 rounded-sm bg-secondary px-3.5 py-2.5 text-caption text-muted-foreground tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <Layers className="h-3.5 w-3.5 text-green-700 dark:text-green-300" aria-hidden="true" />
                <span>
                  {activeOption.stageCount}{' '}
                  {activeOption.stageCount === 1 ? 'stage' : 'stages'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <ListChecks className="h-3.5 w-3.5 text-green-700 dark:text-green-300" aria-hidden="true" />
                <span>
                  {activeOption.taskCount}{' '}
                  {activeOption.taskCount === 1 ? 'task' : 'tasks'} will be snapshotted
                </span>
              </span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor={`${formId}-name`} className="block text-[13px] font-semibold text-foreground">
              Run name <span className="text-red-600">*</span>
            </label>
            <Input
              id={`${formId}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Onboarding — BlockEdge"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${formId}-desc`} className="block text-[13px] font-semibold text-foreground">
              Context / Notes <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id={`${formId}-desc`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Client name, linked project, or delivery target notes…"
              className={TEXTAREA_CLASS}
            />
          </div>
        </form>
      )}
    </ModalSheet>
  );
}
