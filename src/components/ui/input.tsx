import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Inputs — DESIGN-SYSTEM.md §7.
 * h-48 (h-12), radius-sm (12), surface bg, hairline border,
 * focus: 2px green-400 ring + green-500 border.
 */
const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex h-12 w-full rounded-sm border border-input bg-card px-4 text-[16px] font-medium leading-[22px] text-foreground placeholder:text-faint transition-colors duration-150 md:text-body',
        'focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring',
        'disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export { Input };
