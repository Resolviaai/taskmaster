import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * Tinted icon tiles — DESIGN-SYSTEM.md §8.
 * 36–40px rounded-sm tile, glyph = semantic solid on semantic tint.
 * Dark mode: translucent tinted backgrounds; glyph colors come from the
 * adaptive pill-text variables (§11).
 */
const iconTileVariants = cva('inline-flex shrink-0 items-center justify-center rounded-sm', {
  variants: {
    tint: {
      neutral: 'bg-secondary text-muted-foreground',
      green: 'bg-green-100 text-pill-success-text dark:bg-green-500/15',
      amber: 'bg-amber-100 text-pill-warn-text dark:bg-amber-600/15',
      teal: 'bg-teal-100 text-pill-info-text dark:bg-teal-600/15',
      red: 'bg-red-100 text-pill-danger-text dark:bg-red-600/15',
    },
    size: {
      sm: 'h-9 w-9', // 36 — stat tiles, transaction rows
      md: 'h-10 w-10', // 40 — larger list rows
    },
  },
  defaultVariants: {
    tint: 'neutral',
    size: 'sm',
  },
});

export interface IconTileProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof iconTileVariants> {}

function IconTile({ className, tint, size, ...props }: IconTileProps) {
  return <div className={cn(iconTileVariants({ tint, size, className }))} {...props} />;
}

export { IconTile, iconTileVariants };
