import { z } from 'zod';

import { availabilityStatusSchema, type AvailabilityStatus } from '@/schemas/enums';

/**
 * Zod schemas and time-window helpers for Founder Availability
 * (Epic 3F / User Story AV-01, backed by `0004_notifications_availability.sql`).
 *
 * Enforces DB constraint: `ends_at > starts_at` and `status IN ('available', 'unavailable')`.
 */

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .transform((val) => (val.length === 0 ? null : val))
    .nullable()
    .optional();

function parseValidTimestamp(value: string): number {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? Number.NaN : ms;
}

export const availabilityEntrySchema = z
  .object({
    status: availabilityStatusSchema.default('unavailable'),
    starts_at: z
      .string()
      .trim()
      .min(1, 'Start time is required')
      .refine((v) => Number.isFinite(parseValidTimestamp(v)), {
        message: 'Enter a valid start date and time',
      }),
    ends_at: z
      .string()
      .trim()
      .min(1, 'End time is required')
      .refine((v) => Number.isFinite(parseValidTimestamp(v)), {
        message: 'Enter a valid end date and time',
      }),
    all_day: z.boolean().default(false),
    reason: optionalTrimmedString(400),
  })
  .refine(
    (data) => {
      const startMs = parseValidTimestamp(data.starts_at);
      const endMs = parseValidTimestamp(data.ends_at);
      return Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs;
    },
    {
      message: 'End time must be after start time',
      path: ['ends_at'],
    },
  );

export type AvailabilityEntryInput = z.input<typeof availabilityEntrySchema>;
export type AvailabilityEntryPayload = z.output<typeof availabilityEntrySchema>;

export interface AvailabilityEntryLike {
  id: string;
  user_id: string;
  status: string;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  reason: string | null;
}

/** True when `nowMs` falls within `[starts_at, ends_at)`. */
export function isAvailabilityEntryActive(
  entry: Pick<AvailabilityEntryLike, 'starts_at' | 'ends_at'>,
  nowMs: number = Date.now(),
): boolean {
  const start = parseValidTimestamp(entry.starts_at);
  const end = parseValidTimestamp(entry.ends_at);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  return start <= nowMs && nowMs < end;
}

/**
 * Resolves a founder's live status at `nowMs`.
 * Any active `'unavailable'` entry takes precedence over default `'available'`.
 */
export function resolveFounderLiveAvailability<T extends AvailabilityEntryLike>(
  entries: readonly T[],
  userId: string,
  nowMs: number = Date.now(),
): { status: AvailabilityStatus; activeEntry: T | null } {
  const activeForUser = entries.filter(
    (entry) => entry.user_id === userId && isAvailabilityEntryActive(entry, nowMs),
  );
  const unavailable = activeForUser.find((entry) => entry.status === 'unavailable');
  if (unavailable) {
    return { status: 'unavailable', activeEntry: unavailable };
  }
  const available = activeForUser.find((entry) => entry.status === 'available') ?? null;
  return { status: 'available', activeEntry: available };
}

/**
 * Builds an ISO range for an all-day block spanning `startDateYmd` through
 * `endDateYmd` (inclusive) in local time so `ends_at > starts_at` always holds.
 */
export function buildAllDayIsoRange(
  startDateYmd: string,
  endDateYmd: string,
): { starts_at: string; ends_at: string } {
  const start = new Date(`${startDateYmd}T00:00:00`);
  const end = new Date(`${endDateYmd}T23:59:59`);
  return {
    starts_at: Number.isNaN(start.getTime()) ? '' : start.toISOString(),
    ends_at: Number.isNaN(end.getTime()) ? '' : end.toISOString(),
  };
}
