import * as React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

import {
  hasOpenOverlay,
  isTopOverlay,
  registerOverlay,
  unregisterOverlay,
} from './overlay-stack';
import { cn } from '@/lib/utils';

export interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Desktop max-width preset. */
  size?: 'md' | 'lg' | 'xl';
  className?: string;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const SIZE_CLASSES: Record<NonNullable<ModalSheetProps['size']>, string> = {
  md: 'md:max-w-lg',
  lg: 'md:max-w-xl',
  xl: 'md:max-w-2xl',
};

/**
 * Responsive modal/sheet container (DESIGN-SYSTEM.md §5, §9, §12):
 * - Mobile (< md): bottom sheet with top radius-lg, drag handle, safe-area footer.
 * - Desktop (≥ md): centered modal dialog with radius-lg and shadow-float.
 * Traps keyboard focus, locks background scroll, and closes on Esc or backdrop click.
 */
export function ModalSheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  className,
}: ModalSheetProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const overlayId = React.useId();
  const titleId = React.useId();
  const descId = React.useId();

  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  });

  React.useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow =
      document.body.style.overflow === 'hidden' ? '' : document.body.style.overflow;
    registerOverlay(overlayId);
    document.body.style.overflow = 'hidden';
    if (!panelRef.current?.contains(document.activeElement)) {
      panelRef.current?.focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopOverlay(overlayId)) return;
      if (event.key === 'Escape') {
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

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      unregisterOverlay(overlayId);
      if (!hasOpenOverlay()) {
        document.body.style.overflow = prevOverflow;
      }
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [open, overlayId]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <div
        role="presentation"
        aria-hidden="true"
        onClick={() => onCloseRef.current()}
        className="absolute inset-0 bg-green-950/50 animate-in fade-in-0 duration-200 motion-reduce:animate-none"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex max-h-[85dvh] w-full flex-col rounded-t-lg bg-card text-card-foreground shadow-float outline-none',
          'md:rounded-lg',
          'animate-in fade-in-0 slide-in-from-bottom-8 md:slide-in-from-bottom-2 [animation-duration:250ms] ease-brand motion-reduce:animate-none',
          SIZE_CLASSES[size],
          className,
        )}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-border md:hidden"
        />

        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-h2 text-foreground">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-0.5 text-meta text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label="Close"
            className="inline-flex h-11 w-11 shrink-0 -mr-2 -mt-1.5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto px-5 py-4',
            footer === undefined && 'pb-[calc(1rem+env(safe-area-inset-bottom))] md:pb-4',
          )}
        >
          {children}
        </div>

        {footer !== undefined ? (
          <div className="shrink-0 border-t border-border px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] md:pb-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
