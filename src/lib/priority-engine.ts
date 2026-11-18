import {
  AI_PRIORITY_LEVEL_META,
  type AiPriorityLevel,
  type ClientStatus,
  type EscalationState,
  type TaskPriority,
  type TaskStatus,
} from '@/schemas/enums';

/**
 * Explainable AI Task Prioritization Engine — BUILD-BRIEF.md §5.
 *
 * Pure, deterministic TypeScript module (zero I/O, injectable clock `now`)
 * that evaluates tasks/commitments into:
 * - P0 (Immediate) through P4 (Someday) + canonical DB priority mapping
 * - Explainable 0–100 score with itemized factor breakdown
 * - Dynamic risk & escalation state (`on_track` | `at_risk` | `escalated` | `overdue`)
 * - Latest safe start timestamp & priority/effort-aware escalation threshold
 * - Uncertainty & missing-context detection with short clarifying questions
 * - Override audit record builder keeping AI recommendation separate from
 *   founder decisions
 *
 * Key product rules honored:
 * - Never treat every client request as P0 (routine client work scores P2/P1).
 * - Never invent a universal maximum delay for every task.
 * - Completed/cancelled tasks never trigger escalation.
 * - AI recommends; founders decide.
 */

export type BusinessImpactLevel = 'critical' | 'high' | 'medium' | 'low' | 'none';
export type BlockingType = 'none' | 'sale' | 'payment' | 'delivery' | 'project' | 'founder';
export type ActionRecommendation =
  | 'do_now'
  | 'do_next'
  | 'schedule_soon'
  | 'can_wait'
  | 'someday';

export interface PriorityEvaluationInput {
  title: string;
  description?: string | null;
  status?: TaskStatus;
  currentPriority?: TaskPriority;
  taskType?: string | null;
  dueAt?: string | null;
  createdAt?: string | null;
  lastActedAt?: string | null;
  /** Expected effort in minutes. */
  estimatedMinutes?: number | null;
  /** Linked client context. */
  hasClient?: boolean;
  clientStatus?: ClientStatus | null;
  /** Explicit commitment / promise already made to a client or partner. */
  isPromisedCommitment?: boolean;
  /** Explicit business impact override; if omitted, inferred conservatively. */
  businessImpact?: BusinessImpactLevel;
  /** What this task is actively blocking. */
  blockingType?: BlockingType;
  /** Number of downstream tasks waiting on this task via dependencies. */
  downstreamDependencyCount?: number;
  /** Whether a client, editor, or co-founder is waiting on this deliverable. */
  othersWaiting?: boolean;
  /**
   * Hours the responsible founder is unavailable between `now` and `dueAt`
   * (derived from `availability_entries`).
   */
  assigneeUnavailableHours?: number;
  /** Injectable reference timestamp for deterministic calculation & testing. */
  now?: Date;
}

export type PriorityFactorKey =
  | 'client_impact'
  | 'blocking_status'
  | 'deadline_proximity'
  | 'promised_commitment'
  | 'downstream_dependencies'
  | 'waiting_time'
  | 'founder_availability';

export interface PriorityFactor {
  key: PriorityFactorKey;
  label: string;
  points: number;
  maxPoints: number;
  reason: string;
}

export type MissingContextKind =
  | 'due_date'
  | 'estimated_minutes'
  | 'business_impact'
  | 'description';

export interface PriorityEvaluation {
  /** Recommended P0–P4 priority level. */
  level: AiPriorityLevel;
  /** Mapped DB `tasks.priority` enum value (`urgent` | `high` | `medium` | `low`). */
  suggestedDbPriority: TaskPriority;
  /** Human-readable level label (e.g. "P1 · Urgent"). */
  levelLabel: string;
  /** Explainable 0–100 numeric score for consistent ordering. */
  score: number;
  /** Recommended handling cadence. */
  action: ActionRecommendation;
  /** Short 1–2 sentence human-readable explanation of why this priority applies. */
  summary: string;
  /** Itemized breakdown of every contributing factor (sorted by points desc). */
  factors: PriorityFactor[];
  /** Current deadline & delay risk state. */
  escalationState: EscalationState;
  /** True when the task should be surfaced/notified for escalation. */
  shouldEscalate: boolean;
  /** Suggested latest safe start time (ISO) when a deadline exists; null otherwise. */
  latestSafeStartAt: string | null;
  /**
   * Dynamic acceptable untouched delay (in hours) before escalation, calibrated
   * by priority level, estimated effort, and deadline proximity.
   */
  escalationThresholdHours: number;
  /** Hours elapsed since the task was last acted on (or created). */
  waitingHours: number;
  /** Hours until `dueAt` (negative if overdue); null if no due date. */
  hoursUntilDue: number | null;
  /** Confidence score in [0, 1] reflecting context completeness. */
  confidence: number;
  /** True when missing context drops confidence below 0.70. */
  isUncertain: boolean;
  /** Which inputs were missing during evaluation. */
  missingContext: MissingContextKind[];
  /** Short clarifying questions to ask the founder when `isUncertain` is true. */
  clarifyingQuestions: string[];
}

/* ========================================================================== */
/* Mapping Helpers                                                            */
/* ========================================================================== */

export function aiLevelToDbPriority(level: AiPriorityLevel): TaskPriority {
  return AI_PRIORITY_LEVEL_META[level].dbPriority;
}

export function dbPriorityToAiLevel(priority: TaskPriority): AiPriorityLevel {
  switch (priority) {
    case 'urgent':
      return 'P0';
    case 'high':
      return 'P1';
    case 'medium':
      return 'P2';
    case 'low':
      return 'P3';
  }
}

export function scoreToAiLevel(score: number): AiPriorityLevel {
  if (score >= 80) return 'P0';
  if (score >= 60) return 'P1';
  if (score >= 35) return 'P2';
  if (score >= 15) return 'P3';
  return 'P4';
}

function levelToAction(level: AiPriorityLevel): ActionRecommendation {
  switch (level) {
    case 'P0':
      return 'do_now';
    case 'P1':
      return 'do_next';
    case 'P2':
      return 'schedule_soon';
    case 'P3':
      return 'can_wait';
    case 'P4':
      return 'someday';
  }
}

/* ========================================================================== */
/* Internal Helpers                                                           */
/* ========================================================================== */

const MS_PER_HOUR = 3_600_000;
const DEFAULT_ASSUMED_MINUTES = 60;

const HIGH_IMPACT_KEYWORDS =
  /\b(sample|proposal|pitch|invoice|payment|contract|launch|delivery|deliverable|deadline|onboarding|escalation)\b/i;
const CRITICAL_KEYWORDS =
  /\b(outage|down|legal|tax|overdue|final delivery|closing deal|deal breaker|urgent client)\b/i;
const PROMISE_KEYWORDS =
  /\b(promised|committed|requested|asked for|agreed to send|sample for|deliver to)\b/i;

function parseDateMs(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function inferBusinessImpact(input: PriorityEvaluationInput): {
  impact: BusinessImpactLevel;
  inferred: boolean;
} {
  if (input.businessImpact) {
    return { impact: input.businessImpact, inferred: false };
  }

  const combinedText = `${input.title} ${input.description ?? ''}`.trim();

  if (CRITICAL_KEYWORDS.test(combinedText)) {
    return { impact: 'critical', inferred: true };
  }

  // Client work is meaningful, but routine client work defaults to medium, not critical/P0.
  if (input.hasClient || input.taskType === 'client_delivery' || input.taskType === 'sales') {
    if (HIGH_IMPACT_KEYWORDS.test(combinedText) || input.clientStatus === 'prospect') {
      return { impact: 'high', inferred: true };
    }
    return { impact: 'medium', inferred: true };
  }

  if (input.taskType === 'finance' || HIGH_IMPACT_KEYWORDS.test(combinedText)) {
    return { impact: 'medium', inferred: true };
  }

  if (input.taskType === 'admin' || input.taskType === 'operations') {
    return { impact: 'low', inferred: true };
  }

  return { impact: 'low', inferred: true };
}

function inferPromisedCommitment(input: PriorityEvaluationInput): boolean {
  if (input.isPromisedCommitment !== undefined) {
    return input.isPromisedCommitment;
  }
  const combinedText = `${input.title} ${input.description ?? ''}`;
  return PROMISE_KEYWORDS.test(combinedText);
}

function computeDynamicEscalationThresholdHours(params: {
  level: AiPriorityLevel;
  estimatedMinutes: number;
  hoursUntilDue: number | null;
  hasClient: boolean;
  isPromisedCommitment: boolean;
}): number {
  const { level, estimatedMinutes, hoursUntilDue, hasClient, isPromisedCommitment } = params;

  // Base threshold scales with priority level — never one universal constant.
  const baseByLevel: Record<AiPriorityLevel, number> = {
    P0: 4,
    P1: 12,
    P2: 48,
    P3: 120,
    P4: 240,
  };

  let threshold = baseByLevel[level];

  // Larger tasks need earlier action before they become unfinishable.
  if (estimatedMinutes >= 240) {
    threshold *= 0.75;
  } else if (estimatedMinutes >= 120) {
    threshold *= 0.85;
  }

  // Client promises tighten the acceptable neglect window.
  if (isPromisedCommitment || hasClient) {
    threshold *= 0.85;
  }

  // When a deadline exists, threshold must never exceed 40% of remaining time.
  if (hoursUntilDue !== null && hoursUntilDue > 0) {
    threshold = Math.min(threshold, Math.max(1, hoursUntilDue * 0.4));
  }

  return Math.max(1, Math.round(threshold * 10) / 10);
}

/* ========================================================================== */
/* Core Evaluator                                                             */
/* ========================================================================== */

export function evaluateTaskPriority(input: PriorityEvaluationInput): PriorityEvaluation {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();

  const dueMs = parseDateMs(input.dueAt);
  const createdMs = parseDateMs(input.createdAt);
  const lastActedMs = parseDateMs(input.lastActedAt) ?? createdMs;

  const isTerminal = input.status === 'completed' || input.status === 'cancelled';
  const hoursUntilDue = dueMs !== null ? (dueMs - nowMs) / MS_PER_HOUR : null;
  const waitingHours =
    lastActedMs !== null ? Math.max(0, (nowMs - lastActedMs) / MS_PER_HOUR) : 0;

  const hasExplicitEstimate =
    typeof input.estimatedMinutes === 'number' && input.estimatedMinutes > 0;
  const effectiveMinutes = hasExplicitEstimate
    ? input.estimatedMinutes!
    : DEFAULT_ASSUMED_MINUTES;
  const estimatedHours = effectiveMinutes / 60;
  const unavailableHours = Math.max(0, input.assigneeUnavailableHours ?? 0);

  const factors: PriorityFactor[] = [];

  /* 1) Business & Client Impact (0–22 pts) */
  const { impact, inferred: impactInferred } = inferBusinessImpact(input);
  const impactPointsMap: Record<BusinessImpactLevel, number> = {
    critical: 22,
    high: 16,
    medium: 9,
    low: 4,
    none: 0,
  };
  const impactPoints = impactPointsMap[impact];
  const impactReasonMap: Record<BusinessImpactLevel, string> = {
    critical: 'Critical business or client impact if delayed',
    high:
      input.clientStatus === 'prospect'
        ? 'High-impact work progressing a prospective client deal'
        : 'High client or revenue impact',
    medium: input.hasClient
      ? 'Routine client work with meaningful operational value'
      : 'Meaningful operational or financial impact',
    low: 'Useful internal work with low cost of delay',
    none: 'Exploratory or optional work',
  };
  factors.push({
    key: 'client_impact',
    label: 'Business & client impact',
    points: impactPoints,
    maxPoints: 22,
    reason: impactReasonMap[impact],
  });

  /* 2) Blocking Status (0–20 pts) */
  const blockingType: BlockingType = input.blockingType ?? 'none';
  const blockingPointsMap: Record<BlockingType, number> = {
    sale: 20,
    payment: 20,
    delivery: 20,
    project: 14,
    founder: 10,
    none: 0,
  };
  const blockingReasonMap: Record<BlockingType, string> = {
    sale: 'Actively blocking a client sale or deal progression',
    payment: 'Blocking an incoming payment or financial settlement',
    delivery: 'Blocking a client delivery or milestone handoff',
    project: 'Blocking active project progress',
    founder: 'Blocking the other founder from proceeding',
    none: 'Not currently blocking a sale, payment, or delivery',
  };
  factors.push({
    key: 'blocking_status',
    label: 'Blocking impact',
    points: blockingPointsMap[blockingType],
    maxPoints: 20,
    reason: blockingReasonMap[blockingType],
  });

  /* 3) Deadline Proximity vs Estimated Duration (0–26 pts) */
  let deadlinePoints = 0;
  let deadlineReason = 'No deadline set';
  if (hoursUntilDue !== null) {
    const effectiveSlackHours = hoursUntilDue - estimatedHours - unavailableHours;
    if (hoursUntilDue < 0) {
      deadlinePoints = 26;
      deadlineReason = `Overdue by ${Math.max(1, Math.round(Math.abs(hoursUntilDue)))}h`;
    } else if (effectiveSlackHours <= 0) {
      deadlinePoints = 24;
      deadlineReason = 'Remaining time is less than estimated effort and availability';
    } else if (
      effectiveSlackHours <= Math.max(4, estimatedHours * 0.5) ||
      hoursUntilDue <= 8
    ) {
      deadlinePoints = 20;
      deadlineReason = `Tight schedule (${Math.round(hoursUntilDue)}h left for ~${Math.round(effectiveMinutes)}m work)`;
    } else if (hoursUntilDue <= 24) {
      deadlinePoints = 16;
      deadlineReason = 'Due within 24 hours';
    } else if (hoursUntilDue <= 72) {
      deadlinePoints = 10;
      deadlineReason = 'Due within 3 days';
    } else if (hoursUntilDue <= 168) {
      deadlinePoints = 5;
      deadlineReason = 'Due within 7 days';
    } else {
      deadlinePoints = 2;
      deadlineReason = 'Deadline is more than a week away';
    }
  }
  factors.push({
    key: 'deadline_proximity',
    label: 'Deadline & effort fit',
    points: deadlinePoints,
    maxPoints: 26,
    reason: deadlineReason,
  });

  /* 4) Promised Commitment (0–12 pts) */
  const isPromised = inferPromisedCommitment(input);
  factors.push({
    key: 'promised_commitment',
    label: 'Promised commitment',
    points: isPromised ? 12 : 0,
    maxPoints: 12,
    reason: isPromised
      ? 'Explicit commitment or sample already promised to a client/stakeholder'
      : 'No external promise flagged',
  });

  /* 5) Downstream Dependencies & Others Waiting (0–10 pts) */
  const downstreamCount = Math.max(0, input.downstreamDependencyCount ?? 0);
  const depPoints = Math.min(6, downstreamCount * 3) + (input.othersWaiting ? 4 : 0);
  const depParts: string[] = [];
  if (downstreamCount > 0) {
    depParts.push(`${downstreamCount} downstream task${downstreamCount === 1 ? '' : 's'} depend on this`);
  }
  if (input.othersWaiting) {
    depParts.push('another person is waiting on it');
  }
  factors.push({
    key: 'downstream_dependencies',
    label: 'Dependencies & waiting',
    points: depPoints,
    maxPoints: 10,
    reason: depParts.length > 0 ? depParts.join('; ') : 'No downstream blockers',
  });

  /* 6) Untouched / Waiting Time (0–6 pts) */
  let waitingPoints = 0;
  let waitingReason = 'Recently created or acted on';
  if (!isTerminal) {
    if (waitingHours >= 120) {
      waitingPoints = 6;
      waitingReason = `Untouched for ${Math.round(waitingHours / 24)} days`;
    } else if (waitingHours >= 72) {
      waitingPoints = 4;
      waitingReason = `Untouched for ${Math.round(waitingHours / 24)} days`;
    } else if (waitingHours >= 24) {
      waitingPoints = 2;
      waitingReason = `Waiting ${Math.round(waitingHours)}h without activity`;
    }
  }
  factors.push({
    key: 'waiting_time',
    label: 'Waiting time',
    points: waitingPoints,
    maxPoints: 6,
    reason: waitingReason,
  });

  /* 7) Founder Availability Squeeze (0–4 pts) */
  let availPoints = 0;
  let availReason = 'No founder unavailability squeezing this window';
  if (unavailableHours > 0 && hoursUntilDue !== null && hoursUntilDue > 0) {
    const ratio = unavailableHours / Math.max(1, hoursUntilDue);
    if (ratio >= 0.4) {
      availPoints = 4;
      availReason = `${Math.round(unavailableHours)}h of founder unavailability reduces available window`;
    } else if (ratio >= 0.15) {
      availPoints = 2;
      availReason = `${Math.round(unavailableHours)}h of founder unavailability before due date`;
    }
  } else if (unavailableHours > 0) {
    availPoints = 1;
    availReason = `Assigned founder has ${Math.round(unavailableHours)}h scheduled unavailability`;
  }
  factors.push({
    key: 'founder_availability',
    label: 'Founder availability',
    points: availPoints,
    maxPoints: 4,
    reason: availReason,
  });

  /* Total score & level */
  const rawScore = factors.reduce((sum, f) => sum + f.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));
  const level = scoreToAiLevel(score);
  const suggestedDbPriority = aiLevelToDbPriority(level);
  const levelLabel = AI_PRIORITY_LEVEL_META[level].label;
  const action = levelToAction(level);

  /* Latest safe start & escalation state */
  const bufferByLevel: Record<AiPriorityLevel, number> = {
    P0: 1.5,
    P1: 1.35,
    P2: 1.25,
    P3: 1.15,
    P4: 1.1,
  };

  let latestSafeStartAt: string | null = null;
  let latestSafeStartMs: number | null = null;
  if (dueMs !== null) {
    const requiredMs =
      (estimatedHours * bufferByLevel[level] + unavailableHours) * MS_PER_HOUR;
    latestSafeStartMs = dueMs - requiredMs;
    latestSafeStartAt = new Date(latestSafeStartMs).toISOString();
  }

  const escalationThresholdHours = computeDynamicEscalationThresholdHours({
    level,
    estimatedMinutes: effectiveMinutes,
    hoursUntilDue,
    hasClient: Boolean(input.hasClient),
    isPromisedCommitment: isPromised,
  });

  let escalationState: EscalationState = 'on_track';
  if (!isTerminal) {
    if (hoursUntilDue !== null && hoursUntilDue < 0) {
      escalationState = 'overdue';
    } else if (
      (latestSafeStartMs !== null && nowMs >= latestSafeStartMs) ||
      ((level === 'P0' || level === 'P1') && waitingHours >= escalationThresholdHours)
    ) {
      escalationState = 'escalated';
    } else {
      const leadWarningHours = Math.max(2, estimatedHours);
      const approachingSafeStart =
        latestSafeStartMs !== null && nowMs >= latestSafeStartMs - leadWarningHours * MS_PER_HOUR;
      const approachingNeglect =
        (level === 'P0' || level === 'P1' || isPromised) &&
        waitingHours >= escalationThresholdHours * 0.7;
      if (approachingSafeStart || approachingNeglect) {
        escalationState = 'at_risk';
      }
    }
  }

  const shouldEscalate =
    !isTerminal && (escalationState === 'overdue' || escalationState === 'escalated');

  /* Uncertainty & missing context detection */
  const missingContext: MissingContextKind[] = [];
  const clarifyingQuestions: string[] = [];
  let confidence = 1.0;

  if (dueMs === null) {
    missingContext.push('due_date');
    confidence -= 0.25;
    clarifyingQuestions.push('When does this need to be delivered or completed?');
  }
  if (!hasExplicitEstimate) {
    missingContext.push('estimated_minutes');
    confidence -= 0.15;
    clarifyingQuestions.push('Roughly how long will this take (e.g. 30m, 2h, half day)?');
  }
  if (impactInferred) {
    missingContext.push('business_impact');
    confidence -= 0.12;
    if (!input.hasClient && blockingType === 'none') {
      clarifyingQuestions.push('Is this blocking a client deal, payment, or delivery?');
    }
  }
  if (!input.description?.trim()) {
    missingContext.push('description');
    confidence -= 0.08;
  }

  confidence = Math.max(0.25, Math.min(1, Math.round(confidence * 100) / 100));
  const isUncertain = confidence < 0.7;

  /* Sort factors descending by points for clear display */
  const sortedFactors = [...factors].sort((a, b) => b.points - a.points);
  const topContributors = sortedFactors.filter((f) => f.points > 0).slice(0, 2);

  const summary =
    topContributors.length > 0
      ? `${levelLabel} (${score}/100): ${topContributors.map((f) => f.reason).join('; ')}.`
      : `${levelLabel} (${score}/100): Low urgency with no pressing deadline or blocker.`;

  return {
    level,
    suggestedDbPriority,
    levelLabel,
    score,
    action,
    summary,
    factors: sortedFactors,
    escalationState,
    shouldEscalate,
    latestSafeStartAt,
    escalationThresholdHours,
    waitingHours: Math.round(waitingHours * 10) / 10,
    hoursUntilDue: hoursUntilDue !== null ? Math.round(hoursUntilDue * 10) / 10 : null,
    confidence,
    isUncertain,
    missingContext,
    clarifyingQuestions,
  };
}

/* ========================================================================== */
/* Human Override Record Builder (BUILD-BRIEF.md §5)                          */
/* ========================================================================== */

export interface PriorityOverrideRecord {
  organization_id: string;
  task_id: string;
  ai_priority_level: AiPriorityLevel;
  ai_priority_score: number;
  ai_suggested_priority: TaskPriority;
  founder_priority: TaskPriority;
  reason: string | null;
  overridden_by: string;
  created_at: string;
}

export interface PriorityOverrideInput {
  organizationId: string;
  taskId: string;
  evaluation: Pick<PriorityEvaluation, 'level' | 'score' | 'suggestedDbPriority'>;
  founderPriority: TaskPriority;
  overriddenBy: string;
  reason?: string | null;
  now?: Date;
}

/**
 * Builds an auditable override record keeping the AI's recommendation
 * (`ai_priority_level`, `ai_priority_score`, `ai_suggested_priority`) strictly
 * separate from the founder's chosen priority (`founder_priority`).
 *
 * Returns `null` if the founder agreed with the AI recommendation (no override).
 */
export function buildPriorityOverrideRecord(
  params: PriorityOverrideInput,
): PriorityOverrideRecord | null {
  if (params.founderPriority === params.evaluation.suggestedDbPriority) {
    return null;
  }

  const trimmedReason = params.reason?.trim() || null;

  return {
    organization_id: params.organizationId,
    task_id: params.taskId,
    ai_priority_level: params.evaluation.level,
    ai_priority_score: params.evaluation.score,
    ai_suggested_priority: params.evaluation.suggestedDbPriority,
    founder_priority: params.founderPriority,
    reason: trimmedReason,
    overridden_by: params.overriddenBy,
    created_at: (params.now ?? new Date()).toISOString(),
  };
}

/**
 * Fallback payload for `task_activity` when migration 0005
 * (`task_priority_overrides`) has not yet been applied to live Supabase.
 */
export function buildTaskActivityOverrideFallback(record: PriorityOverrideRecord) {
  return {
    organization_id: record.organization_id,
    task_id: record.task_id,
    actor_id: record.overridden_by,
    event_type: 'priority_overridden',
    old_value: {
      ai_priority_level: record.ai_priority_level,
      ai_priority_score: record.ai_priority_score,
      ai_suggested_priority: record.ai_suggested_priority,
    },
    new_value: {
      founder_priority: record.founder_priority,
      reason: record.reason,
    },
    created_at: record.created_at,
  };
}

/* ========================================================================== */
/* Deterministic Priority Sorting                                             */
/* ========================================================================== */

export interface PrioritizedTaskItem {
  id: string;
  dueAt?: string | null;
  createdAt?: string | null;
  evaluation: PriorityEvaluation;
}

/**
 * Sorts open tasks so overdue/escalated high-priority commitments stay at the
 * top, followed by descending numeric score, earliest due date, and oldest
 * creation time.
 */
export function sortByPriorityEvaluation<T extends PrioritizedTaskItem>(
  items: readonly T[],
): T[] {
  const escalationRank: Record<EscalationState, number> = {
    overdue: 0,
    escalated: 1,
    at_risk: 2,
    on_track: 3,
  };

  return [...items].sort((a, b) => {
    // Overdue/escalated P0-P1 tasks always surface first
    const aCritical =
      (a.evaluation.level === 'P0' || a.evaluation.level === 'P1') && a.evaluation.shouldEscalate;
    const bCritical =
      (b.evaluation.level === 'P0' || b.evaluation.level === 'P1') && b.evaluation.shouldEscalate;
    if (aCritical !== bCritical) return aCritical ? -1 : 1;

    // Primary sort: numeric score descending
    if (b.evaluation.score !== a.evaluation.score) {
      return b.evaluation.score - a.evaluation.score;
    }

    // Tie-breaker 1: escalation urgency
    const escDiff =
      escalationRank[a.evaluation.escalationState] - escalationRank[b.evaluation.escalationState];
    if (escDiff !== 0) return escDiff;

    // Tie-breaker 2: earliest due date first (nulls last)
    const aDue = parseDateMs(a.dueAt);
    const bDue = parseDateMs(b.dueAt);
    if (aDue !== bDue) {
      if (aDue === null) return 1;
      if (bDue === null) return -1;
      return aDue - bDue;
    }

    // Tie-breaker 3: oldest created first
    const aCreated = parseDateMs(a.createdAt) ?? 0;
    const bCreated = parseDateMs(b.createdAt) ?? 0;
    return aCreated - bCreated;
  });
}
