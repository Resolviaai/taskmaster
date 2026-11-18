import * as React from 'react';
import { ArrowRight, Check } from 'lucide-react';

import { ModalSheet, StatusBadge } from '@/components/common';
import { Button } from '@/components/ui/button';
import { CLIENT_STATUSES, CLIENT_STATUS_META, type ClientStatus } from '@/schemas/enums';
import { cn } from '@/lib/utils';

export interface ClientStatusModalProps {
  open: boolean;
  onClose: () => void;
  clientName: string;
  currentStatus: ClientStatus;
  onSubmit: (payload: { new_status: ClientStatus; notes: string | null }) => Promise<void>;
  isSubmitting?: boolean;
}

const STATUS_DESCRIPTIONS: Record<ClientStatus, string> = {
  prospect: 'In discussions, onboarding, or proposal stage (Pipeline).',
  active: 'Ongoing delivery or active retainer relationship.',
  paused: 'Temporarily on hold — expected to resume later.',
  completed: 'Engagement wrapped successfully.',
  lost: 'Did not close or churned.',
};

/**
 * Status transition modal that updates `clients.status` AND records an immutable
 * `client_status_history` audit entry (with optional note persisted to `client_notes`).
 */
export function ClientStatusModal({
  open,
  onClose,
  clientName,
  currentStatus,
  onSubmit,
  isSubmitting = false,
}: ClientStatusModalProps) {
  const [selectedStatus, setSelectedStatus] = React.useState<ClientStatus>(currentStatus);
  const [notes, setNotes] = React.useState('');

  React.useEffect(() => {
    if (open) {
      setSelectedStatus(currentStatus);
      setNotes('');
    }
  }, [open, currentStatus]);

  const isUnchanged = selectedStatus === currentStatus;

  const handleConfirm = async () => {
    if (isUnchanged) return;
    await onSubmit({
      new_status: selectedStatus,
      notes: notes.trim() ? notes.trim() : null,
    });
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      size="md"
      title="Change client status"
      description={`Update lifecycle stage for ${clientName}. Recorded automatically in status history.`}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void handleConfirm()}
            disabled={isSubmitting || isUnchanged}
            className="min-h-[44px]"
          >
            {isSubmitting ? 'Updating…' : 'Update status'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Visual transition preview */}
        <div className="flex items-center justify-center gap-3 rounded-sm bg-secondary/70 px-4 py-3">
          <StatusBadge domain="client" status={currentStatus} />
          <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <StatusBadge domain="client" status={selectedStatus} />
        </div>

        {/* Status selector */}
        <div role="radiogroup" aria-label="New client status" className="space-y-2">
          {CLIENT_STATUSES.map((status) => {
            const isSelected = selectedStatus === status;
            const isCurrent = currentStatus === status;
            return (
              <button
                key={status}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setSelectedStatus(status)}
                className={cn(
                  'flex min-h-[52px] w-full items-center justify-between gap-3 rounded-sm border px-3.5 py-2.5 text-left transition-colors duration-150',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'border-green-500 bg-accent/60'
                    : 'border-border bg-card hover:bg-secondary/60',
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-semibold text-foreground">
                      {CLIENT_STATUS_META[status].label}
                    </span>
                    {isCurrent ? (
                      <span className="text-[11px] font-medium text-muted-foreground">(Current)</span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {STATUS_DESCRIPTIONS[status]}
                  </p>
                </div>

                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                    isSelected
                      ? 'border-green-600 bg-green-600 text-white'
                      : 'border-border bg-card',
                  )}
                >
                  {isSelected ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                </span>
              </button>
            );
          })}
        </div>

        {/* Optional transition note */}
        <div>
          <label htmlFor="status-change-note" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Note (optional)
          </label>
          <textarea
            id="status-change-note"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Why is this client moving stages? Saved to the client notes feed."
            rows={3}
            maxLength={1000}
            className="flex w-full rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </div>
    </ModalSheet>
  );
}
