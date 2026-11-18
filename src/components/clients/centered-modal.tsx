import * as React from 'react';
import { createPortal } from 'react-dom';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { cn } from '@/lib/utils';

/**
 * Centered modal — the ≥1024px counterpart of the mobile BottomSheet
 * (clients.md §6: "add/edit as centered modal instead of sheet" on desktop).
 * Hand-written inside the module (no Radix), modeled on
 * `src/components/ui/bottom-sheet.tsx`: portal, focus trap, body scroll
 * lock, Esc + backdrop close, aria-modal semantics, motion-reduce guards.
 *
 * `ResponsiveOverlay` picks the surface by media query (portals escape any
 * CSS-only hiding, so a matchMedia listener is the honest switch) — mobile
 * sheets MUST reuse `@/components/ui/bottom-sheet`.
 */

export interface OverlayProps {
  open: boolean;
  /** Closes the overlay; also fires on Esc and backdrop click. */
  onClose: () => void;
  /** Accessible name for the dialog. */
  label: string;
  children: React.ReactNode;
  /** Sticky footer row (e.g. Cancel / Save). */
  footer?: React.ReactNode;
  className?: string;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Reactive matchMedia flag; false when `window` is unavailable. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );

  React.useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mediaQueryList = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent): void => setMatches(event.matches);
    setMatches(mediaQueryList.matches);
    mediaQueryList.addEventListener('change', onChange);
    return () => mediaQueryList.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

export function CenteredModal({ open, onClose, label, children, footer, className }: OverlayProps) {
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
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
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
          'relative flex max-h-[85dvh] w-full max-w-[560px] flex-col rounded-lg bg-card text-card-foreground shadow-float outline-none animate-in fade-in-0 zoom-in-95 [animation-duration:200ms] ease-brand motion-reduce:animate-none',
          className,
        )}
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
        {footer !== undefined && (
          <div className="shrink-0 border-t border-border p-4">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}

const DESKTOP_QUERY = '(min-width: 1024px)';

/** Bottom sheet on mobile/tablet, centered modal from 1024px up. */
export function ResponsiveOverlay(props: OverlayProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  return isDesktop ? <CenteredModal {...props} /> : <BottomSheet {...props} />;
}
