import * as React from 'react';

import { ModalSheet, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppError } from '@/lib/api';
import { WORKFLOW_TEMPLATE_STATUS_META } from '@/schemas/enums';
import {
  WORKFLOW_TEMPLATE_STATUSES,
  createWorkflowTemplateSchema,
  type CreateWorkflowTemplateInput,
  type WorkflowTemplateStatus,
} from '@/schemas/workflows.schema';
import type { WorkflowTemplateRow } from '@/services/workflows.service';

export interface TemplateFormModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialTemplate?: WorkflowTemplateRow | null;
  isSubmitting: boolean;
  onSubmit: (values: CreateWorkflowTemplateInput) => Promise<void>;
}

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[88px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const CATEGORY_SUGGESTIONS = [
  'Client Onboarding',
  'Video Production',
  'Sales & Outreach',
  'Finance & Billing',
  'Operations',
] as const;

/**
 * Create / Edit Workflow Template modal.
 * Creating a template automatically seeds draft v1 so founders can add stages immediately.
 */
export function TemplateFormModal({
  open,
  onClose,
  mode,
  initialTemplate,
  isSubmitting,
  onSubmit,
}: TemplateFormModalProps) {
  const toast = useToast();
  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [status, setStatus] = React.useState<WorkflowTemplateStatus>('draft');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const formId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialTemplate) {
      setName(initialTemplate.name);
      setCategory(initialTemplate.category ?? '');
      setDescription(initialTemplate.description ?? '');
      setStatus((initialTemplate.status as WorkflowTemplateStatus) ?? 'draft');
    } else {
      setName('');
      setCategory('');
      setDescription('');
      setStatus('draft');
    }
    setErrorMsg(null);
  }, [open, mode, initialTemplate]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    const payload: CreateWorkflowTemplateInput = {
      name,
      category: category || null,
      description: description || null,
      status,
    };

    const parsed = createWorkflowTemplateSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check the form fields.');
      return;
    }

    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      const msg =
        err instanceof AppError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to save workflow template.';
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'New workflow template' : 'Edit workflow template'}
      description={
        mode === 'create'
          ? 'Define a reusable process blueprint. Starts with draft v1 so you can build stages and publish.'
          : 'Update template metadata without affecting already-running executions.'
      }
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting} className="min-h-[44px]">
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting} className="min-h-[44px]">
            {isSubmitting
              ? mode === 'create'
                ? 'Creating…'
                : 'Saving…'
              : mode === 'create'
                ? 'Create template'
                : 'Save changes'}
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
            Template name <span className="text-red-600">*</span>
          </label>
          <Input
            id={`${formId}-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Client Onboarding"
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-category`} className="block text-[13px] font-semibold text-foreground">
            Category <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input
            id={`${formId}-category`}
            list={`${formId}-categories`}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="e.g., Video Production, Client Onboarding"
          />
          <datalist id={`${formId}-categories`}>
            {CATEGORY_SUGGESTIONS.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>
        </div>

        {mode === 'edit' ? (
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-status`} className="block text-[13px] font-semibold text-foreground">
              Template status
            </label>
            <select
              id={`${formId}-status`}
              value={status}
              onChange={(e) => setStatus(e.target.value as WorkflowTemplateStatus)}
              className={SELECT_CLASS}
            >
              {WORKFLOW_TEMPLATE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {WORKFLOW_TEMPLATE_STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-desc`} className="block text-[13px] font-semibold text-foreground">
            Description
          </label>
          <textarea
            id={`${formId}-desc`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="When should founders use this workflow and what outcome does it produce?"
            className={TEXTAREA_CLASS}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
