import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Small presentational primitives shared by the Finance page sections —
 * same patterns as the Dashboard page's local bits (DESIGN-SYSTEM.md §7/§13):
 * section heading with count, error card + Retry, empty state, tinted link,
 * brand progress bar and row-shaped skeletons.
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

export function TintedLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-[44px] items-center rounded-full bg-accent px-4 text-caption text-accent-foreground transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:bg-green-500/15"
    >
      {children}
    </Link>
  );
}

/** `action` is a ready-made control (TintedLink, Button…). */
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
    <div className="flex flex-col items-center gap-3 rounded-md bg-card p-6 text-center shadow-card">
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

export function ProgressBar({
  percent,
  label,
  className,
}: {
  percent: number;
  label: string;
  className?: string;
}) {
  // Display clamp only — the SQL caps the integer at 999; the bar never overflows.
  const clamped = Math.min(Math.max(percent, 0), 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-2 overflow-hidden rounded-full bg-secondary ${className ?? ''}`}
    >
      <div
        className="progress-fill h-full rounded-full transition-[width] duration-[400ms] ease-brand motion-reduce:transition-none"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

/** Row-shaped skeletons matching the final list shapes (§7 — no spinners). */
export function SkeletonRows({ count }: { count: number }) {
  return (
    <ul className="flex flex-col gap-3" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="flex items-center gap-3 rounded-md bg-card p-3 shadow-card">
          <Skeleton className="h-9 w-9 rounded-sm" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <Skeleton className="h-5 w-14 rounded-full" />
        </li>
      ))}
    </ul>
  );
}
