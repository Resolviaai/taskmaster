import { z } from 'zod';

import { validateStorageFile, type StorageFileLike } from '@/lib/api';
import {
  taskPrioritySchema,
  taskTypeSchema,
  voiceNoteStatusSchema,
} from '@/schemas/enums';

/* ========================================================================== */
/* Filter Chips                                                               */
/* ========================================================================== */

export const VOICE_NOTE_FILTER_CHIPS = [
  'all',
  'unlistened',
  'uploaded',
  'archived',
] as const;

export const voiceNoteFilterChipSchema = z.enum(VOICE_NOTE_FILTER_CHIPS);
export type VoiceNoteFilterChip = z.infer<typeof voiceNoteFilterChipSchema>;

/* ========================================================================== */
/* Audio File Validation Helper (0003 voice-notes bucket: ≤25 MB)             */
/* ========================================================================== */

export function validateVoiceNoteFile(
  file: StorageFileLike,
): { valid: true } | { valid: false; message: string } {
  try {
    validateStorageFile('voice-notes', file);
    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      message: err instanceof Error ? err.message : 'Unsupported audio file.',
    };
  }
}

/* ========================================================================== */
/* Shared Helpers                                                             */
/* ========================================================================== */

const uuidSchema = z.string().uuid('Invalid identifier.');

const optionalDurationSecondsSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val): string | null => {
    if (val === null || val === undefined || val === '') return null;
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num) || num <= 0) return '__invalid__';
    return num.toFixed(2);
  })
  .refine(
    (val) => val === null || (val !== '__invalid__' && Number(val) > 0 && Number(val) <= 86_400),
    { message: 'Audio duration must be a valid positive number of seconds.' },
  );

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
/* Voice Note Schemas                                                         */
/* ========================================================================== */

export const createVoiceNoteMetadataSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required.')
    .max(200, 'Title must be 200 characters or fewer.'),
  description: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      const trimmed = val?.trim() ?? '';
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine((val) => val === null || val.length <= 4000, {
      message: 'Notes must be 4,000 characters or fewer.',
    }),
  duration_seconds: optionalDurationSecondsSchema.optional().default(null),
});

export type CreateVoiceNoteMetadataInput = z.input<typeof createVoiceNoteMetadataSchema>;
export type CreateVoiceNoteMetadataValues = z.output<typeof createVoiceNoteMetadataSchema>;

export const updateVoiceNoteSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required.')
    .max(200, 'Title must be 200 characters or fewer.')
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
      message: 'Notes must be 4,000 characters or fewer.',
    }),
  status: voiceNoteStatusSchema.optional(),
});

export type UpdateVoiceNoteInput = z.input<typeof updateVoiceNoteSchema>;
export type UpdateVoiceNoteValues = z.output<typeof updateVoiceNoteSchema>;

export const convertVoiceNoteToTaskSchema = z.object({
  voice_note_id: uuidSchema,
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

export type ConvertVoiceNoteToTaskInput = z.input<typeof convertVoiceNoteToTaskSchema>;
export type ConvertVoiceNoteToTaskValues = z.output<typeof convertVoiceNoteToTaskSchema>;
