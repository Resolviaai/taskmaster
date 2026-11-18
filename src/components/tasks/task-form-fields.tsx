import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Detail form primitives — modeled on src/components/ui/input.tsx
 * (h-12, radius-sm 12, hairline border, green-500 border + 2px green-400 ring
 * on focus). §13: every control is paired with a real <label>.
 */

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-meta font-semibold text-muted-foreground">
        {label}
      </label>
      {children}
      {hint !== undefined && <p className="text-caption text-faint">{hint}</p>}
    </div>
  );
}

const TEXT_CONTROL_CLASS = cn(
  'w-full rounded-sm border border-input bg-card text-body text-foreground placeholder:text-faint transition-colors duration-150',
  'focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring',
  'disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled',
);

export function TaskTextArea(
  props: React.TextareaHTMLAttributes<HTMLTextAreaElement>,
) {
  return (
    <textarea
      rows={3}
      {...props}
      className={cn(TEXT_CONTROL_CLASS, 'min-h-[96px] px-3 py-2', props.className)}
    />
  );
}

export function TaskSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(TEXT_CONTROL_CLASS, 'h-12 appearance-none px-3 pr-8', props.className)}
    >
      {props.children}
    </select>
  );
}

export function TaskDateTimeInput(
  props: React.InputHTMLAttributes<HTMLInputElement>,
) {
  return <input type="datetime-local" {...props} className={cn(TEXT_CONTROL_CLASS, 'h-12 px-3', props.className)} />;
}

export function TaskNumberInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input type="number" {...props} className={cn(TEXT_CONTROL_CLASS, 'h-12 px-3', props.className)} />;
}

/** Small "add row" input used by subtasks/checklist/comments sections. */
export function InlineAddInput(
  props: React.InputHTMLAttributes<HTMLInputElement>,
) {
  return <input {...props} className={cn(TEXT_CONTROL_CLASS, 'h-11 px-3', props.className)} />;
}
