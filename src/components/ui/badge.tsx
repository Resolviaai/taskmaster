import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * Status & priority pills — DESIGN-SYSTEM.md §2.5, §2.6, §7.
 * 11/600, radius-full, 2×10 padding. Tints are theme-adaptive CSS variables
 * (light tints on white; translucent recomputed tints for dark AA contrast).
 *
 * Variant ↔ DB value mapping (see §2.5/§2.6; rendered via StatusBadge later):
 *   success = active, completed = completed, warn = prospect ("Pipeline"),
 *   muted = paused / on_hold, danger = lost / cancelled, info = planning,
 *   solid = urgent priority (filled red), low/medium/high pills use
 *   completed/warn/danger respectively.
 */
const badgeVariants = cva(
  'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-[16px]',
  {
    variants: {
      variant: {
        success: 'bg-pill-success text-pill-success-text',
        completed: 'bg-pill-completed text-pill-completed-text',
        warn: 'bg-pill-warn text-pill-warn-text',
        muted: 'bg-pill-muted text-pill-muted-text',
        danger: 'bg-pill-danger text-pill-danger-text',
        info: 'bg-pill-info text-pill-info-text',
        solid: 'bg-pill-solid text-pill-solid-text',
      },
    },
    defaultVariants: {
      variant: 'muted',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
