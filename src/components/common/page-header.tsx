import * as React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  /** Page heading (renders as H1, DESIGN-SYSTEM.md §3). */
  title: string;
  /** Optional one-line subtitle beneath the title. */
  subtitle?: string;
  /** Optional back navigation path (renders a 44×44 circular back button). */
  backTo?: string;
  /** Optional callback back handler (used when `backTo` is not provided). */
  onBack?: () => void;
  /** Accessible label for the back button. */
  backLabel?: string;
  /** Optional trailing action slot (circular icon buttons, primary CTA, etc.). */
  actions?: React.ReactNode;
  /** Optional trailing badge rendered inline beside the title. */
  badge?: React.ReactNode;
  className?: string;
}

/**
 * Standard module page header (Header variant B — DESIGN-SYSTEM.md §9,
 * matching Tasks / Clients / Finance screens in reference-four-screens.jpeg).
 */
export function PageHeader({
  title,
  subtitle,
  backTo,
  onBack,
  backLabel = 'Go back',
  actions,
  badge,
  className,
}: PageHeaderProps) {
  const backButtonClasses =
    'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-card transition-all duration-150 ease-brand hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

  return (
    <header className={cn('flex flex-wrap items-start justify-between gap-x-3 gap-y-3', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {backTo ? (
          <Link to={backTo} aria-label={backLabel} className={backButtonClasses}>
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
        ) : onBack ? (
          <button type="button" onClick={onBack} aria-label={backLabel} className={backButtonClasses}>
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-h1 tracking-tight text-foreground">{title}</h1>
            {badge}
          </div>
          {subtitle ? (
            <p className="mt-0.5 text-meta text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
      </div>

      {actions ? (
        <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
