import * as React from 'react';
import { CalendarOff, CheckCircle2 } from 'lucide-react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  availabilityEntrySchema,
  buildAllDayIsoRange,
  type AvailabilityEntryPayload,
} from '@/schemas/availability.schema';
import type { AvailabilityStatus } from '@/schemas/enums';
import type { AvailabilityEntryRow } from '@/services/availability.service';

export interface AvailabilityFormModalProps {
  open: boolean;
  onClose: () => void;
  entry?: AvailabilityEntryRow | null;
  onSubmit: (values: AvailabilityEntryPayload) => Promise<void>;
  isSubmitting?: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toLocalDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function toLocalDateTimeInput(date: Date): string {
  return `${toLocalDateInput(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * Quick "Mark me unavailable" / Edit availability block ModalSheet.
 * Supports quick presets, all-day toggle, and strict `ends_at > starts_at` validation.
 */
export function AvailabilityFormModal({
  open,
  onClose,
  entry,
  onSubmit,
  isSubmitting = false,
}: AvailabilityFormModalProps) {
  const isEditing = Boolean(entry);
  const formId = React.useId();

  const [status, setStatus] = React.useState<AvailabilityStatus>('unavailable');
  const [allDay, setAllDay] = React.useState(false);
  const [startDateTime, setStartDateTime] = React.useState('');
  const [endDateTime, setEndDateTime] = React.useState('');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setErrorMsg(null);

    if (entry) {
      const s = new Date(entry.starts_at);
      const e = new Date(entry.ends_at);
      setStatus(entry.status === 'available' ? 'available' : 'unavailable');
      setAllDay(entry.all_day);
      setStartDateTime(toLocalDateTimeInput(s));
      setEndDateTime(toLocalDateTimeInput(e));
      setStartDate(toLocalDateInput(s));
      setEndDate(toLocalDateInput(e));
      setReason(entry.reason ?? '');
    } else {
      const now = new Date();
      now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0);
      const plusTwo = new Date(now.getTime() + 2 * 60 * 60 * 1000);
      setStatus('unavailable');
      setAllDay(false);
      setStartDateTime(toLocalDateTimeInput(now));
      setEndDateTime(toLocalDateTimeInput(plusTwo));
      setStartDate(toLocalDateInput(now));
      setEndDate(toLocalDateInput(now));
      setReason('');
    }
  }, [open, entry]);

  const applyPreset = (preset: '2h' | 'rest-today' | 'tomorrow') => {
    const now = new Date();
    setStatus('unavailable');
    setErrorMsg(null);

    if (preset === '2h') {
      const end = new Date(now.getTime() + 2 * 60 * 60 * 1000);
      setAllDay(false);
      setStartDateTime(toLocalDateTimeInput(now));
      setEndDateTime(toLocalDateTimeInput(end));
      return;
    }

    if (preset === 'rest-today') {
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 0, 0);
      if (endOfDay.getTime() <= now.getTime()) {
        endOfDay.setDate(endOfDay.getDate() + 1);
      }
      setAllDay(false);
      setStartDateTime(toLocalDateTimeInput(now));
      setEndDateTime(toLocalDateTimeInput(endOfDay));
      return;
    }

    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const ymd = toLocalDateInput(tomorrow);
    setAllDay(true);
    setStartDate(ymd);
    setEndDate(ymd);
  };

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    const range = allDay
      ? buildAllDayIsoRange(startDate, endDate)
      : {
          starts_at: startDateTime ? new Date(startDateTime).toISOString() : '',
          ends_at: endDateTime ? new Date(endDateTime).toISOString() : '',
        };

    const parsed = availabilityEntrySchema.safeParse({
      status,
      starts_at: range.starts_at,
      ends_at: range.ends_at,
      all_day: allDay,
      reason,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Check the date and time window.');
      return;
    }

    await onSubmit(parsed.data);
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      size="md"
      title={isEditing ? 'Edit availability block' : 'Log availability block'}
      description="Your co-founder sees this schedule immediately so urgent deadlines never collide with offline time."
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
            type="submit"
            form={formId}
            variant="primary"
            disabled={isSubmitting}
            className="min-h-[44px]"
          >
            {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Save block'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleFormSubmit} className="space-y-4" noValidate>
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-[13px] font-medium text-pill-danger-text"
          >
            {errorMsg}
          </div>
        ) : null}

        {/* Quick presets for fast capture */}
        {!isEditing ? (
          <div>
            <span className="mb-1.5 block text-[12px] font-semibold text-muted-foreground">
              Quick presets
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyPreset('2h')}
                className="inline-flex min-h-[44px] items-center rounded-full bg-secondary px-3.5 text-[12px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Next 2 hours
              </button>
              <button
                type="button"
                onClick={() => applyPreset('rest-today')}
                className="inline-flex min-h-[44px] items-center rounded-full bg-secondary px-3.5 text-[12px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Rest of today
              </button>
              <button
                type="button"
                onClick={() => applyPreset('tomorrow')}
                className="inline-flex min-h-[44px] items-center rounded-full bg-secondary px-3.5 text-[12px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Tomorrow (all day)
              </button>
            </div>
          </div>
        ) : null}

        {/* Status selector */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            aria-pressed={status === 'unavailable'}
            onClick={() => setStatus('unavailable')}
            className={cn(
              'flex min-h-[48px] items-center justify-center gap-2 rounded-sm border text-[13px] font-semibold transition-colors',
              status === 'unavailable'
                ? 'border-red-600/50 bg-pill-danger text-pill-danger-text'
                : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            <CalendarOff className="h-4 w-4" aria-hidden="true" />
            <span>Unavailable</span>
          </button>

          <button
            type="button"
            aria-pressed={status === 'available'}
            onClick={() => setStatus('available')}
            className={cn(
              'flex min-h-[48px] items-center justify-center gap-2 rounded-sm border text-[13px] font-semibold transition-colors',
              status === 'available'
                ? 'border-green-500 bg-pill-success text-pill-success-text'
                : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Available</span>
          </button>
        </div>

        {/* All-day toggle */}
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-sm bg-secondary/60 px-3.5 py-2">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => setAllDay(e.target.checked)}
            className="h-4 w-4 rounded accent-green-600"
          />
          <span className="text-[14px] font-medium text-foreground">All-day block</span>
        </label>

        {/* Date / Time pickers */}
        {allDay ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${formId}-sdate`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Start date
              </label>
              <Input
                id={`${formId}-sdate`}
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (e.target.value > endDate) setEndDate(e.target.value);
                }}
              />
            </div>
            <div>
              <label htmlFor={`${formId}-edate`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                End date
              </label>
              <Input
                id={`${formId}-edate`}
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${formId}-sdt`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Starts
              </label>
              <Input
                id={`${formId}-sdt`}
                type="datetime-local"
                value={startDateTime}
                onChange={(e) => setStartDateTime(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor={`${formId}-edt`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Ends
              </label>
              <Input
                id={`${formId}-edt`}
                type="datetime-local"
                value={endDateTime}
                onChange={(e) => setEndDateTime(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Reason */}
        <div>
          <label htmlFor={`${formId}-reason`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Reason (optional)
          </label>
          <Input
            id={`${formId}-reason`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Client shoot, Travel, Deep editing sprint"
            maxLength={400}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
