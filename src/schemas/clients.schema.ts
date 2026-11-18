import { z } from 'zod';

import { clientStatusSchema } from '@/schemas/enums';

/**
 * Zod schemas and input types for the Clients CRM module.
 * Mirrors exact live columns & CHECK constraints in `docs/db/TABLES.md`:
 * - `clients` (default status = 'prospect')
 * - `client_contacts` (`is_primary` boolean)
 * - `client_notes`
 * - `client_rates` (amount >= 0, default currency = 'USD', default pricing_unit = 'minute')
 * - `client_status_history` (append-only status transitions)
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

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const optionalIsoDate = z
  .string()
  .trim()
  .transform((val) => (val.length === 0 ? null : val))
  .nullable()
  .optional()
  .refine((val) => !val || ISO_DATE_REGEX.test(val), {
    message: 'Use YYYY-MM-DD date format',
  });

/** Common ISO-4217 currency presets for client rates & invoices. */
export const CLIENT_CURRENCY_OPTIONS = [
  'USD',
  'INR',
  'EUR',
  'GBP',
  'AED',
  'CAD',
  'AUD',
  'SGD',
] as const;

/** Common pricing units for client service rates (`client_rates.pricing_unit`). */
export const CLIENT_PRICING_UNIT_OPTIONS = [
  'minute',
  'video',
  'hour',
  'deliverable',
  'month',
  'project',
] as const;

/** Non-negative decimal string validator matching PostgreSQL `CHECK (amount >= 0)`. */
export const nonNegativeDecimalStringSchema = z
  .string()
  .trim()
  .min(1, 'Amount is required')
  .regex(/^\d+(?:\.\d{1,4})?$/, 'Enter a valid non-negative amount (e.g. 120 or 120.50)');

/* ========================================================================== */
/* Client Create / Update                                                     */
/* ========================================================================== */

export const createClientSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Client name is required')
    .max(160, 'Client name must be 160 characters or fewer'),
  company_name: optionalTrimmedString(160),
  email: optionalEmail,
  phone: optionalTrimmedString(40),
  country: optionalTrimmedString(100),
  timezone: optionalTrimmedString(100),
  industry: optionalTrimmedString(100),
  source: optionalTrimmedString(100),
  status: clientStatusSchema.default('prospect'),
  payment_terms: optionalTrimmedString(200),
  internal_notes: optionalTrimmedString(4000),
});

export type CreateClientInput = z.input<typeof createClientSchema>;
export type CreateClientPayload = z.output<typeof createClientSchema>;

export const updateClientSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Client name is required')
      .max(160, 'Client name must be 160 characters or fewer')
      .optional(),
    company_name: optionalTrimmedString(160),
    email: optionalEmail,
    phone: optionalTrimmedString(40),
    country: optionalTrimmedString(100),
    timezone: optionalTrimmedString(100),
    industry: optionalTrimmedString(100),
    source: optionalTrimmedString(100),
    status: clientStatusSchema.optional(),
    payment_terms: optionalTrimmedString(200),
    internal_notes: optionalTrimmedString(4000),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be updated',
  });

export type UpdateClientInput = z.input<typeof updateClientSchema>;
export type UpdateClientPayload = z.output<typeof updateClientSchema>;

/* ========================================================================== */
/* Client Status Change                                                       */
/* ========================================================================== */

export const clientStatusChangeSchema = z.object({
  old_status: clientStatusSchema.nullable().optional(),
  new_status: clientStatusSchema,
  notes: optionalTrimmedString(1000),
});

export type ClientStatusChangeInput = z.input<typeof clientStatusChangeSchema>;
export type ClientStatusChangePayload = z.output<typeof clientStatusChangeSchema>;

/* ========================================================================== */
/* Client Contact                                                             */
/* ========================================================================== */

export const createClientContactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Contact name is required')
    .max(120, 'Contact name must be 120 characters or fewer'),
  email: optionalEmail,
  phone: optionalTrimmedString(40),
  designation: optionalTrimmedString(120),
  is_primary: z.boolean().default(false),
});

export type CreateClientContactInput = z.input<typeof createClientContactSchema>;
export type CreateClientContactPayload = z.output<typeof createClientContactSchema>;

/* ========================================================================== */
/* Client Note                                                                */
/* ========================================================================== */

export const createClientNoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Note content is required')
    .max(5000, 'Note must be 5000 characters or fewer'),
});

export type CreateClientNoteInput = z.input<typeof createClientNoteSchema>;
export type CreateClientNotePayload = z.output<typeof createClientNoteSchema>;

/* ========================================================================== */
/* Client Rate (explicit currency default 'USD', pricing_unit default 'minute') */
/* ========================================================================== */

export const createClientRateSchema = z
  .object({
    service_name: z
      .string()
      .trim()
      .min(1, 'Service name is required')
      .max(160, 'Service name must be 160 characters or fewer'),
    amount: nonNegativeDecimalStringSchema,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Use a 3-letter currency code (e.g. USD, INR)')
      .default('USD'),
    pricing_unit: z
      .string()
      .trim()
      .min(1, 'Pricing unit is required')
      .max(60, 'Pricing unit must be 60 characters or fewer')
      .default('minute'),
    effective_from: z
      .string()
      .trim()
      .regex(ISO_DATE_REGEX, 'Use YYYY-MM-DD date format')
      .optional(),
    effective_until: optionalIsoDate,
  })
  .refine(
    (data) => {
      if (data.effective_from && data.effective_until) {
        return data.effective_until >= data.effective_from;
      }
      return true;
    },
    {
      message: 'Effective until date must be on or after effective from date',
      path: ['effective_until'],
    },
  );

export type CreateClientRateInput = z.input<typeof createClientRateSchema>;
export type CreateClientRatePayload = z.output<typeof createClientRateSchema>;
