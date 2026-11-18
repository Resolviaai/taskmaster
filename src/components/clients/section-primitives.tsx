import type { ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/**
 * Section primitives shared by the Clients list and detail pages — the same
 * patterns as dashboard.tsx (§7): skeleton rows instead of spinners, positive
 * empty copy with an optional CTA, and a section-scoped error card with
 * Retry. One failing section never blanks the page.
 */

export function SectionHeading({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count?: number | null;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-2">
      <h2 id={id} className="text-h2 text-foreground">
        {title}
        {count !== null && count !== undefined && count > 0 && (
          <span className="ml-2 text-meta font-medium text-faint tabular-nums">({count})</span>
        )}
      </h2>
      {children}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3 rounded-md bg-card p-6 text-center shadow-card"
    >
      <p className="text-body font-semibold text-foreground">{title}</p>
      {hint && <p className="text-meta text-muted-foreground">{hint}</p>}
      {action}
    </div>
  );
}

export function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-3 rounded-md bg-pill-danger p-4">
      <AlertCircle className="h-5 w-5 shrink-0 text-pill-danger-text" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-body font-semibold text-pill-danger-text">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-card px-4 text-caption text-foreground shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}

/** Tinted pill action for section headers/empty states (§7 "View All" style). */
export function SectionActionButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-accent px-4 text-caption text-accent-foreground transition-colors duration-150 ease-brand hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 dark:hover:bg-green-500/15"
    >
      {label}
    </button>
  );
}

/** Row-shaped skeletons matching the final list shapes (§7 — no spinners). */
export function SkeletonRows({ count, className }: { count: number; className?: string }) {
  return (
    <ul className={cn('flex flex-col gap-3', className)} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="flex items-center gap-3 rounded-md bg-card p-3 shadow-card">
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <Skeleton className="h-5 w-14 shrink-0 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/** One label/value pair inside an overview `<dl>` (hairline-free, §6). */
export function FieldRow({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <dt className="shrink-0 text-caption text-faint">{label}</dt>
      <dd className="min-w-0 break-words text-right text-body text-foreground">
        {href ? (
          <a
            href={href}
            className="underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}
