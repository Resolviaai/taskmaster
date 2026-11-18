import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  hasOpenOverlay,
  isTopOverlay,
  registerOverlay,
  unregisterOverlay,
} from '@/components/common/overlay-stack';
import { cn } from '@/lib/utils';

/**
 * Bottom sheet — DESIGN-SYSTEM.md §9/§12: slide-up 250ms + scrim fade, drag-
 * handle affordance, Esc + backdrop click close, body scroll lock while open,
 * focus trap + aria-modal dialog semantics (§13). Hand-written (no Radix):
 * the shell's More sheet has simple flow content, and the behaviors above are
 * all that's required.
 *
 * Renders through a portal so it always stacks above the bottom tab bar.
 */
export interface BottomSheetProps {
  open: boolean;
  /** Closes the sheet; also fires on Esc and backdrop click. */
  onClose: () => void;
  /** Accessible name for the dialog (no visible title rendered). */
  label: string;
  children: React.ReactNode;
  /** Sticky footer row (e.g. theme toggle + sign out). */
  footer?: React.ReactNode;
  className?: string;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function BottomSheet({
  open,
  onClose,
  label,
  children,
  footer,
  className,
}: BottomSheetProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const overlayId = React.useId();

  // Keep the latest close callback without re-running the mount effect.
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  });

  React.useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow =
      document.body.style.overflow === 'hidden' ? '' : document.body.style.overflow;
    registerOverlay(overlayId);
    document.body.style.overflow = 'hidden';
    if (!panelRef.current?.contains(document.activeElement)) {
      panelRef.current?.focus();
    }

    const onKeyDown = (event: KeyboardEvent): void => {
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
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      unregisterOverlay(overlayId);
      if (!hasOpenOverlay()) {
        document.body.style.overflow = previousOverflow;
      }
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [open, overlayId]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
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
        aria-label={label}
        tabIndex={-1}
        className={cn(
          'absolute inset-x-0 bottom-0 mx-auto flex max-h-[85dvh] w-full max-w-[480px] flex-col rounded-t-lg bg-card text-card-foreground shadow-float outline-none animate-in fade-in-0 slide-in-from-bottom-12 [animation-duration:250ms] ease-brand motion-reduce:animate-none',
          className,
        )}
      >
        <div aria-hidden="true" className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-border" />
        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto p-4',
            footer === undefined && 'pb-[calc(1rem+env(safe-area-inset-bottom))]',
          )}
        >
          {children}
        </div>
        {footer !== undefined && (
          <div className="shrink-0 border-t border-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
