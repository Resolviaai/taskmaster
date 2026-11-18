import { z } from 'zod';

import {
  inboxSourceTypeSchema,
  inboxStatusSchema,
  resourceTypeSchema,
  taskPrioritySchema,
  taskTypeSchema,
} from '@/schemas/enums';

/* ========================================================================== */
/* Safe URL & Shared Field Helpers                                            */
/* ========================================================================== */

const uuidSchema = z.string().uuid('Invalid identifier.');

/**
 * Validates that a URL (when present) uses `http:` or `https:` protocol only,
 * preventing `javascript:`, `data:`, or other unsafe URI schemes.
 */
export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const optionalSafeHttpUrlSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (!val) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine((val) => val === null || isValidHttpUrl(val), {
    message: 'Enter a valid URL starting with http:// or https://.',
  });

const optionalUuidSchema = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || z.string().uuid().safeParse(val).success, {
    message: 'Select a valid option.',
  });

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

const optionalEstimatedMinutesSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined || val === '') return null;
    const num = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(num) ? Math.round(num) : Number.NaN;
  })
  .refine(
    (val) => val === null || (Number.isInteger(val) && val > 0 && val <= 10_080),
    { message: 'Estimated time must be between 1 minute and 7 days.' },
  );

/* ========================================================================== */
/* Filter Chips                                                               */
/* ========================================================================== */

export const INBOX_FILTER_CHIPS = [
  'unprocessed',
  'pending',
  'in_progress',
  'completed',
  'archived',
  'all',
] as const;

export const inboxFilterChipSchema = z.enum(INBOX_FILTER_CHIPS);
export type InboxFilterChip = z.infer<typeof inboxFilterChipSchema>;

/* ========================================================================== */
/* Capture & Update Inbox Item                                                */
/* ========================================================================== */

export const createInboxItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required.')
    .max(200, 'Title must be 200 characters or fewer.'),
  content: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      const trimmed = val?.trim() ?? '';
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((val) => val === null || val.length <= 4000, {
      message: 'Details must be 4,000 characters or fewer.',
    }),
  source_type: inboxSourceTypeSchema.default('manual'),
  source_url: optionalSafeHttpUrlSchema.optional().default(null),
  sender: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      const trimmed = val?.trim() ?? '';
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((val) => val === null || val.length <= 160, {
      message: 'Sender must be 160 characters or fewer.',
    }),
  priority: taskPrioritySchema.nullable().optional().default('medium'),
  assigned_to: optionalUuidSchema.optional().default(null),
  received_at: optionalIsoDatetimeSchema.optional().default(null),
});

export type CreateInboxItemInput = z.input<typeof createInboxItemSchema>;
export type CreateInboxItemValues = z.output<typeof createInboxItemSchema>;

export const updateInboxItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required.')
    .max(200, 'Title must be 200 characters or fewer.')
    .optional(),
  content: z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((val) => val === undefined || val === null || val.length <= 4000, {
      message: 'Details must be 4,000 characters or fewer.',
    }),
  source_type: inboxSourceTypeSchema.optional(),
  source_url: optionalSafeHttpUrlSchema.optional(),
  sender: z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((val) => val === undefined || val === null || val.length <= 160, {
      message: 'Sender must be 160 characters or fewer.',
    }),
  status: inboxStatusSchema.optional(),
  priority: taskPrioritySchema.nullable().optional(),
  assigned_to: optionalUuidSchema.optional(),
});

export type UpdateInboxItemInput = z.input<typeof updateInboxItemSchema>;
export type UpdateInboxItemValues = z.output<typeof updateInboxItemSchema>;

/* ========================================================================== */
/* Convert to Task / Saved Resource                                           */
/* ========================================================================== */

export const convertInboxToTaskSchema = z.object({
  inbox_item_id: uuidSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required.')
    .max(200, 'Task title must be 200 characters or fewer.'),
  description: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      const trimmed = val?.trim() ?? '';
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((val) => val === null || val.length <= 4000, {
      message: 'Description must be 4,000 characters or fewer.',
    }),
  priority: taskPrioritySchema.default('medium'),
  task_type: taskTypeSchema.default('general'),
  due_at: optionalIsoDatetimeSchema.optional().default(null),
  estimated_minutes: optionalEstimatedMinutesSchema.optional().default(null),
  assignee_ids: z.array(uuidSchema).default([]),
  is_promised_commitment: z.boolean().default(false),
});

export type ConvertInboxToTaskInput = z.input<typeof convertInboxToTaskSchema>;
export type ConvertInboxToTaskValues = z.output<typeof convertInboxToTaskSchema>;

export const convertInboxToResourceSchema = z.object({
  inbox_item_id: uuidSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Resource title is required.')
    .max(200, 'Resource title must be 200 characters or fewer.'),
  url: optionalSafeHttpUrlSchema.optional().default(null),
  resource_type: resourceTypeSchema.default('link'),
  description: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      const trimmed = val?.trim() ?? '';
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((val) => val === null || val.length <= 2000, {
      message: 'Description must be 2,000 characters or fewer.',
    }),
  notes: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      const trimmed = val?.trim() ?? '';
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((val) => val === null || val.length <= 4000, {
      message: 'Notes must be 4,000 characters or fewer.',
    }),
  category_id: optionalUuidSchema.optional().default(null),
  is_favorite: z.boolean().default(false),
});

export type ConvertInboxToResourceInput = z.input<typeof convertInboxToResourceSchema>;
export type ConvertInboxToResourceValues = z.output<typeof convertInboxToResourceSchema>;
