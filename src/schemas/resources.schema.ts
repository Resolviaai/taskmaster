import { z } from 'zod';

import { resourceTypeSchema } from '@/schemas/enums';

/**
 * Zod schemas and strict URL safety validators for Saved Links & Resources
 * (Epic 3A / User Story RS-01).
 *
 * Security invariant: External URLs MUST validate to `http:` or `https:`
 * protocol only, rejecting `javascript:`, `data:`, `vbscript:`, `file:`, etc.
 */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional();

/**
 * Validates that a URL uses strictly `http://` or `https://` with a non-empty host.
 * Prevents `javascript:`, `data:`, `vbscript:`, `file:`, and protocol-relative XSS vectors.
 */
export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;

  // Reject control characters or whitespace-smuggled protocols like "java\tscript:"
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;

  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

/** Extracts a clean display host (e.g. `figma.com`) from a safe http/https URL. */
export function extractUrlHost(raw: string | null | undefined): string | null {
  if (!isSafeHttpUrl(raw)) return null;
  try {
    const host = new URL(raw!.trim()).hostname;
    return host.replace(/^www\./i, '');
  } catch {
    return null;
  }
}

export const safeOptionalHttpUrlSchema = z
  .string()
  .trim()
  .max(2048, 'URL is too long')
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional()
  .refine((val) => !val || isSafeHttpUrl(val), {
    message: 'Enter a valid http:// or https:// URL',
  });

const uuidArraySchema = z
  .array(z.string().trim().regex(UUID_REGEX, 'Invalid identifier'))
  .default([]);

/* ========================================================================== */
/* Resource Create / Update                                                   */
/* ========================================================================== */

export const createResourceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(180, 'Title must be 180 characters or fewer'),
  url: safeOptionalHttpUrlSchema,
  description: optionalTrimmedString(2000),
  resource_type: resourceTypeSchema.default('link'),
  notes: optionalTrimmedString(5000),
  is_favorite: z.boolean().default(false),
  category_ids: uuidArraySchema,
  collection_ids: uuidArraySchema,
});

export type CreateResourceInput = z.input<typeof createResourceSchema>;
export type CreateResourcePayload = z.output<typeof createResourceSchema>;

export const updateResourceSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Title is required')
      .max(180, 'Title must be 180 characters or fewer')
      .optional(),
    url: safeOptionalHttpUrlSchema,
    description: optionalTrimmedString(2000),
    resource_type: resourceTypeSchema.optional(),
    notes: optionalTrimmedString(5000),
    is_favorite: z.boolean().optional(),
    category_ids: z.array(z.string().trim().regex(UUID_REGEX, 'Invalid identifier')).optional(),
    collection_ids: z.array(z.string().trim().regex(UUID_REGEX, 'Invalid identifier')).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be updated',
  });

export type UpdateResourceInput = z.input<typeof updateResourceSchema>;
export type UpdateResourcePayload = z.output<typeof updateResourceSchema>;

/* ========================================================================== */
/* Categories & Collections                                                   */
/* ========================================================================== */

export const createResourceCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required')
    .max(80, 'Category name must be 80 characters or fewer'),
});

export type CreateResourceCategoryInput = z.input<typeof createResourceCategorySchema>;

export const createResourceCollectionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Collection name is required')
    .max(100, 'Collection name must be 100 characters or fewer'),
  description: optionalTrimmedString(500),
});

export type CreateResourceCollectionInput = z.input<typeof createResourceCollectionSchema>;
