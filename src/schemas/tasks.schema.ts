import { z } from 'zod';

import {
  aiPriorityLevelSchema,
  escalationStateSchema,
  taskPrioritySchema,
  taskStatusSchema,
  taskTypeSchema,
} from '@/schemas/enums';

/* ========================================================================== */
/* Shared Helpers                                                             */
/* ========================================================================== */

const uuidSchema = z.string().uuid('Invalid identifier.');

const optionalIsoDatetimeSchema = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((val) => {
    if (!val) return null;
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : val;
  })
  .refine((val) => val === null || Number.isFinite(Date.parse(val)), {
    message: 'Enter a valid date and time.',
  });

const optionalUuidSchema = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || z.string().uuid().safeParse(val).success, {
    message: 'Select a valid record.',
  });

const optionalEstimatedMinutesSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined || val === '') return null;
    const num = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(num) ? Math.round(num) : Number.NaN;
  })
  .refine(
    (val) => val === null || (Number.isInteger(val) && val > 0 && val <= 10_080),
    { message: 'Estimated time must be between 1 minute and 7 days (10,080 min).' },
  );

/* ========================================================================== */
/* Filter & View Enums                                                        */
/* ========================================================================== */

export const TASK_FILTER_CHIPS = [
  'my',
  'shared',
  'today',
  'overdue',
  'upcoming',
  'inbox',
  'completed',
] as const;

export const taskFilterChipSchema = z.enum(TASK_FILTER_CHIPS);
export type TaskFilterChip = z.infer<typeof taskFilterChipSchema>;

export const TASK_SORT_MODES = ['ai_priority', 'due_date', 'manual'] as const;
export const taskSortModeSchema = z.enum(TASK_SORT_MODES);
export type TaskSortMode = z.infer<typeof taskSortModeSchema>;

export const TASK_VIEW_MODES = ['list', 'board'] as const;
export const taskViewModeSchema = z.enum(TASK_VIEW_MODES);
export type TaskViewMode = z.infer<typeof taskViewModeSchema>;

/* ========================================================================== */
/* Task Create / Update / Subtask                                             */
/* ========================================================================== */

export const quickAddTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required.')
    .max(200, 'Task title must be 200 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(4000, 'Description must be 4,000 characters or fewer.')
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  status: taskStatusSchema.default('todo'),
  priority: taskPrioritySchema.default('medium'),
  task_type: taskTypeSchema.default('general'),
  due_at: optionalIsoDatetimeSchema.optional().default(null),
  estimated_minutes: optionalEstimatedMinutesSchema.optional().default(null),
  assignee_ids: z.array(uuidSchema).default([]),
  client_id: optionalUuidSchema.optional().default(null),
  project_id: optionalUuidSchema.optional().default(null),
  is_promised_commitment: z.boolean().default(false),
});

export type QuickAddTaskInput = z.input<typeof quickAddTaskSchema>;
export type QuickAddTaskValues = z.output<typeof quickAddTaskSchema>;

export const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Task title is required.')
      .max(200, 'Task title must be 200 characters or fewer.')
      .optional(),
    description: z
      .union([z.string(), z.null()])
      .optional()
      .transform((val) => {
        if (val === undefined) return undefined;
        if (val === null) return null;
        const trimmed = val.trim();
        return trimmed.length > 0 ? trimmed : null;
      })
      .refine((val) => val === undefined || val === null || val.length <= 4000, {
        message: 'Description must be 4,000 characters or fewer.',
      }),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    task_type: taskTypeSchema.optional(),
    start_at: optionalIsoDatetimeSchema.optional(),
    due_at: optionalIsoDatetimeSchema.optional(),
    estimated_minutes: optionalEstimatedMinutesSchema.optional(),
    sort_order: z.number().int().min(0).max(1_000_000).optional(),
    client_id: optionalUuidSchema.optional(),
    project_id: optionalUuidSchema.optional(),
  })
  .refine(
    (data) => {
      if (data.start_at && data.due_at) {
        return Date.parse(data.due_at) >= Date.parse(data.start_at);
      }
      return true;
    },
    {
      message: 'Due date must be on or after the start date.',
      path: ['due_at'],
    },
  );

export type UpdateTaskInput = z.input<typeof updateTaskSchema>;
export type UpdateTaskValues = z.output<typeof updateTaskSchema>;

export const createSubtaskSchema = z.object({
  parent_task_id: uuidSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Subtask title is required.')
    .max(200, 'Subtask title must be 200 characters or fewer.'),
  priority: taskPrioritySchema.default('medium'),
  due_at: optionalIsoDatetimeSchema.optional().default(null),
});

export type CreateSubtaskInput = z.input<typeof createSubtaskSchema>;
export type CreateSubtaskValues = z.output<typeof createSubtaskSchema>;

/* ========================================================================== */
/* Checklists & Checklist Items                                               */
/* ========================================================================== */

export const createChecklistSchema = z.object({
  task_id: uuidSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Checklist title is required.')
    .max(120, 'Checklist title must be 120 characters or fewer.'),
});

export type CreateChecklistInput = z.input<typeof createChecklistSchema>;
export type CreateChecklistValues = z.output<typeof createChecklistSchema>;

export const createChecklistItemSchema = z.object({
  checklist_id: uuidSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Checklist item cannot be empty.')
    .max(200, 'Checklist item must be 200 characters or fewer.'),
});

export type CreateChecklistItemInput = z.input<typeof createChecklistItemSchema>;
export type CreateChecklistItemValues = z.output<typeof createChecklistItemSchema>;

export const toggleChecklistItemSchema = z.object({
  item_id: uuidSchema,
  is_completed: z.boolean(),
});

export type ToggleChecklistItemValues = z.output<typeof toggleChecklistItemSchema>;

/* ========================================================================== */
/* Comments & Dependencies                                                    */
/* ========================================================================== */

export const createTaskCommentSchema = z.object({
  task_id: uuidSchema,
  content: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty.')
    .max(2000, 'Comment must be 2,000 characters or fewer.'),
});

export type CreateTaskCommentInput = z.input<typeof createTaskCommentSchema>;
export type CreateTaskCommentValues = z.output<typeof createTaskCommentSchema>;

export const createTaskDependencySchema = z
  .object({
    task_id: uuidSchema,
    depends_on_task_id: uuidSchema,
  })
  .refine((val) => val.task_id !== val.depends_on_task_id, {
    message: 'A task cannot depend on itself.',
    path: ['depends_on_task_id'],
  });

export type CreateTaskDependencyInput = z.input<typeof createTaskDependencySchema>;
export type CreateTaskDependencyValues = z.output<typeof createTaskDependencySchema>;

/* ========================================================================== */
/* AI Priority Decision & Override (BUILD-BRIEF.md §5)                        */
/* ========================================================================== */

export const aiPriorityOverrideSchema = z
  .object({
    task_id: uuidSchema,
    ai_priority_level: aiPriorityLevelSchema,
    ai_priority_score: z.number().int().min(0).max(100),
    ai_suggested_priority: taskPrioritySchema,
    ai_reasoning: z.string().trim().max(1000).optional().default(''),
    ai_confidence: z.number().min(0).max(1).optional().default(0.8),
    escalation_state: escalationStateSchema.optional().default('on_track'),
    founder_priority: taskPrioritySchema,
    decision: z.enum(['accepted', 'overridden']),
    reason: z
      .string()
      .trim()
      .max(500, 'Override reason must be 500 characters or fewer.')
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
  })
  .refine(
    (val) => val.decision !== 'overridden' || (val.reason !== null && val.reason.length >= 3),
    {
      message: 'Please add a brief reason (at least 3 characters) when overriding AI priority.',
      path: ['reason'],
    },
  );

export type AiPriorityOverrideInput = z.input<typeof aiPriorityOverrideSchema>;
export type AiPriorityOverrideValues = z.output<typeof aiPriorityOverrideSchema>;
