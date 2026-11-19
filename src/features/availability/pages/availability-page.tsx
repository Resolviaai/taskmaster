import * as React from 'react';
import { Ban, CalendarCheck, CalendarOff, Check, Clock, Minus, Pencil, Plus, Trash2 } from 'lucide-react';

import {
  CardListSkeleton,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  StatusBadge,
  useToast,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useSession } from '@/hooks/use-session';
import { normalizeSupabaseError } from '@/lib/api';
import { initialsOf } from '@/lib/format';
import {
  resolveFounderLiveAvailability,
  type AvailabilityEntryPayload,
} from '@/schemas/availability.schema';
import type { AvailabilityEntryRow } from '@/services/availability.service';
import { AvailabilityFormModal } from '@/features/availability/components/availability-form-modal';
import {
  useAvailabilityEntries,
  useCreateAvailabilityEntry,
  useDeleteAvailabilityEntry,
  useUpdateAvailabilityEntry,
} from '@/features/availability/hooks/use-availability';

type TimeScope = 'upcoming' | 'week' | 'all';

function formatBlockWindow(entry: AvailabilityEntryRow): string {
  const start = new Date(entry.starts_at);
  const end = new Date(entry.ends_at);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '—';

  const dateFmt = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const timeFmt = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });

  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  if (entry.all_day) {
    return sameDay
      ? `${dateFmt.format(start)} · All day`
      : `${dateFmt.format(start)} – ${dateFmt.format(end)} · All day`;
  }

  return sameDay
    ? `${dateFmt.format(start)}, ${timeFmt.format(start)} – ${timeFmt.format(end)}`
    : `${dateFmt.format(start)} ${timeFmt.format(start)} – ${dateFmt.format(end)} ${timeFmt.format(end)}`;
}

/**
 * Shared Founder Availability Calendar (`/availability` — Epic 3F / AV-01):
 * - Org-wide read: both founders see each other's live status and upcoming blocks
 * - Own-only write: Add/Edit/Delete controls appear strictly on the current user's own entries
 */
export function AvailabilityPage() {
  const { organization, user, orgMembers } = useSession();
  const toast = useToast();
  const orgId = organization?.id;
  const userId = user?.id;

  const [timeScope, setTimeScope] = React.useState<TimeScope>('upcoming');
  const [founderFilter, setFounderFilter] = React.useState<string>('all');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingEntry, setEditingEntry] = React.useState<AvailabilityEntryRow | null>(null);
  const [deletingEntry, setDeletingEntry] = React.useState<AvailabilityEntryRow | null>(null);

  const entriesQuery = useAvailabilityEntries(orgId);
  const createMutation = useCreateAvailabilityEntry(orgId, userId);
  const updateMutation = useUpdateAvailabilityEntry(orgId, userId);
  const deleteMutation = useDeleteAvailabilityEntry(orgId, userId);

  const entries = entriesQuery.data ?? [];
  const memberById = React.useMemo(
    () => new Map(orgMembers.map((m) => [m.id, m])),
    [orgMembers],
  );

  const nowMs = Date.now();
  const weekAheadMs = nowMs + 7 * 24 * 60 * 60 * 1000;

  // Compute upcoming / 7-day / all slices
  const scopeCounts = React.useMemo(() => {
    let upcoming = 0;
    let week = 0;
    for (const entry of entries) {
      const endMs = Date.parse(entry.ends_at);
      const startMs = Date.parse(entry.starts_at);
      if (endMs >= nowMs) {
        upcoming += 1;
        if (startMs <= weekAheadMs) week += 1;
      }
    }
    return { upcoming, week, all: entries.length };
  }, [entries, nowMs, weekAheadMs]);

  const timeChipOptions = React.useMemo<FilterChipOption<TimeScope>[]>(
    () => [
      { value: 'upcoming', label: 'Upcoming', count: scopeCounts.upcoming },
      { value: 'week', label: 'Next 7 days', count: scopeCounts.week },
      { value: 'all', label: 'All entries', count: scopeCounts.all },
    ],
    [scopeCounts],
  );

  const founderChipOptions = React.useMemo<FilterChipOption<string>[]>(
    () => [
      { value: 'all', label: 'Both founders' },
      ...orgMembers.map((m) => ({
        value: m.id,
        label: m.full_name?.split(' ')[0] || m.email?.split('@')[0] || 'Founder',
      })),
    ],
    [orgMembers],
  );

  const filteredEntries = React.useMemo(() => {
    return entries.filter((entry) => {
      if (founderFilter !== 'all' && entry.user_id !== founderFilter) {
        return false;
      }
      const startMs = Date.parse(entry.starts_at);
      const endMs = Date.parse(entry.ends_at);
      if (timeScope === 'upcoming') return endMs >= nowMs;
      if (timeScope === 'week') return endMs >= nowMs && startMs <= weekAheadMs;
      return true;
    });
  }, [entries, founderFilter, timeScope, nowMs, weekAheadMs]);

  // 7-day visual strip starting today
  const nextSevenDays = React.useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }).map((_, offset) => {
      const dayStart = new Date(start);
      dayStart.setDate(start.getDate() + offset);
      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);

      const dayEntries = entries.filter((entry) => {
        const s = Date.parse(entry.starts_at);
        const e = Date.parse(entry.ends_at);
        return s <= dayEnd.getTime() && e >= dayStart.getTime();
      });

      return {
        key: dayStart.toISOString().slice(0, 10),
        weekday: new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(dayStart),
        dayNum: dayStart.getDate(),
        isToday: offset === 0,
        dayEntries,
      };
    });
  }, [entries]);

  const handleSaveEntry = async (values: AvailabilityEntryPayload) => {
    try {
      if (editingEntry) {
        await updateMutation.mutateAsync({ entryId: editingEntry.id, input: values });
        setEditingEntry(null);
        toast.success('Availability block updated');
      } else {
        await createMutation.mutateAsync(values);
        setModalOpen(false);
        toast.success('Availability block saved');
      }
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingEntry) return;
    try {
      await deleteMutation.mutateAsync(deletingEntry.id);
      setDeletingEntry(null);
      toast.success('Availability block removed');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Availability"
        subtitle="Shared founder schedule so urgent deadlines never land on offline time."
        actions={
          <Button
            variant="primary"
            onClick={() => setModalOpen(true)}
            className="min-h-[44px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Mark unavailable</span>
          </Button>
        }
      />

      {/* Live Status Strip for both peer founders */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {orgMembers.map((member) => {
          const live = resolveFounderLiveAvailability(entries, member.id, nowMs);
          const isMe = member.id === userId;
          const displayName = member.full_name || member.email || 'Founder';

          return (
            <Card key={member.id} className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  aria-hidden="true"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-primary text-[14px] font-bold text-primary-foreground shadow-sm"
                >
                  {initialsOf(member.full_name, member.email)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold text-foreground">
                    {displayName}
                    {isMe ? (
                      <span className="ml-1.5 text-[12px] font-medium text-muted-foreground">
                        (You)
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 truncate text-meta text-muted-foreground">
                    {live.status === 'unavailable' && live.activeEntry
                      ? live.activeEntry.reason || formatBlockWindow(live.activeEntry)
                      : 'Available now'}
                  </p>
                </div>
              </div>
              <StatusBadge domain="availability" status={live.status} className="shrink-0" />
            </Card>
          );
        })}
      </div>

      {/* Shared 7-day weekly glance */}
      {!entriesQuery.isLoading && !entriesQuery.isError ? (
        <Card className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-h2 text-foreground">Next 7 days</h2>
            <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Ban className="h-3.5 w-3.5 text-pill-danger-text" aria-hidden="true" />
                <span>Unavailable</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Check className="h-3.5 w-3.5 text-green-700 dark:text-green-300" aria-hidden="true" />
                <span>Available override</span>
              </span>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {nextSevenDays.map((day) => {
              const hasUnavailable = day.dayEntries.some((e) => e.status === 'unavailable');
              const hasAvailable = day.dayEntries.some((e) => e.status === 'available');
              return (
                <div
                  key={day.key}
                  className={`flex flex-col items-center rounded-sm border px-1.5 py-2.5 text-center ${
                    day.isToday
                      ? 'border-primary bg-accent/50'
                      : 'border-border/70 dark:border-white/10 bg-secondary/40'
                  }`}
                >
                  <span className="text-[12px] font-medium text-muted-foreground">
                    {day.weekday}
                  </span>
                  <span className="mt-0.5 text-[15px] font-bold font-mono tabular-nums text-foreground">
                    {day.dayNum}
                  </span>
                  <div className="mt-1.5 flex h-4 items-center gap-1">
                    {hasUnavailable ? (
                      <span
                        title="Unavailable block scheduled"
                        className="inline-flex items-center justify-center rounded-full bg-pill-danger p-0.5 text-pill-danger-text"
                      >
                        <Ban className="h-3 w-3" aria-hidden="true" />
                        <span className="sr-only">Unavailable block scheduled</span>
                      </span>
                    ) : null}
                    {hasAvailable ? (
                      <span
                        title="Available override scheduled"
                        className="inline-flex items-center justify-center rounded-full bg-pill-success p-0.5 text-green-700 dark:text-green-300"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span className="sr-only">Available override scheduled</span>
                      </span>
                    ) : null}
                    {!hasUnavailable && !hasAvailable ? (
                      <span className="inline-flex items-center justify-center text-faint">
                        <Minus className="h-3 w-3" aria-hidden="true" />
                        <span className="sr-only">No blocks scheduled</span>
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}

      {/* Filter chips */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FilterChips
          options={timeChipOptions}
          value={timeScope}
          onChange={setTimeScope}
          activeTone="primary"
          ariaLabel="Filter availability by timeframe"
        />
        {orgMembers.length > 1 ? (
          <FilterChips
            options={founderChipOptions}
            value={founderFilter}
            onChange={setFounderFilter}
            activeTone="accent"
            ariaLabel="Filter availability by founder"
          />
        ) : null}
      </div>

      {/* Entries List */}
      {entriesQuery.isLoading || !orgId ? (
        <CardListSkeleton rows={4} />
      ) : entriesQuery.isError ? (
        <ErrorState
          title="Could not load availability schedule"
          error={entriesQuery.error}
          onRetry={() => void entriesQuery.refetch()}
        />
      ) : filteredEntries.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          iconTint="green"
          title="No availability blocks scheduled"
          description="Both founders appear available. Log travel, shoots, or focus blocks so nothing collides."
          actionLabel="Mark unavailable"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredEntries.map((entry) => {
            const owner = memberById.get(entry.user_id);
            const ownerName = owner?.full_name || owner?.email || 'Founder';
            const isOwnEntry = entry.user_id === userId;

            return (
              <Card
                key={entry.id}
                className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    aria-hidden="true"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-primary text-[13px] font-bold text-primary-foreground shadow-sm"
                  >
                    {initialsOf(owner?.full_name, owner?.email)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold text-foreground">{ownerName}</span>
                      <StatusBadge domain="availability" status={entry.status} />
                    </div>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-meta text-muted-foreground">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{formatBlockWindow(entry)}</span>
                    </p>
                    {entry.reason ? (
                      <p className="mt-1 text-[13px] text-foreground">{entry.reason}</p>
                    ) : null}
                  </div>
                </div>

                {/* Strict RLS parity: Edit/Delete controls appear ONLY on current founder's own entries */}
                {isOwnEntry ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      variant="secondary"
                      size="iconLg"
                      onClick={() => setEditingEntry(entry)}
                      aria-label="Edit availability block"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="iconLg"
                      onClick={() => setDeletingEntry(entry)}
                      aria-label="Delete availability block"
                      className="text-red-600 hover:bg-pill-danger/60 dark:text-pill-danger-text"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[12px] text-faint">
                    <CalendarOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Co-founder block
                  </span>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modals */}
      <AvailabilityFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveEntry}
        isSubmitting={createMutation.isPending}
      />

      <AvailabilityFormModal
        open={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        entry={editingEntry}
        onSubmit={handleSaveEntry}
        isSubmitting={updateMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        tone="destructive"
        title="Remove availability block?"
        description="Removes this block from the shared founder schedule."
        confirmLabel="Remove block"
        isLoading={deleteMutation.isPending}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
