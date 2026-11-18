import { describe, expect, it } from 'vitest';

import {
  aiLevelToDbPriority,
  buildPriorityOverrideRecord,
  buildTaskActivityOverrideFallback,
  dbPriorityToAiLevel,
  evaluateTaskPriority,
  scoreToAiLevel,
  sortByPriorityEvaluation,
  type PriorityEvaluationInput,
} from '@/lib/priority-engine';

const FIXED_NOW = new Date('2026-11-18T10:00:00.000Z');

function hoursFromNow(hours: number): string {
  return new Date(FIXED_NOW.getTime() + hours * 3_600_000).toISOString();
}

describe('priority-engine mappings', () => {
  it('maps P0–P4 cleanly onto canonical DB priority values', () => {
    expect(aiLevelToDbPriority('P0')).toBe('urgent');
    expect(aiLevelToDbPriority('P1')).toBe('high');
    expect(aiLevelToDbPriority('P2')).toBe('medium');
    expect(aiLevelToDbPriority('P3')).toBe('low');
    expect(aiLevelToDbPriority('P4')).toBe('low');
  });

  it('maps DB priorities back to baseline AI levels', () => {
    expect(dbPriorityToAiLevel('urgent')).toBe('P0');
    expect(dbPriorityToAiLevel('high')).toBe('P1');
    expect(dbPriorityToAiLevel('medium')).toBe('P2');
    expect(dbPriorityToAiLevel('low')).toBe('P3');
  });

  it('maps numeric scores to P0–P4 boundaries', () => {
    expect(scoreToAiLevel(100)).toBe('P0');
    expect(scoreToAiLevel(80)).toBe('P0');
    expect(scoreToAiLevel(79)).toBe('P1');
    expect(scoreToAiLevel(60)).toBe('P1');
    expect(scoreToAiLevel(59)).toBe('P2');
    expect(scoreToAiLevel(35)).toBe('P2');
    expect(scoreToAiLevel(34)).toBe('P3');
    expect(scoreToAiLevel(15)).toBe('P3');
    expect(scoreToAiLevel(14)).toBe('P4');
    expect(scoreToAiLevel(0)).toBe('P4');
  });
});

describe('evaluateTaskPriority — scoring & product rules (BUILD-BRIEF §5)', () => {
  it('scores a critical client sample commitment blocking a deal as P0 Immediate', () => {
    const result = evaluateTaskPriority({
      title: 'Produce promised sample video for prospective client BlockEdge',
      description: 'Key sample needed to close ₹2.5L monthly retainer.',
      status: 'todo',
      taskType: 'sales',
      hasClient: true,
      clientStatus: 'prospect',
      businessImpact: 'critical',
      blockingType: 'sale',
      isPromisedCommitment: true,
      estimatedMinutes: 240,
      dueAt: hoursFromNow(6),
      createdAt: hoursFromNow(-30),
      lastActedAt: hoursFromNow(-30),
      othersWaiting: true,
      downstreamDependencyCount: 2,
      now: FIXED_NOW,
    });

    expect(result.level).toBe('P0');
    expect(result.suggestedDbPriority).toBe('urgent');
    expect(result.action).toBe('do_now');
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.isUncertain).toBe(false);
    expect(result.confidence).toBe(1);
    expect(result.summary).toContain('P0 · Immediate');
    // Factors must sum consistently to score
    const factorSum = result.factors.reduce((acc, f) => acc + f.points, 0);
    expect(Math.min(100, factorSum)).toBe(result.score);
  });

  it('does NOT auto-escalate every routine client request to P0', () => {
    const result = evaluateTaskPriority({
      title: 'Update folder naming in client drive',
      description: 'Routine housekeeping requested for active client.',
      status: 'todo',
      taskType: 'client_delivery',
      hasClient: true,
      clientStatus: 'active',
      blockingType: 'none',
      isPromisedCommitment: false,
      estimatedMinutes: 30,
      dueAt: hoursFromNow(120),
      createdAt: hoursFromNow(-2),
      now: FIXED_NOW,
    });

    expect(result.level).not.toBe('P0');
    expect(result.level).not.toBe('P1');
    expect(['P2', 'P3', 'P4']).toContain(result.level);
    expect(result.shouldEscalate).toBe(false);
    expect(result.escalationState).toBe('on_track');
  });

  it('scores exploratory someday work without deadline as P4 Someday', () => {
    const result = evaluateTaskPriority({
      title: 'Explore new color grading plugins someday',
      description: 'Optional research when schedule is clear.',
      businessImpact: 'none',
      blockingType: 'none',
      isPromisedCommitment: false,
      createdAt: hoursFromNow(-1),
      now: FIXED_NOW,
    });

    expect(result.level).toBe('P4');
    expect(result.suggestedDbPriority).toBe('low');
    expect(result.action).toBe('someday');
    expect(result.score).toBeLessThan(15);
  });

  it('accounts for founder unavailability squeezing the schedule window', () => {
    const base: PriorityEvaluationInput = {
      title: 'Deliver client edit batch',
      description: 'Batch 3 review',
      hasClient: true,
      businessImpact: 'high',
      blockingType: 'delivery',
      estimatedMinutes: 180, // 3h
      dueAt: hoursFromNow(12),
      createdAt: hoursFromNow(-1),
      now: FIXED_NOW,
    };

    const available = evaluateTaskPriority({ ...base, assigneeUnavailableHours: 0 });
    const squeezed = evaluateTaskPriority({ ...base, assigneeUnavailableHours: 10 });

    expect(squeezed.score).toBeGreaterThan(available.score);
    expect(squeezed.latestSafeStartAt).not.toBeNull();
    expect(available.latestSafeStartAt).not.toBeNull();
    expect(Date.parse(squeezed.latestSafeStartAt!)).toBeLessThan(
      Date.parse(available.latestSafeStartAt!),
    );
    expect(squeezed.escalationState).toBe('escalated');
  });
});

describe('evaluateTaskPriority — escalation thresholds & lifecycle', () => {
  it('marks past-due open tasks as overdue and shouldEscalate = true', () => {
    const result = evaluateTaskPriority({
      title: 'Send final invoice to client',
      description: 'Monthly retainer billing',
      businessImpact: 'high',
      blockingType: 'payment',
      estimatedMinutes: 30,
      dueAt: hoursFromNow(-3),
      createdAt: hoursFromNow(-48),
      now: FIXED_NOW,
    });

    expect(result.escalationState).toBe('overdue');
    expect(result.shouldEscalate).toBe(true);
    expect(result.hoursUntilDue).toBe(-3);
  });

  it('marks tasks past latestSafeStartAt as escalated even before dueAt', () => {
    const result = evaluateTaskPriority({
      title: 'Finish 4-hour client video edit',
      description: 'Needs rendering and QA',
      businessImpact: 'high',
      blockingType: 'delivery',
      estimatedMinutes: 240, // 4h * 1.35 buffer = 5.4h before due
      dueAt: hoursFromNow(3),
      createdAt: hoursFromNow(-4),
      now: FIXED_NOW,
    });

    expect(result.escalationState).toBe('escalated');
    expect(result.shouldEscalate).toBe(true);
  });

  it('escalates untouched P1 tasks after their dynamic neglect threshold', () => {
    const result = evaluateTaskPriority({
      title: 'Respond to prospect proposal questions',
      description: 'Blocking deal closure',
      hasClient: true,
      clientStatus: 'prospect',
      businessImpact: 'high',
      blockingType: 'sale',
      isPromisedCommitment: true,
      estimatedMinutes: 60,
      dueAt: hoursFromNow(60),
      createdAt: hoursFromNow(-36),
      lastActedAt: hoursFromNow(-36),
      now: FIXED_NOW,
    });

    expect(result.waitingHours).toBe(36);
    expect(result.escalationState).toBe('escalated');
    expect(result.shouldEscalate).toBe(true);
  });

  it('uses dynamic escalation thresholds rather than a single universal delay', () => {
    const p0Heavy = evaluateTaskPriority({
      title: 'Urgent promised sample',
      description: 'Deal critical',
      hasClient: true,
      businessImpact: 'critical',
      blockingType: 'sale',
      isPromisedCommitment: true,
      estimatedMinutes: 240,
      dueAt: hoursFromNow(10),
      now: FIXED_NOW,
    });

    const p3Light = evaluateTaskPriority({
      title: 'Organize internal templates',
      description: 'Cleanup',
      businessImpact: 'low',
      blockingType: 'none',
      isPromisedCommitment: false,
      estimatedMinutes: 30,
      dueAt: hoursFromNow(300),
      now: FIXED_NOW,
    });

    expect(p0Heavy.escalationThresholdHours).toBeLessThan(p3Light.escalationThresholdHours);
    expect(p0Heavy.escalationThresholdHours).toBeLessThanOrEqual(4);
    expect(p3Light.escalationThresholdHours).toBeGreaterThanOrEqual(48);
  });

  it('never escalates completed or cancelled tasks even if due date passed', () => {
    const completed = evaluateTaskPriority({
      title: 'Completed task',
      description: 'Done',
      status: 'completed',
      businessImpact: 'critical',
      blockingType: 'sale',
      dueAt: hoursFromNow(-48),
      createdAt: hoursFromNow(-120),
      now: FIXED_NOW,
    });

    const cancelled = evaluateTaskPriority({
      title: 'Cancelled task',
      description: 'Cancelled with reason',
      status: 'cancelled',
      businessImpact: 'critical',
      dueAt: hoursFromNow(-48),
      now: FIXED_NOW,
    });

    expect(completed.escalationState).toBe('on_track');
    expect(completed.shouldEscalate).toBe(false);
    expect(cancelled.escalationState).toBe('on_track');
    expect(cancelled.shouldEscalate).toBe(false);
  });
});

describe('evaluateTaskPriority — uncertainty detection', () => {
  it('flags uncertainty and produces clarifying questions when deadline & estimate are missing', () => {
    const result = evaluateTaskPriority({
      title: 'Follow up with agency lead',
      now: FIXED_NOW,
    });

    expect(result.isUncertain).toBe(true);
    expect(result.confidence).toBeLessThan(0.7);
    expect(result.missingContext).toContain('due_date');
    expect(result.missingContext).toContain('estimated_minutes');
    expect(result.clarifyingQuestions.length).toBeGreaterThanOrEqual(2);
  });

  it('reports high confidence when due date, estimate, description, and impact are provided', () => {
    const result = evaluateTaskPriority({
      title: 'Prepare monthly financial close',
      description: 'Reconcile bank and UPI payments',
      businessImpact: 'medium',
      estimatedMinutes: 90,
      dueAt: hoursFromNow(48),
      now: FIXED_NOW,
    });

    expect(result.isUncertain).toBe(false);
    expect(result.confidence).toBe(1);
    expect(result.missingContext).toEqual([]);
    expect(result.clarifyingQuestions).toEqual([]);
  });
});

describe('override tracking & deterministic sorting', () => {
  it('returns null when founder agrees with AI suggested DB priority', () => {
    const evaluation = evaluateTaskPriority({
      title: 'Routine admin check',
      description: 'Internal',
      businessImpact: 'low',
      estimatedMinutes: 30,
      dueAt: hoursFromNow(200),
      now: FIXED_NOW,
    });

    const record = buildPriorityOverrideRecord({
      organizationId: 'org-1',
      taskId: 'task-1',
      evaluation,
      founderPriority: evaluation.suggestedDbPriority,
      overriddenBy: 'founder-rohit',
      now: FIXED_NOW,
    });

    expect(record).toBeNull();
  });

  it('builds separated AI vs founder override audit record and task_activity fallback', () => {
    const evaluation = evaluateTaskPriority({
      title: 'Routine admin check',
      description: 'Internal',
      businessImpact: 'low',
      estimatedMinutes: 30,
      dueAt: hoursFromNow(200),
      now: FIXED_NOW,
    });

    const record = buildPriorityOverrideRecord({
      organizationId: 'org-1',
      taskId: 'task-1',
      evaluation,
      founderPriority: 'urgent',
      overriddenBy: 'founder-rohit',
      reason: '  Client asked on call to expedite today  ',
      now: FIXED_NOW,
    });

    expect(record).not.toBeNull();
    expect(record?.ai_priority_level).toBe(evaluation.level);
    expect(record?.ai_priority_score).toBe(evaluation.score);
    expect(record?.ai_suggested_priority).toBe(evaluation.suggestedDbPriority);
    expect(record?.founder_priority).toBe('urgent');
    expect(record?.reason).toBe('Client asked on call to expedite today');
    expect(record?.created_at).toBe(FIXED_NOW.toISOString());

    const fallback = buildTaskActivityOverrideFallback(record!);
    expect(fallback.event_type).toBe('priority_overridden');
    expect(fallback.old_value.ai_suggested_priority).toBe(evaluation.suggestedDbPriority);
    expect(fallback.new_value.founder_priority).toBe('urgent');
  });

  it('sorts escalated P0/P1 commitments above non-escalated tasks regardless of creation order', () => {
    const lowEval = evaluateTaskPriority({
      title: 'Optional cleanup',
      description: 'Low',
      businessImpact: 'none',
      estimatedMinutes: 15,
      dueAt: hoursFromNow(240),
      now: FIXED_NOW,
    });

    const criticalEval = evaluateTaskPriority({
      title: 'Overdue client deliverable',
      description: 'Blocking payment',
      hasClient: true,
      businessImpact: 'critical',
      blockingType: 'payment',
      isPromisedCommitment: true,
      estimatedMinutes: 120,
      dueAt: hoursFromNow(-2),
      now: FIXED_NOW,
    });

    const mediumEval = evaluateTaskPriority({
      title: 'Schedule content calendar',
      description: 'Next week',
      businessImpact: 'medium',
      estimatedMinutes: 60,
      dueAt: hoursFromNow(48),
      now: FIXED_NOW,
    });

    const sorted = sortByPriorityEvaluation([
      { id: 'low', dueAt: hoursFromNow(240), createdAt: hoursFromNow(-100), evaluation: lowEval },
      { id: 'med', dueAt: hoursFromNow(48), createdAt: hoursFromNow(-50), evaluation: mediumEval },
      { id: 'crit', dueAt: hoursFromNow(-2), createdAt: hoursFromNow(-5), evaluation: criticalEval },
    ]);

    expect(sorted.map((x) => x.id)).toEqual(['crit', 'med', 'low']);
  });
});
