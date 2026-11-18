import { z } from 'zod';

import {
  VAULT_SENSITIVITIES,
  vaultSensitivitySchema,
  type VaultSensitivity,
} from '@/schemas/enums';

export { VAULT_SENSITIVITIES, vaultSensitivitySchema };
export type { VaultSensitivity };

export const VAULT_ACCESS_ACTIONS = ['created', 'viewed', 'copied', 'updated'] as const;
export const vaultAccessActionSchema = z.enum(VAULT_ACCESS_ACTIONS);
export type VaultAccessAction = z.infer<typeof vaultAccessActionSchema>;

export const VAULT_ACCESS_ACTION_LABELS: Record<VaultAccessAction, string> = {
  created: 'Created',
  viewed: 'Revealed / Viewed',
  copied: 'Copied',
  updated: 'Updated',
};

const optionalTrimmedText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional();

const optionalIsoTimestampSchema = z
  .string()
  .trim()
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional()
  .refine(
    (value) => !value || Number.isFinite(Date.parse(value)),
    'Please enter a valid expiration date.',
  );

export const createVaultItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required.')
    .max(160, 'Title must be 160 characters or fewer.'),
  content: z
    .string()
    .trim()
    .min(1, 'Details content is required.')
    .max(20000, 'Content must be 20,000 characters or fewer.'),
  category: optionalTrimmedText(80, 'Category'),
  sensitivity: vaultSensitivitySchema.default('normal'),
  expires_at: optionalIsoTimestampSchema,
});

export const updateVaultItemSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required.')
    .max(160, 'Title must be 160 characters or fewer.')
    .optional(),
  content: z
    .string()
    .trim()
    .min(1, 'Details content is required.')
    .max(20000, 'Content must be 20,000 characters or fewer.')
    .optional(),
  category: optionalTrimmedText(80, 'Category'),
  sensitivity: vaultSensitivitySchema.optional(),
  expires_at: optionalIsoTimestampSchema,
});

export type CreateVaultItemInput = z.input<typeof createVaultItemSchema>;
export type UpdateVaultItemInput = z.input<typeof updateVaultItemSchema>;

/** True when sensitivity requires explicit click-to-reveal masking. */
export function requiresExplicitReveal(sensitivity: string | null | undefined): boolean {
  return sensitivity === 'confidential' || sensitivity === 'restricted';
}

/** True when a vault item's `expires_at` timestamp is in the past. */
export function isVaultItemExpired(
  expiresAt: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!expiresAt) return false;
  const ts = Date.parse(expiresAt);
  if (!Number.isFinite(ts)) return false;
  return ts <= nowMs;
}

/** Formats any vault access action into a human-readable audit label. */
export function formatVaultActionLabel(action: string): string {
  return (
    (VAULT_ACCESS_ACTION_LABELS as Record<string, string>)[action] ??
    action.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  );
}
