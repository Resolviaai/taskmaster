import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Form field plumbing for the Finance add-transaction form (DESIGN-SYSTEM.md
 * §7 inputs): 13/600 label above, h-48 inputs with hairline borders and the
 * green focus ring, red error / faint hint line beneath. `children` is a
 * render-prop receiving the aria wiring (aria-describedby + aria-invalid) so
 * every input announces its message without duplicate id bookkeeping.
 */

export interface FieldAria {
  'aria-describedby'?: string;
  'aria-invalid': boolean;
}

export function Field({
  id,
  label,
  hint,
  error,
  optional = false,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
  children: (aria: FieldAria) => ReactNode;
}) {
  const describedBy = error || hint ? `${id}-message` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-meta font-semibold text-foreground">
        {label}
        {optional && <span className="ml-1 font-normal text-faint">(optional)</span>}
      </label>
      {children({ 'aria-describedby': describedBy, 'aria-invalid': error ? true : false })}
      {(error || hint) && (
        <p
          id={`${id}-message`}
          role={error ? 'alert' : undefined}
          className={cn('text-caption', error ? 'text-pill-danger-text' : 'text-faint')}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

/** Shared input classes — mirrors ui/input.tsx (can't extend it for select). */
export const fieldInputClass =
  'h-12 w-full rounded-sm border border-input bg-card px-4 text-body text-foreground placeholder:text-faint transition-colors duration-150 ' +
  'focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring ' +
  'disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

export function SelectField({
  id,
  value,
  onChange,
  disabled,
  describedBy,
  invalid,
  children,
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  describedBy?: string;
  invalid?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        className={cn(fieldInputClass, 'appearance-none pr-10', className)}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
        aria-hidden="true"
      />
    </div>
  );
}

export function TextAreaField({
  id,
  value,
  onChange,
  describedBy,
  placeholder,
  rows = 3,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  describedBy?: string;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <textarea
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-describedby={describedBy}
      placeholder={placeholder}
      rows={rows}
      className={cn(
        fieldInputClass,
        'h-auto min-h-[88px] resize-y py-3 leading-[22px]',
      )}
    />
  );
}
