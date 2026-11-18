import * as React from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  HelpCircle,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';

import { PriorityPill, StatusBadge } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ActionRecommendation, PriorityEvaluation } from '@/lib/priority-engine';
import { cn } from '@/lib/utils';
import {
  AI_PRIORITY_LEVEL_META,
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  type TaskPriority,
} from '@/schemas/enums';
import type {
  FounderMember,
  TaskPriorityOverrideEntry,
} from '@/services/tasks.service';
import {
  formatRelativeTimestamp,
  formatTaskDueLabel,
  type OrgDayBoundaries,
} from '@/features/tasks/utils/task-helpers';

export interface AiPriorityCardProps {
  taskId: string;
  currentPriority: TaskPriority;
  evaluation: PriorityEvaluation;
  overrides: readonly TaskPriorityOverrideEntry[];
  founders: readonly FounderMember[];
  boundaries: OrgDayBoundaries;
  isSubmitting: boolean;
  disabled?: boolean;
  onAcceptRecommendation: () => Promise<void>;
  onSubmitOverride: (founderPriority: TaskPriority, reason: string) => Promise<void>;
}

const ACTION_LABELS: Record<ActionRecommendation, string> = {
  do_now: 'Do now',
  do_next: 'Do next',
  schedule_soon: 'Schedule soon',
  can_wait: 'Can wait',
  someday: 'Someday',
};

export function AiPriorityCard({
  taskId,
  currentPriority,
  evaluation,
  overrides,
  founders,
  boundaries,
  isSubmitting,
  disabled = false,
  onAcceptRecommendation,
  onSubmitOverride,
}: AiPriorityCardProps) {
  const [showFactors, setShowFactors] = React.useState(false);
  const [overrideOpen, setOverrideOpen] = React.useState(false);
  const [overridePriority, setOverridePriority] = React.useState<TaskPriority>(currentPriority);
  const [overrideReason, setOverrideReason] = React.useState('');
  const [overrideError, setOverrideError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setOverrideOpen(false);
    setOverridePriority(currentPriority);
    setOverrideReason('');
    setOverrideError(null);
  }, [taskId, currentPriority]);

  const founderNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const f of founders) {
      map.set(f.userId, f.fullName ?? f.email ?? 'Founder');
    }
    return map;
  }, [founders]);

  const matchesAi = currentPriority === evaluation.suggestedDbPriority;
  const levelMeta = AI_PRIORITY_LEVEL_META[evaluation.level];
  const safeStartLabel = formatTaskDueLabel(evaluation.latestSafeStartAt, boundaries);

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = overrideReason.trim();
    if (trimmed.length < 3) {
      setOverrideError('Add a short reason (at least 3 characters) for the audit log.');
      return;
    }
    setOverrideError(null);
    await onSubmitOverride(overridePriority, trimmed);
    setOverrideOpen(false);
    setOverrideReason('');
  };

  return (
    <section
      aria-label="AI priority recommendation"
      className="rounded-md border border-border bg-secondary/45 p-4 space-y-3"
    >
      {/* Top header: AI recommendation + score + escalation */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-sm bg-accent text-accent-foreground">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-[14px] font-semibold text-foreground">
              AI priority check
            </h3>
            <p className="text-[12px] text-muted-foreground">
              {ACTION_LABELS[evaluation.action]} · Confidence{' '}
              <span className="tabular-nums font-medium">
                {Math.round(evaluation.confidence * 100)}%
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={levelMeta.tone} className="gap-1">
            <span>{evaluation.level}</span>
            <span>·</span>
            <span className="tabular-nums">{evaluation.score}/100</span>
          </Badge>
          {evaluation.escalationState !== 'on_track' ? (
            <StatusBadge domain="escalation" status={evaluation.escalationState} />
          ) : null}
        </div>
      </div>

      {/* Score progress bar */}
      <div className="space-y-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              evaluation.score >= 80
                ? 'bg-red-600'
                : evaluation.score >= 60
                  ? 'bg-amber-600'
                  : 'bg-green-600',
            )}
            style={{ width: `${evaluation.score}%` }}
          />
        </div>
        <p className="text-[13px] leading-snug text-foreground">{evaluation.summary}</p>
      </div>

      {/* Timing & escalation insight strip */}
      {safeStartLabel || evaluation.waitingHours >= 1 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
          {safeStartLabel ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Latest safe start:</span>
              <strong className="font-semibold text-foreground tabular-nums">
                {safeStartLabel}
              </strong>
            </span>
          ) : null}
          {evaluation.waitingHours >= 1 ? (
            <span className="tabular-nums">
              Waiting {Math.round(evaluation.waitingHours)}h (threshold{' '}
              {evaluation.escalationThresholdHours}h)
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Separate AI suggestion vs Founder decision readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-card px-3 py-2.5 text-[12px] shadow-card dark:border dark:border-border">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">AI suggests:</span>
          <PriorityPill
            priority={evaluation.suggestedDbPriority}
            aiLevel={evaluation.level}
            showAiLevel
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Your priority:</span>
          <PriorityPill priority={currentPriority} />
          {!matchesAi ? (
            <Badge variant="muted">Overridden</Badge>
          ) : (
            <Badge variant="success" className="gap-1">
              <Check className="h-3 w-3" aria-hidden="true" />
              Aligned
            </Badge>
          )}
        </div>
      </div>

      {/* Uncertainty prompt (BUILD-BRIEF §5) */}
      {evaluation.isUncertain && evaluation.clarifyingQuestions.length > 0 ? (
        <div className="rounded-sm bg-pill-warn/70 px-3 py-2.5 text-[12px] text-pill-warn-text">
          <div className="flex items-center gap-1.5 font-semibold">
            <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Missing context lowers confidence</span>
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {evaluation.clarifyingQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Human control actions */}
      <div className="flex flex-wrap items-center gap-2">
        {!matchesAi ? (
          <Button
            variant="tinted"
            size="sm"
            className="min-h-[44px]"
            disabled={disabled || isSubmitting}
            onClick={() => void onAcceptRecommendation()}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Accept {TASK_PRIORITY_META[evaluation.suggestedDbPriority].label}</span>
          </Button>
        ) : null}

        <Button
          variant="secondary"
          size="sm"
          className="min-h-[44px]"
          disabled={disabled || isSubmitting}
          onClick={() => {
            setOverridePriority(currentPriority);
            setOverrideOpen((prev) => !prev);
          }}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>{overrideOpen ? 'Close override' : 'Override priority'}</span>
        </Button>

        <button
          type="button"
          onClick={() => setShowFactors((prev) => !prev)}
          aria-expanded={showFactors}
          className="ml-auto inline-flex min-h-[44px] items-center gap-1 px-2 text-[12px] font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
        >
          <span>{showFactors ? 'Hide breakdown' : 'Why this score?'}</span>
          {showFactors ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Inline Override Form */}
      {overrideOpen ? (
        <form
          onSubmit={(e) => void handleSaveOverride(e)}
          className="space-y-3 rounded-sm border border-border bg-card p-3"
        >
          <div>
            <label
              htmlFor={`override-priority-${taskId}`}
              className="mb-1 block text-[12px] font-semibold text-foreground"
            >
              Set your priority
            </label>
            <select
              id={`override-priority-${taskId}`}
              value={overridePriority}
              onChange={(e) => setOverridePriority(e.target.value as TaskPriority)}
              className="flex h-11 w-full rounded-sm border border-input bg-card px-3 text-[14px] text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {TASK_PRIORITY_META[p].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`override-reason-${taskId}`}
              className="mb-1 block text-[12px] font-semibold text-foreground"
            >
              Why are you overriding the AI recommendation?
            </label>
            <input
              id={`override-reason-${taskId}`}
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="e.g. Client moved review call to Friday"
              maxLength={500}
              className="flex h-11 w-full rounded-sm border border-input bg-card px-3 text-[14px] text-foreground placeholder:text-faint focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {overrideError ? (
              <p className="mt-1 text-[12px] text-red-600 dark:text-pill-danger-text">
                {overrideError}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="min-h-[44px]"
              onClick={() => setOverrideOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              className="min-h-[44px]"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Saving…' : 'Save override'}
            </Button>
          </div>
        </form>
      ) : null}

      {/* Expandable itemized factor breakdown */}
      {showFactors ? (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-[12px] font-semibold text-foreground">Score factor breakdown</p>
          <ul className="space-y-2">
            {evaluation.factors.map((factor) => (
              <li
                key={factor.key}
                className="flex items-start justify-between gap-3 text-[12px]"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">{factor.label}</p>
                  <p className="text-muted-foreground">{factor.reason}</p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums text-foreground">
                  {factor.points}/{factor.maxPoints}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Override audit trail */}
      {overrides.length > 0 ? (
        <div className="space-y-1.5 border-t border-border pt-3">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
            <AlertTriangle className="h-3.5 w-3.5 text-pill-warn-text" aria-hidden="true" />
            <span>Override history ({overrides.length})</span>
          </p>
          <ul className="space-y-1.5">
            {overrides.slice(0, 3).map((entry) => (
              <li
                key={entry.id}
                className="rounded-xs bg-card px-2.5 py-2 text-[12px] text-muted-foreground dark:border dark:border-border"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-medium text-foreground">
                    {entry.overriddenBy ? (founderNameById.get(entry.overriddenBy) ?? 'Founder') : 'Founder'}{' '}
                    set {TASK_PRIORITY_META[entry.founderPriority]?.label ?? entry.founderPriority}
                    <span className="font-normal text-muted-foreground">
                      {' '}
                      (AI {entry.aiPriorityLevel} · {entry.aiPriorityScore})
                    </span>
                  </span>
                  <span className="text-[12px] text-faint">
                    {formatRelativeTimestamp(entry.createdAt, boundaries.timeZone)}
                  </span>
                </div>
                {entry.reason ? (
                  <p className="mt-0.5 text-foreground/90">“{entry.reason}”</p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="flex items-center gap-1.5 text-[12px] text-faint">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>AI recommends; founders decide. AI never auto-completes or reassigns tasks.</span>
      </p>
    </section>
  );
}
