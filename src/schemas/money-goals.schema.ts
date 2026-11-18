import { z } from 'zod';

import {
  compareDecimalStrings,
  formatDecimalForStorage,
  percentOfDecimalStrings,
  subDecimalStrings,
  sumDecimalStrings,
} from '@/lib/api';
import {
  moneyGoalStatusSchema,
  moneyGoalTypeSchema,
} from '@/schemas/enums';
import {
  currencySchema,
  isoDateSchema,
  optionalIsoDateSchema,
  positiveAmountSchema,
} from '@/schemas/finance.schema';

/* ========================================================================== */
/* Reusable Primitives                                                        */
/* ========================================================================== */

const optionalTextSchema = z
  .string()
  .trim()
  .max(1000, 'Text must be 1,000 characters or fewer.')
  .optional()
  .nullable()
  .transform((v) => (!v ? null : v));

const optionalUuidSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (!v ? null : v))
  .refine((v) => v === null || z.string().uuid().safeParse(v).success, {
    message: 'Invalid reference identifier.',
  });

const optionalPositiveAmountSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (!v ? null : v))
  .superRefine((v, ctx) => {
    if (v === null) return;
    if (!/^\d+(?:\.\d{1,4})?$/.test(v)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid positive amount (up to 4 decimal places).',
      });
      return;
    }
    if (compareDecimalStrings(v, '0') <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Milestone target amount must be greater than zero.',
      });
    }
  })
  .transform((v) => (v === null ? null : formatDecimalForStorage(v, 2)));

/* ========================================================================== */
/* Goal, Contribution & Milestone Schemas                                     */
/* ========================================================================== */

const moneyGoalBaseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Goal title must be at least 2 characters.')
    .max(160, 'Goal title is too long.'),
  description: optionalTextSchema,
  target_amount: positiveAmountSchema,
  currency: currencySchema.default('INR'),
  goal_type: moneyGoalTypeSchema.default('company'),
  owner_id: optionalUuidSchema,
  start_date: optionalIsoDateSchema,
  target_date: optionalIsoDateSchema,
  status: moneyGoalStatusSchema.default('active'),
});

export const createMoneyGoalSchema = moneyGoalBaseSchema.superRefine((val, ctx) => {
  if (val.start_date && val.target_date && val.target_date < val.start_date) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['target_date'],
      message: 'Target date must be on or after the start date.',
    });
  }
});

export type CreateMoneyGoalInput = z.input<typeof createMoneyGoalSchema>;

export const updateMoneyGoalSchema = moneyGoalBaseSchema
  .extend({
    id: z.string().uuid('Invalid goal identifier.'),
  })
  .superRefine((val, ctx) => {
    if (val.start_date && val.target_date && val.target_date < val.start_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['target_date'],
        message: 'Target date must be on or after the start date.',
      });
    }
  });

export type UpdateMoneyGoalInput = z.input<typeof updateMoneyGoalSchema>;

export const updateMoneyGoalStatusSchema = z.object({
  goal_id: z.string().uuid('Invalid goal identifier.'),
  status: moneyGoalStatusSchema,
});

export const createGoalContributionSchema = z.object({
  goal_id: z.string().uuid('Invalid goal identifier.'),
  amount: positiveAmountSchema,
  currency: currencySchema.default('INR'),
  contribution_date: isoDateSchema,
  payment_id: optionalUuidSchema,
  notes: optionalTextSchema,
});

export type CreateGoalContributionInput = z.input<typeof createGoalContributionSchema>;

export const createGoalMilestoneSchema = z.object({
  goal_id: z.string().uuid('Invalid goal identifier.'),
  title: z
    .string()
    .trim()
    .min(2, 'Milestone title must be at least 2 characters.')
    .max(160, 'Milestone title is too long.'),
  target_amount: optionalPositiveAmountSchema,
  target_date: optionalIsoDateSchema,
});

export type CreateGoalMilestoneInput = z.input<typeof createGoalMilestoneSchema>;

/* ========================================================================== */
/* Pure BigInt Progress & Milestone Evaluation Helpers (Zero Float Math)      */
/* ========================================================================== */

export interface MoneyGoalProgress {
  targetAmount: string;
  contributedAmount: string;
  remainingAmount: string;
  /** Clamped 0..100 for progress bar display. */
  progressPercent: number;
  /** Unclamped exact integer percent (e.g. 120% if exceeded). */
  rawPercent: number;
  isTargetReached: boolean;
}

/**
 * Computes goal progress strictly from recorded contributions
 * (`SUM(money_goal_contributions.amount) / target_amount`) using pure BigInt
 * decimal string math — NEVER raw income aggregates, NEVER JS float math.
 */
export function computeGoalProgress(
  targetAmount: string,
  contributionAmounts: readonly string[],
): MoneyGoalProgress {
  const target = formatDecimalForStorage(targetAmount, 2);
  const contributed = sumDecimalStrings(contributionAmounts, 2);
  const rawRemaining = subDecimalStrings(target, contributed, 2);
  const remaining = compareDecimalStrings(rawRemaining, '0') > 0 ? rawRemaining : '0.00';

  const rawPercent = percentOfDecimalStrings(contributed, target, 0);
  const progressPercent = Math.max(0, Math.min(100, rawPercent));
  const isTargetReached =
    compareDecimalStrings(target, '0') > 0 && compareDecimalStrings(contributed, target) >= 0;

  return {
    targetAmount: target,
    contributedAmount: contributed,
    remainingAmount: remaining,
    progressPercent,
    rawPercent,
    isTargetReached,
  };
}

export interface MilestoneLike {
  id: string;
  title: string;
  target_amount: string | null;
  target_date: string | null;
  completed_at: string | null;
}

export interface EvaluatedMilestone<T extends MilestoneLike = MilestoneLike> {
  milestone: T;
  manuallyCompleted: boolean;
  autoReached: boolean;
  reached: boolean;
  progressPercent: number;
}

/**
 * Evaluates whether a milestone has been reached (either manually marked
 * completed OR `contributedAmount >= milestone.target_amount` via BigInt).
 */
export function evaluateGoalMilestone<T extends MilestoneLike>(
  milestone: T,
  contributedAmount: string,
): EvaluatedMilestone<T> {
  const manuallyCompleted = Boolean(milestone.completed_at);
  const hasTarget =
    milestone.target_amount !== null && compareDecimalStrings(milestone.target_amount, '0') > 0;
  const autoReached =
    hasTarget && compareDecimalStrings(contributedAmount, milestone.target_amount!) >= 0;
  const reached = manuallyCompleted || autoReached;

  const progressPercent = reached
    ? 100
    : hasTarget
      ? Math.max(0, Math.min(100, percentOfDecimalStrings(contributedAmount, milestone.target_amount!, 0)))
      : 0;

  return {
    milestone,
    manuallyCompleted,
    autoReached,
    reached,
    progressPercent,
  };
}
