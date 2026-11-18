import * as React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import {
  hasOpenOverlay,
  isTopOverlay,
  registerOverlay,
  unregisterOverlay,
} from './overlay-stack';
import { cn } from '@/lib/utils';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'destructive' | 'primary';
  isLoading?: boolean;
  /** Optional extra content (e.g. reversal reason input). */
  children?: React.ReactNode;
  /** Disables confirm button (e.g. until required reason is entered). */
  confirmDisabled?: boolean;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible confirmation dialog (portal, focus trap, Esc close, ≥44px targets).
 * Used for destructive actions, payment reversals, and AI confirmations.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  isLoading = false,
  children,
  confirmDisabled = false,
}: ConfirmDialogProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const overlayId = React.useId();
  const titleId = React.useId();
  const descId = React.useId();

  const onCloseRef = React.useRef(onClose);
  const isLoadingRef = React.useRef(isLoading);
  const previouslyFocusedRef = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => {
    onCloseRef.current = onClose;
    isLoadingRef.current = isLoading;
  });

  React.useEffect(() => {
    if (!open) return undefined;

    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow =
      document.body.style.overflow === 'hidden' ? '' : document.body.style.overflow;
    registerOverlay(overlayId);
    document.body.style.overflow = 'hidden';
    if (!panelRef.current?.contains(document.activeElement)) {
      panelRef.current?.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopOverlay(overlayId)) return;
      if (event.key === 'Escape' && !isLoadingRef.current) {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      unregisterOverlay(overlayId);
      if (!hasOpenOverlay()) {
        document.body.style.overflow = prevOverflow;
      }
      if (previouslyFocusedRef.current?.isConnected) {
        previouslyFocusedRef.current.focus();
      }
      previouslyFocusedRef.current = null;
    };
  }, [open, overlayId]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:items-center sm:pb-4">
      <div
        role="presentation"
        aria-hidden="true"
        onClick={() => {
          if (!isLoading) onCloseRef.current();
        }}
        className="absolute inset-0 bg-green-950/50 animate-in fade-in-0 duration-200 motion-reduce:animate-none"
      />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'relative z-10 max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-lg bg-card p-5 text-card-foreground shadow-float outline-none',
          'animate-in fade-in-0 zoom-in-95 duration-200 ease-brand motion-reduce:animate-none',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {tone === 'destructive' ? (
              <IconTile tint="red" size="sm" className="mt-0.5">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </IconTile>
            ) : null}
            <div>
              <h2 id={titleId} className="text-h2 text-foreground">
                {title}
              </h2>
              {description ? (
                <p id={descId} className="mt-1 text-meta text-muted-foreground">
                  {description}
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => onCloseRef.current()}
            aria-label="Close dialog"
            className="inline-flex h-11 w-11 shrink-0 -mr-2 -mt-2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {children ? <div className="mt-4">{children}</div> : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            disabled={isLoading}
            onClick={() => onCloseRef.current()}
            className="min-h-[44px]"
          >
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'destructive' ? 'destructive' : 'primary'}
            disabled={isLoading || confirmDisabled}
            onClick={() => void onConfirm()}
            className="min-h-[44px]"
          >
            {isLoading ? 'Working…' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
