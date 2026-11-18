import { Badge, type BadgeProps } from '@/components/ui/badge';
import {
  TASK_PRIORITY_LABELS,
  capitalizeLabel,
} from '@/hooks/use-tasks-shared';

/**
 * PriorityPill — DESIGN-SYSTEM.md §2.6 mapping (single visual source for the
 * Tasks module): low = green tint · medium = amber tint · high = red tint ·
 * urgent = SOLID red with white text. Always text-labeled (§13 — never color
 * alone); unknown DB values degrade to a muted pill with the raw label.
 */
const PRIORITY_VARIANT: Record<string, NonNullable<BadgeProps['variant']>> = {
  low: 'completed',
  medium: 'warn',
  high: 'danger',
  urgent: 'solid',
};

export function PriorityPill({ priority }: { priority: string }) {
  const variant = PRIORITY_VARIANT[priority];
  const label = TASK_PRIORITY_LABELS[priority] ?? capitalizeLabel(priority);
  return (
    <Badge variant={variant ?? 'muted'} aria-label={`Priority: ${label}`}>
      {label}
    </Badge>
  );
}
