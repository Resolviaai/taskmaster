import * as React from 'react';

import { cn } from '@/lib/utils';

export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Progress value in percent; clamped safely to [0, 100]. */
  value: number;
  /** Optional left caption (e.g., "Current Project"). */
  label?: string;
  /** Optional right caption (e.g., "8 / 12 videos"). */
  meta?: string;
  /** Shows rounded percentage text (e.g., "20%") in green-700 / dark green-300. */
  showPercent?: boolean;
  /** Accessible label for screen readers when `label` is omitted. */
  ariaLabel?: string;
  size?: 'sm' | 'md';
}

/**
 * Brand progress bar (DESIGN-SYSTEM.md §2.4 & §7, matching Clients & Money Goal
 * cards in reference-four-screens.jpeg).
 * Clamps percentage to [0, 100] and respects prefers-reduced-motion.
 */
export function ProgressBar({
  value,
  label,
  meta,
  showPercent = false,
  ariaLabel,
  size = 'md',
  className,
  ...props
}: ProgressBarProps) {
  const clamped = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  const rounded = Math.round(clamped);

  return (
    <div className={cn('w-full', className)} {...props}>
      {label || meta || showPercent ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-caption">
          <span className="truncate font-medium text-muted-foreground">{label ?? ''}</span>
          <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
            {meta ? <span className="font-medium text-muted-foreground">{meta}</span> : null}
            {showPercent ? (
              <span className="font-semibold text-green-700 dark:text-green-300">
                {rounded}%
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      <div
        role="progressbar"
        aria-label={ariaLabel ?? label ?? 'Progress'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rounded}
        className={cn(
          'w-full overflow-hidden rounded-full bg-secondary',
          size === 'sm' ? 'h-1.5' : 'h-2',
        )}
      >
        <div
          className="progress-fill h-full rounded-full transition-[width] [transition-duration:400ms] ease-brand motion-reduce:transition-none"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
