import * as React from 'react';
import { Sparkles } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import {
  AI_PRIORITY_LEVEL_META,
  getPriorityMeta,
  type AiPriorityLevel,
  type TaskPriority,
} from '@/schemas/enums';
import { cn } from '@/lib/utils';

export interface PriorityPillProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** DB priority value (`low` | `medium` | `high` | `urgent`). */
  priority: TaskPriority | string;
  /** Optional AI priority level (`P0`–`P4`) per BUILD-BRIEF.md §5. */
  aiLevel?: AiPriorityLevel | null;
  /** When true and `aiLevel` is present, shows `P0 · Urgent` with AI icon. */
  showAiLevel?: boolean;
  /** Optional explainable 0–100 numeric score suffix. */
  score?: number | null;
}

/**
 * Priority pill per DESIGN-SYSTEM.md §2.6:
 * - low    -> green tint ("Low")
 * - medium -> amber tint ("Medium")
 * - high   -> red tint ("High")
 * - urgent -> solid red fill ("Urgent")
 */
export function PriorityPill({
  priority,
  aiLevel,
  showAiLevel = false,
  score,
  className,
  ...props
}: PriorityPillProps) {
  const dbMeta = getPriorityMeta(priority);
  const aiMeta = aiLevel ? AI_PRIORITY_LEVEL_META[aiLevel] : null;

  const tone = showAiLevel && aiMeta ? aiMeta.tone : dbMeta.tone;
  const text = showAiLevel && aiMeta ? `${aiLevel} · ${dbMeta.label}` : dbMeta.label;

  return (
    <Badge variant={tone} className={cn('gap-1 select-none', className)} {...props}>
      {showAiLevel && aiMeta ? (
        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : null}
      <span>{text}</span>
      {typeof score === 'number' ? (
        <span className="font-mono tabular-nums opacity-80">({Math.round(score)})</span>
      ) : null}
    </Badge>
  );
}
