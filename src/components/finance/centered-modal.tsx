import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

/**
 * Centered modal — hand-written Finance dialog primitive (finance.md overlays
 * on ≥ 1024px), modeled on ui/bottom-sheet.tsx: portal, scrim + Esc/backdrop
 * close, body scroll lock, focus trap + aria-modal semantics, motion-reduce
 * guards (DESIGN-SYSTEM.md §12/§13).
 *
 * The panel keeps a max viewport height and scrolls internally, so tall forms
 * never push the scrim off-screen or clip at the top on small desktops.
 */
export interface CenteredModalProps {
  open: boolean;
  /** Closes the modal; also fires on Esc and backdrop click. */
  onClose: () => void;
  /** Accessible name for the dialog (no visible title rendered). */
  label: string;
  children: React.ReactNode;
  className?: string;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function CenteredModal({ open, onClose, label, children, className }: CenteredModalProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);

  // Keep the latest close callback without re-running the mount effect.
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  });

  React.useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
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
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div
        role="presentation"
        aria-hidden="true"
        onClick={() => onCloseRef.current()}
        className="fixed inset-0 bg-green-950/50 animate-in fade-in-0 duration-200 motion-reduce:animate-none"
      />
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          className={cn(
            'relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[560px] flex-col rounded-lg bg-card text-card-foreground shadow-float outline-none animate-in fade-in-0 zoom-in-95 [animation-duration:200ms] ease-brand motion-reduce:animate-none',
            className,
          )}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
