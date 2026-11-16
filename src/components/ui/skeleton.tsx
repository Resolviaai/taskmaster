import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Loading placeholder — DESIGN-SYSTEM.md §7 feedback patterns.
 * Blocks shaped like the content they replace; never renders text.
 */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-sm bg-muted motion-reduce:animate-none', className)}
      {...props}
    />
  );
}

export { Skeleton };
