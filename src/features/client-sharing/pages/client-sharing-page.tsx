import * as React from 'react';
import { CheckCircle2, Clock, Plus, Search, Share2 } from 'lucide-react';

import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  SearchInput,
  useToast,
  type FilterChipOption,
} from '@/components/common';
import { IconTile } from '@/components/ui/icon-tile';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { normalizeSupabaseError } from '@/lib/api';
import type {
  CreateSharedItemPayload,
  LogShareEventPayload,
} from '@/schemas/client-sharing.schema';
import {
  CLIENT_SHARED_ITEM_STATUS_META,
  type ClientSharedItemStatus,
} from '@/schemas/enums';
import type { SharedItemWithContext } from '@/services/client-sharing.service';
import { LogShareModal } from '@/features/client-sharing/components/log-share-modal';
import { SharedItemCard } from '@/features/client-sharing/components/shared-item-card';
import { SharedItemDetailModal } from '@/features/client-sharing/components/shared-item-detail-modal';
import { SharedItemFormModal } from '@/features/client-sharing/components/shared-item-form-modal';
import {
  useCreateSharedItem,
  useDeleteSharedItem,
  useLogShareEvent,
  useSharedItems,
  useSharingClients,
  useUpdateSharedItem,
} from '@/features/client-sharing/hooks/use-client-sharing';

type SharingFilterValue = 'all' | ClientSharedItemStatus;

function SharedItemsGridSkeleton() {
  return (
    <div role="status" aria-label="Loading shared items" className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 rounded-md bg-card p-4 shadow-card">
            <Skeleton className="h-9 w-9 shrink-0 rounded-sm" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-12" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, idx) => (
          <Skeleton key={idx} className="h-11 w-28 shrink-0 rounded-full" />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="rounded-md bg-card p-4 shadow-card sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="h-11 w-11 shrink-0 rounded-sm" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-28" />
                </div>
              </div>
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="mt-4 h-14 w-full rounded-sm" />
            <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3.5">
              <div className="flex gap-2">
                <Skeleton className="h-11 w-28 rounded-full" />
                <Skeleton className="h-11 w-28 rounded-full" />
              </div>
              <Skeleton className="h-11 w-11 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Client Info-Sharing Tracker (`/client-sharing` — Epic 2D / User Story CS-01):
 * Tracks every deliverable, sample, proposal, or file promised to or shared
 * with clients, with version history, channels, and recipient audit logs.
 */
export function ClientSharingPage() {
  const { organization, user } = useSession();
  const toast = useToast();
  const orgId = organization?.id;
  const userId = user?.id;

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [searchText, setSearchText] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<SharingFilterValue>('all');
  const [clientFilter, setClientFilter] = React.useState<string>('all');

  const [createModalOpen, setCreateModalOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<SharedItemWithContext | null>(null);
  const [logShareItem, setLogShareItem] = React.useState<SharedItemWithContext | null>(null);
  const [detailItemId, setDetailItemId] = React.useState<string | null>(null);
  const [withdrawingItem, setWithdrawingItem] = React.useState<SharedItemWithContext | null>(null);
  const [deletingItem, setDeletingItem] = React.useState<SharedItemWithContext | null>(null);

  const itemsQuery = useSharedItems(orgId);
  const clientsQuery = useSharingClients(orgId);

  const createMutation = useCreateSharedItem(orgId, userId);
  const updateMutation = useUpdateSharedItem(orgId);
  const deleteMutation = useDeleteSharedItem(orgId);
  const logShareMutation = useLogShareEvent(orgId, userId);

  const allItems = itemsQuery.data ?? [];
  const clients = clientsQuery.data ?? [];

  const clientOptionById = React.useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients],
  );

  // Live reference for the detail drawer so logged shares reflect immediately
  const activeDetailItem = React.useMemo(
    () => (detailItemId ? (allItems.find((i) => i.id === detailItemId) ?? null) : null),
    [allItems, detailItemId],
  );

  // Scope items by client filter first so chip counts reflect the selected client
  const clientScopedItems = React.useMemo(
    () =>
      clientFilter === 'all'
        ? allItems
        : allItems.filter((item) => item.client_id === clientFilter),
    [allItems, clientFilter],
  );

  const summaryCounts = React.useMemo(() => {
    const counts: Record<ClientSharedItemStatus, number> = {
      pending: 0,
      shared: 0,
      updated: 0,
      withdrawn: 0,
    };
    let totalEvents = 0;
    for (const item of clientScopedItems) {
      if (item.status in counts) {
        counts[item.status as ClientSharedItemStatus] += 1;
      }
      totalEvents += item.shareCount;
    }
    return { counts, totalEvents };
  }, [clientScopedItems]);

  const chipOptions = React.useMemo<FilterChipOption<SharingFilterValue>[]>(
    () => [
      { value: 'all', label: 'All', count: clientScopedItems.length },
      { value: 'pending', label: 'Pending delivery', count: summaryCounts.counts.pending },
      { value: 'shared', label: 'Shared', count: summaryCounts.counts.shared },
      { value: 'updated', label: 'Updated', count: summaryCounts.counts.updated },
      { value: 'withdrawn', label: 'Withdrawn', count: summaryCounts.counts.withdrawn },
    ],
    [clientScopedItems.length, summaryCounts.counts],
  );

  const filteredItems = React.useMemo(() => {
    const query = debouncedQuery.trim().toLowerCase();
    return clientScopedItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (!query) return true;

      const recipientStrings = item.events.flatMap((ev) => [
        ev.channel,
        ev.version_shared,
        ...ev.recipients.flatMap((r) => [r.contact_name, r.contact_email]),
      ]);

      const haystacks = [
        item.title,
        item.description,
        item.information_type,
        item.current_version,
        item.client?.name,
        item.client?.company_name,
        ...recipientStrings,
      ];

      return haystacks.some((field) => field?.toLowerCase().includes(query));
    });
  }, [clientScopedItems, statusFilter, debouncedQuery]);

  const handleCreateSubmit = async (values: CreateSharedItemPayload) => {
    try {
      const created = await createMutation.mutateAsync(values);
      setCreateModalOpen(false);
      toast.success(`Tracking "${created.title}"`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleEditSubmit = async (values: CreateSharedItemPayload) => {
    if (!editingItem) return;
    try {
      const updated = await updateMutation.mutateAsync({
        itemId: editingItem.id,
        input: values,
      });
      setEditingItem(null);
      toast.success(`Updated "${updated.title}"`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleLogShareSubmit = async (itemId: string, payload: LogShareEventPayload) => {
    try {
      await logShareMutation.mutateAsync({ itemId, input: payload });
      setLogShareItem(null);
      toast.success(`Logged share (${payload.version_shared} via ${payload.channel})`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleWithdrawConfirm = async () => {
    if (!withdrawingItem) return;
    try {
      await updateMutation.mutateAsync({
        itemId: withdrawingItem.id,
        input: { status: 'withdrawn' },
      });
      toast.success(`Marked "${withdrawingItem.title}" as withdrawn`);
      setWithdrawingItem(null);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      const title = deletingItem.title;
      const deletedId = deletingItem.id;
      await deleteMutation.mutateAsync(deletedId);
      setDeletingItem(null);
      if (detailItemId === deletedId) {
        setDetailItemId(null);
      }
      toast.success(`Deleted "${title}"`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const clearFilters = () => {
    setStatusFilter('all');
    setClientFilter('all');
    setSearchText('');
    setDebouncedQuery('');
  };

  const focusSearch = () => {
    searchInputRef.current?.focus();
    searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const headerIconBtn =
    'inline-flex h-11 w-11 items-center justify-center rounded-full bg-card text-foreground shadow-card transition-all duration-150 ease-brand hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border dark:border-border';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Page Header */}
      <PageHeader
        title="Client Info-Sharing"
        subtitle="Track what was requested, versioned, and shared with each client."
        actions={
          <>
            <button
              type="button"
              onClick={focusSearch}
              aria-label="Search shared items"
              className={headerIconBtn}
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              aria-label="Track new shared item"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-card transition-all duration-150 ease-brand hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto sm:gap-1.5 sm:px-4"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span className="hidden text-[14px] font-semibold sm:inline">Track item</span>
            </button>
          </>
        }
      />

      {/* Search + Client filter dropdown */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
        <SearchInput
          ref={searchInputRef}
          value={searchText}
          onChange={setSearchText}
          onDebouncedChange={setDebouncedQuery}
          debounceMs={250}
          placeholder="Search title, client, version, channel, or recipient…"
          aria-label="Search shared items"
        />

        <select
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          aria-label="Filter by client"
          className="h-11 w-full rounded-full border border-input bg-card px-4 text-[13px] font-medium text-foreground shadow-card transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="all">All clients</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      </div>

      {/* Main content states */}
      {itemsQuery.isLoading || !orgId ? (
        <SharedItemsGridSkeleton />
      ) : itemsQuery.isError ? (
        <ErrorState
          title="Could not load client info-sharing items"
          error={itemsQuery.error}
          onRetry={() => void itemsQuery.refetch()}
        />
      ) : (
        <>
          {/* Compact 3-tile overview strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === 'pending' ? 'all' : 'pending'))
              }
              className="flex min-h-[72px] items-center gap-3 rounded-md border border-transparent bg-card p-4 text-left shadow-card transition-all duration-150 ease-brand hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border"
            >
              <IconTile tint="amber" size="md">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </IconTile>
              <div>
                <p className="text-stat tabular-nums text-foreground">
                  {summaryCounts.counts.pending}
                </p>
                <p className="text-meta text-muted-foreground">Pending delivery</p>
              </div>
            </button>

            <div className="flex min-h-[72px] items-center gap-3 rounded-md border border-transparent bg-card p-4 shadow-card dark:border-border">
              <IconTile tint="green" size="md">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </IconTile>
              <div>
                <p className="text-stat tabular-nums text-foreground">
                  {summaryCounts.counts.shared + summaryCounts.counts.updated}
                </p>
                <p className="text-meta text-muted-foreground">Shared &amp; updated</p>
              </div>
            </div>

            <div className="flex min-h-[72px] items-center gap-3 rounded-md border border-transparent bg-card p-4 shadow-card dark:border-border">
              <IconTile tint="teal" size="md">
                <Share2 className="h-5 w-5" aria-hidden="true" />
              </IconTile>
              <div>
                <p className="text-stat tabular-nums text-foreground">
                  {summaryCounts.totalEvents}
                </p>
                <p className="text-meta text-muted-foreground">Share events logged</p>
              </div>
            </div>
          </div>

          {/* Dedicated "Pending delivery" lime-active filter chips */}
          <FilterChips
            options={chipOptions}
            value={statusFilter}
            onChange={setStatusFilter}
            activeTone="lime"
            ariaLabel="Filter shared items by delivery status"
          />

          {allItems.length === 0 ? (
            <EmptyState
              icon={Share2}
              iconTint="teal"
              title="No client items tracked yet"
              description="Log samples, proposals, deliverables, or client assets so both founders always know what was sent, which version, and to whom."
              actionLabel="Track first item"
              onAction={() => setCreateModalOpen(true)}
            />
          ) : filteredItems.length === 0 ? (
            <EmptyState
              icon={Search}
              iconTint="neutral"
              title={
                debouncedQuery.trim()
                  ? `No results for "${debouncedQuery.trim()}"`
                  : statusFilter === 'pending'
                    ? 'No items pending delivery'
                    : `No ${
                        statusFilter === 'all'
                          ? ''
                          : `${CLIENT_SHARED_ITEM_STATUS_META[statusFilter].label.toLowerCase()} `
                      }items`
              }
              description={
                statusFilter === 'pending'
                  ? 'All tracked client items have been shared or updated.'
                  : 'Try clearing the client filter, search term, or switching status tabs.'
              }
              actionLabel="Reset filters"
              onAction={clearFilters}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:gap-4">
              {filteredItems.map((item) => (
                <SharedItemCard
                  key={item.id}
                  item={item}
                  onLogShare={setLogShareItem}
                  onViewDetail={(target) => setDetailItemId(target.id)}
                  onEdit={setEditingItem}
                  onWithdraw={setWithdrawingItem}
                  onDelete={setDeletingItem}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Create Item Modal */}
      <SharedItemFormModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        clients={clients}
        defaultClientId={clientFilter !== 'all' ? clientFilter : undefined}
        onSubmit={handleCreateSubmit}
        isSubmitting={createMutation.isPending}
      />

      {/* Edit Item Modal */}
      <SharedItemFormModal
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        clients={clients}
        item={editingItem}
        onSubmit={handleEditSubmit}
        isSubmitting={updateMutation.isPending}
      />

      {/* Log Share Event Modal */}
      <LogShareModal
        open={Boolean(logShareItem)}
        onClose={() => setLogShareItem(null)}
        item={logShareItem}
        clientOption={logShareItem ? (clientOptionById.get(logShareItem.client_id) ?? null) : null}
        onSubmit={handleLogShareSubmit}
        isSubmitting={logShareMutation.isPending}
      />

      {/* Full Share History Detail Modal */}
      <SharedItemDetailModal
        open={Boolean(activeDetailItem)}
        onClose={() => setDetailItemId(null)}
        item={activeDetailItem}
        onLogShare={(target) => setLogShareItem(target)}
        onEdit={(target) => setEditingItem(target)}
        onWithdraw={(target) => setWithdrawingItem(target)}
        onDelete={(target) => setDeletingItem(target)}
      />

      {/* Withdraw ConfirmDialog */}
      <ConfirmDialog
        open={Boolean(withdrawingItem)}
        onClose={() => setWithdrawingItem(null)}
        tone="destructive"
        title={withdrawingItem ? `Withdraw "${withdrawingItem.title}"?` : 'Withdraw item?'}
        description="Marks this item as withdrawn while preserving its complete share event and recipient audit trail."
        confirmLabel="Mark withdrawn"
        isLoading={updateMutation.isPending}
        onConfirm={handleWithdrawConfirm}
      />

      {/* Delete ConfirmDialog */}
      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        tone="destructive"
        title={deletingItem ? `Delete "${deletingItem.title}"?` : 'Delete item?'}
        description="Permanently removes this tracked item along with its share events and recipient logs."
        confirmLabel="Delete item"
        isLoading={deleteMutation.isPending}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
