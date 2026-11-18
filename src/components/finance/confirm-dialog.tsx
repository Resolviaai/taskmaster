import { useId } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

/**
 * Confirm dialog — an INLINE panel (not a portal) for use INSIDE a Finance
 * overlay (add-transaction sheet, transaction detail). Body-swapping inside
 * the one open overlay keeps a single focus trap, a single Esc handler and a
 * single scroll lock — two stacked portal dialogs would each trap focus and
 * close together on Esc.
 */
export interface ConfirmDialogProps {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Destructive confirmations render a red confirm button. */
  destructive?: boolean;
  busy?: boolean;
  cancelDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel = 'Go back',
  destructive = false,
  busy = false,
  cancelDisabled = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();

  return (
    <div
      role="alertdialog"
      aria-modal="false"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      className="flex flex-col gap-4 rounded-md border border-border bg-card p-4 shadow-card"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle
          className={cn('mt-0.5 h-5 w-5 shrink-0', destructive ? 'text-pill-danger-text' : 'text-pill-warn-text')}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h3 id={titleId} className="text-h2 text-foreground">
            {title}
          </h3>
          <p id={bodyId} className="mt-1 text-meta text-muted-foreground">
            {body}
          </p>
        </div>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={cancelDisabled || busy}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={destructive ? 'destructive' : 'primary'}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </div>
  );
}
