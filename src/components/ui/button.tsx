import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/**
 * Buttons — DESIGN-SYSTEM.md §7.
 * Pill radius everywhere; press scale 0.97; touch targets ≥ 44px.
 * Primary maps to --primary (light: green-900 · dark: green-600).
 */
const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full text-body font-semibold transition-all duration-150 ease-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:bg-secondary disabled:text-disabled disabled:shadow-none active:enabled:scale-[0.97]',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground shadow-card hover:shadow-float',
        secondary: 'bg-card text-foreground border border-border hover:bg-secondary',
        tinted: 'bg-accent text-accent-foreground',
        destructive: 'bg-destructive text-destructive-foreground shadow-card hover:shadow-float',
        ghost: 'text-foreground hover:bg-secondary',
        fab: 'h-14 w-14 bg-lime-300 text-green-900 shadow-float hover:bg-lime-300/90 dark:bg-primary dark:text-primary-foreground dark:shadow-brand',
      },
      size: {
        default: 'min-h-[44px] h-11 px-5',
        sm: 'min-h-[44px] px-4 text-[13px]',
        lg: 'min-h-[48px] h-12 px-6',
        icon: 'h-11 w-11 p-0',
        iconLg: 'h-11 w-11 p-0',
        fab: 'h-14 w-14 p-0',
      },
    },
    compoundVariants: [
      {
        variant: 'fab',
        className: 'h-14 w-14 p-0',
      },
    ],
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export { Button, buttonVariants };
