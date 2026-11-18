import { z } from 'zod';

import {
  KNOWLEDGE_DOCUMENT_STATUSES,
  knowledgeDocumentStatusSchema,
  type KnowledgeDocumentStatus,
} from '@/schemas/enums';

export { KNOWLEDGE_DOCUMENT_STATUSES, knowledgeDocumentStatusSchema };
export type { KnowledgeDocumentStatus };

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
  .refine((val) => !val || UUID_REGEX.test(val), 'Please select a valid category.');

export const createKnowledgeCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required.')
    .max(80, 'Category name must be 80 characters or fewer.'),
});

export const createKnowledgeTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tag name is required.')
    .max(50, 'Tag name must be 50 characters or fewer.'),
});

export const createKnowledgeDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Document title is required.')
    .max(180, 'Document title must be 180 characters or fewer.'),
  description: optionalTrimmedText(500, 'Summary'),
  content: z
    .string()
    .max(100000, 'Document content must be 100,000 characters or fewer.')
    .default(''),
  category_id: optionalUuidSchema,
  status: knowledgeDocumentStatusSchema.default('draft'),
  tag_ids: z
    .array(z.string().uuid('Invalid tag identifier.'))
    .default([])
    .transform((ids) => Array.from(new Set(ids))),
});

export const updateKnowledgeDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Document title is required.')
    .max(180, 'Document title must be 180 characters or fewer.')
    .optional(),
  description: optionalTrimmedText(500, 'Summary'),
  content: z
    .string()
    .max(100000, 'Document content must be 100,000 characters or fewer.')
    .optional(),
  category_id: optionalUuidSchema,
  status: knowledgeDocumentStatusSchema.optional(),
  tag_ids: z
    .array(z.string().uuid('Invalid tag identifier.'))
    .transform((ids) => Array.from(new Set(ids)))
    .optional(),
});

export const createKnowledgeCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty.')
    .max(3000, 'Comment must be 3,000 characters or fewer.'),
});

export type CreateKnowledgeCategoryInput = z.input<typeof createKnowledgeCategorySchema>;
export type CreateKnowledgeTagInput = z.input<typeof createKnowledgeTagSchema>;
export type CreateKnowledgeDocumentInput = z.input<typeof createKnowledgeDocumentSchema>;
export type UpdateKnowledgeDocumentInput = z.input<typeof updateKnowledgeDocumentSchema>;
export type CreateKnowledgeCommentInput = z.input<typeof createKnowledgeCommentSchema>;
