import { AlertCircle, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import { normalizeSupabaseError } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface ErrorStateProps {
  title?: string;
  /** Explicit user-safe message, or pass `error` to normalize automatically. */
  message?: string;
  error?: unknown;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Honest, user-safe error state (never displays raw SQL/driver text or fake zeros).
 * Announces errors via `role="alert"` and provides a ≥ 44px retry trigger.
 */
export function ErrorState({
  title = 'Unable to load this section',
  message,
  error,
  onRetry,
  retryLabel = 'Try again',
  compact = false,
  className,
}: ErrorStateProps) {
  const safeMessage =
    message ??
    (error !== undefined
      ? normalizeSupabaseError(error).message
      : 'Something went wrong while fetching data. Please try again.');

  if (compact) {
    return (
      <div
        role="alert"
        className={cn(
          'flex items-center justify-between gap-3 rounded-md bg-card p-3.5 shadow-card',
          className,
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <IconTile tint="red" size="sm">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
          </IconTile>
          <p className="text-meta text-foreground">{safeMessage}</p>
        </div>
        {onRetry ? (
          <Button
            variant="secondary"
            onClick={onRetry}
            className="min-h-[44px] shrink-0 px-3.5 text-[13px]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{retryLabel}</span>
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-md bg-card px-6 py-8 text-center shadow-card',
        className,
      )}
    >
      <IconTile tint="red" size="md" className="mb-3">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </IconTile>
      <h3 className="text-body font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-sm text-meta text-muted-foreground">{safeMessage}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry} className="mt-4 min-h-[44px]">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{retryLabel}</span>
        </Button>
      ) : null}
    </div>
  );
}
