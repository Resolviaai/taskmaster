import { z } from 'zod';

import { clientSharedItemStatusSchema, type ClientSharedItemStatus } from '@/schemas/enums';

/**
 * Zod schemas and input types for the Client Info-Sharing Tracker (Epic 2D / CS-01).
 * Verified against exact live columns in `src/types/database.types.ts` & `docs/db/TABLES.md`:
 * - `client_shared_items` (no `updated_at` column in live schema)
 * - `client_share_events` (`channel`, `version_shared`, `notes`, `shared_by`, `shared_at`)
 * - `client_share_recipients` (`contact_name`, `contact_email`)
 */

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional();

const optionalEmail = z
  .string()
  .trim()
  .max(254, 'Email is too long')
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional()
  .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
    message: 'Enter a valid email address',
  });

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Common information types for `client_shared_items.information_type`. */
export const SHARED_INFORMATION_TYPES = [
  'Deliverable',
  'Sample',
  'Proposal',
  'Pricing / Quote',
  'Creative Brief',
  'Contract / Legal',
  'Report',
  'Asset / Access',
  'Other',
] as const;

/** Common delivery channels for `client_share_events.channel`. */
export const SHARE_CHANNELS = [
  'WhatsApp',
  'Email',
  'Google Drive',
  'Slack',
  'Loom',
  'Frame.io',
  'Meeting / Call',
  'Other',
] as const;

/* ========================================================================== */
/* Shared Item Create / Update                                                */
/* ========================================================================== */

export const createSharedItemSchema = z.object({
  client_id: z
    .string()
    .trim()
    .min(1, 'Select a client')
    .regex(UUID_REGEX, 'Select a valid client'),
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(180, 'Title must be 180 characters or fewer'),
  description: optionalTrimmedString(2000),
  information_type: optionalTrimmedString(80),
  current_version: optionalTrimmedString(40),
  status: clientSharedItemStatusSchema.default('pending'),
});

export type CreateSharedItemInput = z.input<typeof createSharedItemSchema>;
export type CreateSharedItemPayload = z.output<typeof createSharedItemSchema>;

export const updateSharedItemSchema = z
  .object({
    client_id: z.string().trim().regex(UUID_REGEX, 'Select a valid client').optional(),
    title: z
      .string()
      .trim()
      .min(1, 'Title is required')
      .max(180, 'Title must be 180 characters or fewer')
      .optional(),
    description: optionalTrimmedString(2000),
    information_type: optionalTrimmedString(80),
    current_version: optionalTrimmedString(40),
    status: clientSharedItemStatusSchema.optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be updated',
  });

export type UpdateSharedItemInput = z.input<typeof updateSharedItemSchema>;
export type UpdateSharedItemPayload = z.output<typeof updateSharedItemSchema>;

/* ========================================================================== */
/* Share Event & Recipients ("Log Share" Flow)                                */
/* ========================================================================== */

export const shareRecipientSchema = z
  .object({
    contact_name: optionalTrimmedString(120),
    contact_email: optionalEmail,
  })
  .refine((r) => Boolean(r.contact_name || r.contact_email), {
    message: 'Enter at least a recipient name or email',
    path: ['contact_name'],
  });

export type ShareRecipientInput = z.input<typeof shareRecipientSchema>;
export type ShareRecipientPayload = z.output<typeof shareRecipientSchema>;

export const logShareEventSchema = z.object({
  channel: z
    .string()
    .trim()
    .min(1, 'Select a sharing channel')
    .max(60, 'Channel must be 60 characters or fewer'),
  version_shared: z
    .string()
    .trim()
    .min(1, 'Version is required (e.g. v1.0)')
    .max(40, 'Version must be 40 characters or fewer'),
  notes: optionalTrimmedString(2000),
  next_status: z.enum(['shared', 'updated']).optional(),
  shared_at: z.string().trim().optional(),
  recipients: z
    .array(shareRecipientSchema)
    .min(1, 'Add at least one recipient')
    .max(25, 'Maximum 25 recipients per share event'),
});

export type LogShareEventInput = z.input<typeof logShareEventSchema>;
export type LogShareEventPayload = z.output<typeof logShareEventSchema>;

/**
 * Resolves the post-share status when logging a share event:
 * - Explicit caller override (`'shared' | 'updated'`) wins.
 * - Pending or withdrawn items transition to `'shared'`.
 * - Already shared/updated items transition to `'updated'`.
 */
export function resolvePostShareStatus(
  currentStatus: ClientSharedItemStatus,
  explicitNext?: 'shared' | 'updated',
): 'shared' | 'updated' {
  if (explicitNext) return explicitNext;
  return currentStatus === 'shared' || currentStatus === 'updated' ? 'updated' : 'shared';
}
