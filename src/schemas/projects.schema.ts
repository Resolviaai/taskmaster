import { z } from 'zod';

import {
  PROJECT_DELIVERABLE_STATUSES,
  PROJECT_MILESTONE_STATUSES,
  PROJECT_STATUSES,
  TASK_PRIORITIES,
  projectDeliverableStatusSchema,
  projectMilestoneStatusSchema,
  projectStatusSchema,
  taskPrioritySchema,
  type ProjectDeliverableStatus,
  type ProjectMilestoneStatus,
  type ProjectStatus,
  type TaskPriority,
} from '@/schemas/enums';

export {
  PROJECT_DELIVERABLE_STATUSES,
  PROJECT_MILESTONE_STATUSES,
  PROJECT_STATUSES,
  TASK_PRIORITIES,
  projectDeliverableStatusSchema,
  projectMilestoneStatusSchema,
  projectStatusSchema,
  taskPrioritySchema,
};
export type { ProjectDeliverableStatus, ProjectMilestoneStatus, ProjectStatus, TaskPriority };

/* ========================================================================== */
/* Shared Field Normalizers                                                   */
/* ========================================================================== */

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

const optionalIsoDateSchema = z
  .string()
  .trim()
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional()
  .refine((value) => !value || ISO_DATE_REGEX.test(value), 'Date must be in YYYY-MM-DD format.')
  .refine((value) => {
    if (!value) return true;
    const parsed = Date.parse(`${value}T00:00:00Z`);
    if (!Number.isFinite(parsed)) return false;
    return new Date(parsed).toISOString().slice(0, 10) === value;
  }, 'Please enter a valid calendar date.');

const optionalIsoDateTimeSchema = z
  .string()
  .trim()
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional()
  .refine(
    (value) => !value || Number.isFinite(Date.parse(value)),
    'Please enter a valid date and time.',
  );

/* ========================================================================== */
/* Project Schemas                                                            */
/* ========================================================================== */

const projectBaseFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Project name is required.')
    .max(160, 'Project name must be 160 characters or fewer.'),
  description: optionalTrimmedText(4000, 'Description'),
  client_id: optionalUuidSchema,
  status: projectStatusSchema.default('active'),
  priority: taskPrioritySchema.default('medium'),
  start_date: optionalIsoDateSchema,
  due_date: optionalIsoDateSchema,
  member_user_ids: z
    .array(z.string().uuid('Invalid founder identifier.'))
    .default([])
    .transform((ids) => Array.from(new Set(ids))),
};

function refineDateOrder(
  data: { start_date?: string | null; due_date?: string | null },
  ctx: z.RefinementCtx,
): void {
  if (data.start_date && data.due_date && data.due_date < data.start_date) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['due_date'],
      message: 'Due date cannot be earlier than the start date.',
    });
  }
}

export const createProjectSchema = z.object(projectBaseFields).superRefine(refineDateOrder);

export const updateProjectSchema = z
  .object({
    name: projectBaseFields.name.optional(),
    description: projectBaseFields.description,
    client_id: projectBaseFields.client_id,
    status: projectStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    start_date: projectBaseFields.start_date,
    due_date: projectBaseFields.due_date,
    member_user_ids: z
      .array(z.string().uuid('Invalid founder identifier.'))
      .transform((ids) => Array.from(new Set(ids)))
      .optional(),
  })
  .superRefine(refineDateOrder);

export const changeProjectStatusSchema = z.object({
  status: projectStatusSchema,
});

export const assignProjectMembersSchema = z.object({
  user_ids: z
    .array(z.string().uuid('Invalid founder identifier.'))
    .transform((ids) => Array.from(new Set(ids))),
});

export type CreateProjectInput = z.input<typeof createProjectSchema>;
export type CreateProjectPayload = z.output<typeof createProjectSchema>;
export type UpdateProjectInput = z.input<typeof updateProjectSchema>;
export type UpdateProjectPayload = z.output<typeof updateProjectSchema>;

/* ========================================================================== */
/* Milestone Schemas                                                          */
/* ========================================================================== */

export const createMilestoneSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Milestone title is required.')
    .max(200, 'Milestone title must be 200 characters or fewer.'),
  description: optionalTrimmedText(2000, 'Description'),
  due_date: optionalIsoDateSchema,
  status: projectMilestoneStatusSchema.default('pending'),
});

export const updateMilestoneSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Milestone title is required.')
    .max(200, 'Milestone title must be 200 characters or fewer.')
    .optional(),
  description: optionalTrimmedText(2000, 'Description'),
  due_date: optionalIsoDateSchema,
  status: projectMilestoneStatusSchema.optional(),
});

export type CreateMilestoneInput = z.input<typeof createMilestoneSchema>;
export type CreateMilestonePayload = z.output<typeof createMilestoneSchema>;
export type UpdateMilestoneInput = z.input<typeof updateMilestoneSchema>;
export type UpdateMilestonePayload = z.output<typeof updateMilestoneSchema>;

/* ========================================================================== */
/* Deliverable Schemas                                                        */
/* ========================================================================== */

export const createDeliverableSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Deliverable title is required.')
    .max(200, 'Deliverable title must be 200 characters or fewer.'),
  description: optionalTrimmedText(2000, 'Description'),
  status: projectDeliverableStatusSchema.default('pending'),
  due_at: optionalIsoDateTimeSchema,
});

export const updateDeliverableSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Deliverable title is required.')
    .max(200, 'Deliverable title must be 200 characters or fewer.')
    .optional(),
  description: optionalTrimmedText(2000, 'Description'),
  status: projectDeliverableStatusSchema.optional(),
  due_at: optionalIsoDateTimeSchema,
});

export const advanceDeliverableStatusSchema = z.object({
  status: projectDeliverableStatusSchema,
});

export type CreateDeliverableInput = z.input<typeof createDeliverableSchema>;
export type CreateDeliverablePayload = z.output<typeof createDeliverableSchema>;
export type UpdateDeliverableInput = z.input<typeof updateDeliverableSchema>;
export type UpdateDeliverablePayload = z.output<typeof updateDeliverableSchema>;

/* ========================================================================== */
/* Project Update Schemas                                                     */
/* ========================================================================== */

export const createProjectUpdateSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Update content cannot be empty.')
    .max(5000, 'Update content must be 5,000 characters or fewer.'),
});

export type CreateProjectUpdateInput = z.input<typeof createProjectUpdateSchema>;
export type CreateProjectUpdatePayload = z.output<typeof createProjectUpdateSchema>;

/* ========================================================================== */
/* Pure Domain Helpers (Progress, Pipeline, Overdue Checks)                   */
/* ========================================================================== */

export interface DeliverableProgress {
  delivered: number;
  total: number;
  percentage: number;
}

/**
 * Computes deliverable completion progress safely (guards divide-by-zero).
 * Integer counts only — never money math.
 */
export function calculateDeliverableProgress(
  deliverables: ReadonlyArray<{ status: string | null }>,
): DeliverableProgress {
  const total = deliverables.length;
  if (total === 0) {
    return { delivered: 0, total: 0, percentage: 0 };
  }
  let delivered = 0;
  for (const item of deliverables) {
    if (item.status === 'delivered') {
      delivered += 1;
    }
  }
  const percentage = Math.round((delivered / total) * 100);
  return { delivered, total, percentage };
}

/**
 * Returns the next pipeline status for a deliverable, or `null` when already
 * at the terminal `'delivered'` stage.
 */
export function getNextDeliverableStatus(
  current: ProjectDeliverableStatus | string | null | undefined,
): ProjectDeliverableStatus | null {
  const normalized = current ?? 'pending';
  const index = PROJECT_DELIVERABLE_STATUSES.indexOf(normalized as ProjectDeliverableStatus);
  if (index === -1) return 'in_progress';
  if (index >= PROJECT_DELIVERABLE_STATUSES.length - 1) return null;
  return PROJECT_DELIVERABLE_STATUSES[index + 1] ?? null;
}

/**
 * Checks whether a project or milestone `YYYY-MM-DD` due date is overdue
 * relative to the organization's local `todayKey` (`YYYY-MM-DD`).
 */
export function isDateOverdue(
  dueDate: string | null | undefined,
  status: string | null | undefined,
  todayKey: string,
): boolean {
  if (!dueDate) return false;
  if (status === 'completed' || status === 'cancelled' || status === 'delivered') {
    return false;
  }
  const dateOnly = dueDate.slice(0, 10);
  if (!ISO_DATE_REGEX.test(dateOnly)) return false;
  return dateOnly < todayKey;
}

/**
 * Extracts a clean display filename from an org-scoped storage path:
 * `{orgId}/deliverables/{projectId}/{uuid}-{fileName}` -> `{fileName}`.
 */
export function extractStorageFileName(storagePath: string | null | undefined): string {
  if (!storagePath) return '';
  const segment = storagePath.split('/').pop() ?? storagePath;
  // Strip leading UUID prefix (`xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx-`) if present
  return segment.replace(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i,
    '',
  );
}
