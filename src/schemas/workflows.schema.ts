import { z } from 'zod';

import {
  TASK_PRIORITIES,
  WORKFLOW_RUN_STATUSES,
  WORKFLOW_STEP_STATUSES,
  WORKFLOW_TEMPLATE_STATUSES,
  taskPrioritySchema,
  workflowRunStatusSchema,
  workflowStepStatusSchema,
  workflowTemplateStatusSchema,
  type TaskPriority,
  type WorkflowRunStatus,
  type WorkflowStepStatus,
  type WorkflowTemplateStatus,
} from '@/schemas/enums';

export {
  TASK_PRIORITIES,
  WORKFLOW_RUN_STATUSES,
  WORKFLOW_STEP_STATUSES,
  WORKFLOW_TEMPLATE_STATUSES,
  taskPrioritySchema,
  workflowRunStatusSchema,
  workflowStepStatusSchema,
  workflowTemplateStatusSchema,
};
export type { TaskPriority, WorkflowRunStatus, WorkflowStepStatus, WorkflowTemplateStatus };

/* ========================================================================== */
/* Shared Normalizers                                                         */
/* ========================================================================== */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionalTrimmedText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional();

const optionalUuidSchema = z
  .string()
  .trim()
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional()
  .refine((val) => !val || UUID_REGEX.test(val), 'Please select a valid option.');

const optionalIsoTimestampSchema = z
  .string()
  .trim()
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional()
  .refine((value) => !value || Number.isFinite(Date.parse(value)), 'Please enter a valid date.');

/* ========================================================================== */
/* Workflow Template Schemas (Blueprints — NEVER mixed with Runs)             */
/* ========================================================================== */

export const createWorkflowTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Template name is required.')
    .max(160, 'Template name must be 160 characters or fewer.'),
  description: optionalTrimmedText(2000, 'Description'),
  category: optionalTrimmedText(80, 'Category'),
  status: workflowTemplateStatusSchema.default('draft'),
});

export const updateWorkflowTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Template name is required.')
    .max(160, 'Template name must be 160 characters or fewer.')
    .optional(),
  description: optionalTrimmedText(2000, 'Description'),
  category: optionalTrimmedText(80, 'Category'),
  status: workflowTemplateStatusSchema.optional(),
});

export const createTemplateVersionSchema = z.object({
  description: optionalTrimmedText(1000, 'Version notes'),
  clone_from_version_id: optionalUuidSchema,
});

export const createWorkflowStageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Stage name is required.')
    .max(140, 'Stage name must be 140 characters or fewer.'),
  description: optionalTrimmedText(1000, 'Stage description'),
  sort_order: z.number().int().min(0).default(0),
});

export const updateWorkflowStageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Stage name is required.')
    .max(140, 'Stage name must be 140 characters or fewer.')
    .optional(),
  description: optionalTrimmedText(1000, 'Stage description'),
  sort_order: z.number().int().min(0).optional(),
});

export const createWorkflowStageTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required.')
    .max(200, 'Task title must be 200 characters or fewer.'),
  description: optionalTrimmedText(2000, 'Task instructions'),
  default_priority: taskPrioritySchema.default('medium'),
  sort_order: z.number().int().min(0).default(0),
});

export const updateWorkflowStageTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required.')
    .max(200, 'Task title must be 200 characters or fewer.')
    .optional(),
  description: optionalTrimmedText(2000, 'Task instructions'),
  default_priority: taskPrioritySchema.optional(),
  sort_order: z.number().int().min(0).optional(),
});

export type CreateWorkflowTemplateInput = z.input<typeof createWorkflowTemplateSchema>;
export type UpdateWorkflowTemplateInput = z.input<typeof updateWorkflowTemplateSchema>;
export type CreateTemplateVersionInput = z.input<typeof createTemplateVersionSchema>;
export type CreateWorkflowStageInput = z.input<typeof createWorkflowStageSchema>;
export type UpdateWorkflowStageInput = z.input<typeof updateWorkflowStageSchema>;
export type CreateWorkflowStageTaskInput = z.input<typeof createWorkflowStageTaskSchema>;
export type UpdateWorkflowStageTaskInput = z.input<typeof updateWorkflowStageTaskSchema>;

/* ========================================================================== */
/* Workflow Run Schemas (Live Executions — NEVER written to public.tasks)     */
/* ========================================================================== */

export const startWorkflowRunSchema = z.object({
  template_id: z.string().uuid('Please select a workflow template.'),
  template_version_id: z.string().uuid('Please select a published template version.'),
  name: z
    .string()
    .trim()
    .min(1, 'Run name is required.')
    .max(160, 'Run name must be 160 characters or fewer.'),
  description: optionalTrimmedText(2000, 'Run notes'),
});

export const updateWorkflowRunStatusSchema = z.object({
  status: workflowRunStatusSchema,
});

export const updateWorkflowRunStageStatusSchema = z.object({
  status: workflowStepStatusSchema,
});

export const updateWorkflowRunTaskSchema = z.object({
  status: workflowStepStatusSchema.optional(),
  assigned_to: optionalUuidSchema,
  due_date: optionalIsoTimestampSchema,
  priority: taskPrioritySchema.optional(),
});

export type StartWorkflowRunInput = z.input<typeof startWorkflowRunSchema>;
export type UpdateWorkflowRunTaskInput = z.input<typeof updateWorkflowRunTaskSchema>;

/* ========================================================================== */
/* Pure Domain Helpers                                                        */
/* ========================================================================== */

export interface WorkflowRunProgress {
  completed: number;
  skipped: number;
  resolved: number;
  inProgress: number;
  blocked: number;
  total: number;
  percentage: number;
}

/**
 * Computes execution progress across a workflow run's snapshot tasks.
 * Both `'completed'` and `'skipped'` count as resolved steps; guards divide-by-zero.
 */
export function calculateRunProgress(
  tasks: ReadonlyArray<{ status: string }>,
): WorkflowRunProgress {
  const total = tasks.length;
  if (total === 0) {
    return {
      completed: 0,
      skipped: 0,
      resolved: 0,
      inProgress: 0,
      blocked: 0,
      total: 0,
      percentage: 0,
    };
  }

  let completed = 0;
  let skipped = 0;
  let inProgress = 0;
  let blocked = 0;

  for (const task of tasks) {
    switch (task.status) {
      case 'completed':
        completed += 1;
        break;
      case 'skipped':
        skipped += 1;
        break;
      case 'in_progress':
        inProgress += 1;
        break;
      case 'blocked':
        blocked += 1;
        break;
      default:
        break;
    }
  }

  const resolved = completed + skipped;
  const percentage = Math.round((resolved / total) * 100);
  return { completed, skipped, resolved, inProgress, blocked, total, percentage };
}

/**
 * Derives a run stage's status from the statuses of its contained run tasks.
 */
export function deriveStageStatusFromTasks(
  tasks: ReadonlyArray<{ status: string }>,
): WorkflowStepStatus {
  if (tasks.length === 0) return 'pending';

  let completed = 0;
  let skipped = 0;
  let inProgress = 0;
  let blocked = 0;

  for (const t of tasks) {
    if (t.status === 'completed') completed += 1;
    else if (t.status === 'skipped') skipped += 1;
    else if (t.status === 'in_progress') inProgress += 1;
    else if (t.status === 'blocked') blocked += 1;
  }

  if (skipped === tasks.length) return 'skipped';
  if (completed + skipped === tasks.length) return 'completed';
  if (blocked > 0 && inProgress === 0) return 'blocked';
  if (inProgress > 0 || completed > 0 || skipped > 0) return 'in_progress';
  return 'pending';
}

/**
 * Checks whether a draft template version has enough structure to be published.
 * Requires at least one stage and at least one task across its stages.
 */
export function canPublishTemplateVersion(
  stageCount: number,
  taskCount: number,
): { ok: boolean; reason?: string } {
  if (stageCount <= 0) {
    return { ok: false, reason: 'Add at least one stage before publishing this version.' };
  }
  if (taskCount <= 0) {
    return { ok: false, reason: 'Add at least one stage task before publishing this version.' };
  }
  return { ok: true };
}

export const WORKFLOW_EVENT_LABELS: Record<string, string> = {
  run_started: 'Run started',
  run_paused: 'Run paused',
  run_resumed: 'Run resumed',
  run_completed: 'Run completed',
  run_cancelled: 'Run cancelled',
  run_status_changed: 'Run status changed',
  stage_completed: 'Stage completed',
  stage_status_changed: 'Stage updated',
  task_completed: 'Task completed',
  task_status_changed: 'Task updated',
  task_assigned: 'Task assigned',
  task_due_date_updated: 'Due date updated',
};

export function formatWorkflowEventLabel(eventType: string): string {
  return (
    WORKFLOW_EVENT_LABELS[eventType] ??
    eventType.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  );
}
