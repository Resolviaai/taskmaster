import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { getStatusMeta, type BadgeTone, type StatusDomain } from '@/schemas/enums';
import { cn } from '@/lib/utils';

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Domain table in `src/schemas/enums.ts` (e.g. 'client', 'project', 'task'). */
  domain?: StatusDomain;
  /** Raw DB status string (e.g. 'prospect' renders as "Pipeline"). */
  status?: string | null;
  /** Optional explicit label override. */
  label?: string;
  /** Optional explicit tone override. */
  tone?: BadgeTone;
}

/**
 * Single source for status pills across all 18 modules (DESIGN-SYSTEM.md §2.5).
 * Always pairs semantic tint with an explicit text label (never color alone).
 */
export function StatusBadge({
  domain,
  status,
  label,
  tone,
  className,
  ...props
}: StatusBadgeProps) {
  const resolved =
    domain && status ? getStatusMeta(domain, status) : { label: label ?? status ?? 'Unknown', tone: tone ?? 'muted' };

  const finalLabel = label ?? resolved.label;
  const finalTone = tone ?? resolved.tone;

  return (
    <Badge variant={finalTone} className={cn('select-none', className)} {...props}>
      {finalLabel}
    </Badge>
  );
}
