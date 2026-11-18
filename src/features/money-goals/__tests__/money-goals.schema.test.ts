import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: vi.fn(),
    },
  },
}));

import {
  computeGoalProgress,
  createGoalContributionSchema,
  createGoalMilestoneSchema,
  createMoneyGoalSchema,
  evaluateGoalMilestone,
} from '@/schemas/money-goals.schema';

const GOAL_ID = '11111111-1111-4111-8111-111111111111';
const PAYMENT_ID = '22222222-2222-4222-8222-222222222222';

describe('money goal, contribution & milestone schemas (MG-01)', () => {
  it('validates goal creation and normalizes positive BigInt target amount', () => {
    const ok = createMoneyGoalSchema.parse({
      title: '₹25L Annual Reserve',
      target_amount: '2500000',
      start_date: '2026-01-01',
      target_date: '2026-12-31',
    });

    expect(ok.target_amount).toBe('2500000.00');
    expect(ok.currency).toBe('INR');
    expect(ok.goal_type).toBe('company');
    expect(ok.status).toBe('active');
  });

  it('rejects target_amount <= 0 and target_date earlier than start_date', () => {
    expect(
      createMoneyGoalSchema.safeParse({
        title: 'Zero goal',
        target_amount: '0',
      }).success,
    ).toBe(false);

    expect(
      createMoneyGoalSchema.safeParse({
        title: 'Inverted dates',
        target_amount: '50000',
        start_date: '2026-12-31',
        target_date: '2026-01-01',
      }).success,
    ).toBe(false);
  });

  it('validates contributions with optional Finance payment_id link', () => {
    const ok = createGoalContributionSchema.parse({
      goal_id: GOAL_ID,
      amount: '500000',
      contribution_date: '2026-11-15',
      payment_id: PAYMENT_ID,
      notes: 'Q4 retainer allocation',
    });
    expect(ok.amount).toBe('500000.00');
    expect(ok.payment_id).toBe(PAYMENT_ID);

    expect(
      createGoalContributionSchema.safeParse({
        goal_id: GOAL_ID,
        amount: '-100',
        contribution_date: '2026-11-15',
      }).success,
    ).toBe(false);
  });

  it('validates milestones with optional positive target_amount', () => {
    const ok = createGoalMilestoneSchema.parse({
      goal_id: GOAL_ID,
      title: 'First ₹5L checkpoint',
      target_amount: '500000',
      target_date: '2026-06-30',
    });
    expect(ok.target_amount).toBe('500000.00');

    expect(
      createGoalMilestoneSchema.safeParse({
        goal_id: GOAL_ID,
        title: 'Bad milestone amount',
        target_amount: '0',
      }).success,
    ).toBe(false);
  });
});

describe('BigInt contribution progress calculation (zero float drift)', () => {
  it('computes ₹5,00,000 / ₹25,00,000 = 20% accurately', () => {
    const res = computeGoalProgress('2500000', ['500000']);
    expect(res).toEqual({
      targetAmount: '2500000.00',
      contributedAmount: '500000.00',
      remainingAmount: '2000000.00',
      progressPercent: 20,
      rawPercent: 20,
      isTargetReached: false,
    });
  });

  it('sums paise contributions losslessly without floating-point error', () => {
    const res = computeGoalProgress('100.30', ['50.10', '50.20']);
    expect(res.contributedAmount).toBe('100.30');
    expect(res.remainingAmount).toBe('0.00');
    expect(res.progressPercent).toBe(100);
    expect(res.isTargetReached).toBe(true);
  });

  it('clamps progressPercent to 100 while preserving exact rawPercent when exceeded', () => {
    const res = computeGoalProgress('100000', ['75000', '50000']);
    expect(res.contributedAmount).toBe('125000.00');
    expect(res.remainingAmount).toBe('0.00');
    expect(res.progressPercent).toBe(100);
    expect(res.rawPercent).toBe(125);
    expect(res.isTargetReached).toBe(true);
  });
});

describe('milestone reached calculation', () => {
  it('auto-marks milestone reached when contributions >= milestone.target_amount', () => {
    const ev = evaluateGoalMilestone(
      {
        id: 'm1',
        title: 'First ₹5L',
        target_amount: '500000.00',
        target_date: '2026-06-30',
        completed_at: null,
      },
      '500000.00',
    );
    expect(ev.autoReached).toBe(true);
    expect(ev.manuallyCompleted).toBe(false);
    expect(ev.reached).toBe(true);
    expect(ev.progressPercent).toBe(100);
  });

  it('computes partial milestone progress when below target_amount', () => {
    const ev = evaluateGoalMilestone(
      {
        id: 'm2',
        title: 'Halfway ₹12.5L',
        target_amount: '1250000.00',
        target_date: null,
        completed_at: null,
      },
      '500000.00',
    );
    expect(ev.reached).toBe(false);
    expect(ev.progressPercent).toBe(40);
  });

  it('respects manual completed_at even for amount-less checkpoints', () => {
    const ev = evaluateGoalMilestone(
      {
        id: 'm3',
        title: 'Open dedicated reserve account',
        target_amount: null,
        target_date: null,
        completed_at: '2026-11-10T10:00:00.000Z',
      },
      '0.00',
    );
    expect(ev.manuallyCompleted).toBe(true);
    expect(ev.autoReached).toBe(false);
    expect(ev.reached).toBe(true);
    expect(ev.progressPercent).toBe(100);
  });
});
