import * as React from 'react';
import {
  CheckCircle2,
  Inbox,
  Plus,
  Search,
  X,
} from 'lucide-react';

import {
  CardListSkeleton,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  SearchInput,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import type { InboxFilterChip } from '@/schemas/inbox.schema';
import type { InboxItemRow } from '@/services/inbox.service';
import {
  useConvertInboxToResource,
  useConvertInboxToTask,
  useCreateInboxItem,
  useDeleteInboxItem,
  useInboxWorkspace,
  useUpdateInboxItem,
} from '@/features/inbox/hooks/use-inbox';
import {
  computeInboxChipCounts,
  enrichInboxWorkspace,
  filterInboxItems,
  type EnrichedInboxItem,
} from '@/features/inbox/utils/inbox-helpers';
import { CaptureInboxSheet } from '@/features/inbox/components/capture-inbox-sheet';
import { ConvertToResourceSheet } from '@/features/inbox/components/convert-to-resource-sheet';
import { ConvertToTaskSheet } from '@/features/inbox/components/convert-to-task-sheet';
import { InboxItemCard } from '@/features/inbox/components/inbox-item-card';

const CIRCULAR_ICON_BTN_CLASS =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card text-foreground shadow-card transition-all duration-150 ease-brand hover:border-border hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border-white/10';

export function InboxPage() {
  const { organization, user } = useSession();
  const organizationId = organization?.id;
  const currentUserId = user?.id ?? null;
  const timeZone = organization?.timezone ?? 'Asia/Kolkata';

  const [activeChip, setActiveChip] = React.useState<InboxFilterChip>('unprocessed');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');

  const [captureOpen, setCaptureOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<InboxItemRow | null>(null);
  const [convertingToTask, setConvertingToTask] = React.useState<InboxItemRow | null>(null);
  const [convertingToResource, setConvertingToResource] = React.useState<InboxItemRow | null>(null);
  const [deletingItem, setDeletingItem] = React.useState<InboxItemRow | null>(null);

  const workspaceQuery = useInboxWorkspace(organizationId);
  const createMutation = useCreateInboxItem(organizationId, currentUserId ?? undefined);
  const updateMutation = useUpdateInboxItem(organizationId);
  const deleteMutation = useDeleteInboxItem(organizationId);
  const convertTaskMutation = useConvertInboxToTask(organizationId, currentUserId ?? undefined);
  const convertResourceMutation = useConvertInboxToResource(
    organizationId,
    currentUserId ?? undefined,
  );

  const enrichedItems = React.useMemo(() => {
    if (!workspaceQuery.data) return [];
    return enrichInboxWorkspace(workspaceQuery.data);
  }, [workspaceQuery.data]);

  const chipCounts = React.useMemo(
    () => computeInboxChipCounts(enrichedItems),
    [enrichedItems],
  );

  const chipOptions: FilterChipOption<InboxFilterChip>[] = React.useMemo(
    () => [
      { value: 'unprocessed', label: 'Unprocessed', count: chipCounts.unprocessed },
      { value: 'pending', label: 'Pending', count: chipCounts.pending },
      { value: 'in_progress', label: 'In progress', count: chipCounts.in_progress },
      { value: 'completed', label: 'Completed', count: chipCounts.completed },
      { value: 'archived', label: 'Archived', count: chipCounts.archived },
      { value: 'all', label: 'All', count: chipCounts.all },
    ],
    [chipCounts],
  );

  const filteredItems = React.useMemo(
    () => filterInboxItems(enrichedItems, activeChip, searchQuery),
    [enrichedItems, activeChip, searchQuery],
  );

  const handleOpenNew = () => {
    setEditingItem(null);
    setCaptureOpen(true);
  };

  const handleOpenEdit = (entry: EnrichedInboxItem) => {
    setEditingItem(entry.item);
    setCaptureOpen(true);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Shared Inbox"
        subtitle="Capture incoming requests and convert them into tracked tasks or resources."
        actions={
          <>
            <button
              type="button"
              aria-label={searchOpen ? 'Close search' : 'Search inbox'}
              aria-expanded={searchOpen}
              onClick={() => {
                setSearchOpen((prev) => {
                  if (prev) setSearchQuery('');
                  return !prev;
                });
              }}
              className={cn(
                CIRCULAR_ICON_BTN_CLASS,
                searchOpen && 'bg-accent text-accent-foreground',
              )}
            >
              {searchOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Search className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <Button
              variant="primary"
              onClick={handleOpenNew}
              className="min-h-[44px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Capture item</span>
              <span className="sm:hidden">Add</span>
            </Button>
          </>
        }
      />

      {searchOpen ? (
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search by title, sender, notes, or source…"
          autoFocus
        />
      ) : null}

      {workspaceQuery.isLoading ? (
        <div className="flex items-center gap-2 overflow-hidden py-1" aria-label="Loading triage filters">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-28 shrink-0 rounded-full" />
          ))}
        </div>
      ) : (
        <FilterChips
          options={chipOptions}
          value={activeChip}
          onChange={setActiveChip}
          ariaLabel="Inbox triage status"
          activeTone="lime"
        />
      )}

      {workspaceQuery.isLoading ? (
        <CardListSkeleton rows={5} />
      ) : workspaceQuery.isError ? (
        <ErrorState
          title="Could not load Shared Inbox"
          error={workspaceQuery.error}
          onRetry={() => void workspaceQuery.refetch()}
        />
      ) : filteredItems.length === 0 ? (
        searchQuery.trim().length > 0 ? (
          <EmptyState
            icon={Search}
            iconTint="neutral"
            title={`No inbox items match “${searchQuery.trim()}”`}
            description="Try a different keyword or switch to All."
            actionLabel="Clear search"
            onAction={() => setSearchQuery('')}
          />
        ) : activeChip === 'unprocessed' ? (
          <EmptyState
            icon={CheckCircle2}
            iconTint="green"
            title="Inbox zero — all caught up"
            description="No unprocessed requests waiting for triage. Capture new client messages or follow-ups anytime."
            actionLabel="Capture item"
            onAction={handleOpenNew}
          />
        ) : (
          <EmptyState
            icon={Inbox}
            iconTint="teal"
            title={`No ${activeChip.replace(/_/g, ' ')} items`}
            description="Switch triage tabs or capture a new incoming request."
            actionLabel="Capture item"
            onAction={handleOpenNew}
          />
        )
      ) : (
        <div className="max-w-4xl space-y-3">
          {filteredItems.map((entry) => (
            <InboxItemCard
              key={entry.item.id}
              entry={entry}
              timeZone={timeZone}
              isUpdating={updateMutation.isPending}
              onStatusChange={(itemId, nextStatus) =>
                updateMutation.mutate({
                  itemId,
                  input: { status: nextStatus },
                  silentSuccess: true,
                })
              }
              onConvertToTask={(e) => setConvertingToTask(e.item)}
              onConvertToResource={(e) => setConvertingToResource(e.item)}
              onEdit={handleOpenEdit}
              onDelete={(e) => setDeletingItem(e.item)}
            />
          ))}
        </div>
      )}

      {/* Capture / Edit Sheet */}
      <CaptureInboxSheet
        open={captureOpen}
        onClose={() => {
          setCaptureOpen(false);
          setEditingItem(null);
        }}
        editingItem={editingItem}
        founders={workspaceQuery.data?.founders ?? []}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onCreate={async (input) => {
          await createMutation.mutateAsync(input);
        }}
        onUpdate={async (itemId, input) => {
          await updateMutation.mutateAsync({ itemId, input });
        }}
      />

      {/* Convert to Task Modal */}
      <ConvertToTaskSheet
        open={Boolean(convertingToTask)}
        onClose={() => setConvertingToTask(null)}
        item={convertingToTask}
        currentUserId={currentUserId}
        founders={workspaceQuery.data?.founders ?? []}
        isSubmitting={convertTaskMutation.isPending}
        onConvert={async (input) => {
          await convertTaskMutation.mutateAsync(input);
        }}
      />

      {/* Convert to Saved Resource Modal */}
      <ConvertToResourceSheet
        open={Boolean(convertingToResource)}
        onClose={() => setConvertingToResource(null)}
        item={convertingToResource}
        categories={workspaceQuery.data?.resourceCategories ?? []}
        isSubmitting={convertResourceMutation.isPending}
        onConvert={async (input) => {
          await convertResourceMutation.mutateAsync(input);
        }}
      />

      {/* Confirmed Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={async () => {
          if (!deletingItem) return;
          await deleteMutation.mutateAsync(deletingItem.id);
          setDeletingItem(null);
        }}
        title="Delete inbox item?"
        description="This permanently removes the inbox entry. If you want to keep history, choose Archive instead."
        confirmLabel="Delete item"
        tone="destructive"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

export default InboxPage;
