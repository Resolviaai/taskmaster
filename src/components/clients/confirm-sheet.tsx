import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { ResponsiveOverlay } from './centered-modal';

/**
 * Generic confirm overlay (clients.md §5: delete → confirm dialog). Used for
 * the destructive client delete: explains the soft-delete semantics before
 * anything is written. Bottom sheet < 1024px, centered modal ≥ 1024px.
 */

export interface ConfirmSheetProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name for the dialog. */
  label: string;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  /** Shown on the confirm button while the write is in flight. */
  pendingLabel?: string;
  pending: boolean;
  /** Failure copy rendered inside the overlay (stays open on error). */
  inlineError?: string | null;
  onConfirm: () => void;
}

export function ConfirmSheet({
  open,
  onClose,
  label,
  title,
  body,
  confirmLabel,
  pendingLabel,
  pending,
  inlineError,
  onConfirm,
}: ConfirmSheetProps) {
  return (
    <ResponsiveOverlay open={open} onClose={onClose} label={label}>
      <div className="flex flex-col gap-4">
        <h2 className="text-h2 text-foreground">{title}</h2>
        <div className="text-body text-muted-foreground [&_p+p]:mt-2">{body}</div>
        {inlineError !== null && inlineError !== undefined && (
          <div role="alert" className="rounded-sm bg-pill-danger p-3">
            <p className="text-caption text-pill-danger-text">{inlineError}</p>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending && pendingLabel !== undefined ? pendingLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </ResponsiveOverlay>
  );
}
