import * as React from 'react';
import { Plus, Search, Users } from 'lucide-react';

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
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { normalizeSupabaseError } from '@/lib/api';
import type { CreateClientPayload } from '@/schemas/clients.schema';
import { CLIENT_STATUS_META, type ClientStatus } from '@/schemas/enums';
import type { ClientListItem } from '@/services/clients.service';
import { ClientCard } from '@/features/clients/components/client-card';
import { ClientFormModal } from '@/features/clients/components/client-form-modal';
import { ClientStatusModal } from '@/features/clients/components/client-status-modal';
import {
  useChangeClientStatus,
  useClientsList,
  useCreateClient,
  useSoftDeleteClient,
  useUpdateClient,
} from '@/features/clients/hooks/use-clients';

type ClientFilterValue = 'all' | ClientStatus;

const FILTER_ORDER: readonly ClientStatus[] = [
  'active',
  'prospect',
  'paused',
  'completed',
  'lost',
];

function ClientCardsGridSkeleton() {
  return (
    <div role="status" aria-label="Loading clients" className="space-y-4">
      {/* Status chip row skeleton */}
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, idx) => (
          <Skeleton key={idx} className="h-11 w-24 shrink-0 rounded-full" />
        ))}
      </div>

      {/* Card grid skeleton matching ClientCard geometry */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="rounded-md bg-card p-4 shadow-card sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 shrink-0 rounded-sm" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <div className="mt-4 space-y-2">
              <div className="flex justify-between">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3.5">
              {Array.from({ length: 4 }).map((__, bIdx) => (
                <Skeleton key={bIdx} className="h-11 w-11 rounded-full" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Clients CRM Directory (`/clients`) — calibrated against Reference Screen 3
 * and `docs/design/pages/clients.md`.
 */
export function ClientsPage() {
  const { organization, user } = useSession();
  const toast = useToast();
  const orgId = organization?.id;
  const userId = user?.id;

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [searchText, setSearchText] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<ClientFilterValue>('all');

  const [addModalOpen, setAddModalOpen] = React.useState(false);
  const [editingClient, setEditingClient] = React.useState<ClientListItem | null>(null);
  const [statusClient, setStatusClient] = React.useState<ClientListItem | null>(null);
  const [deletingClient, setDeletingClient] = React.useState<ClientListItem | null>(null);

  const clientsQuery = useClientsList(orgId);
  const createMutation = useCreateClient(orgId, userId);
  const updateMutation = useUpdateClient(orgId, editingClient?.id, userId);
  const statusMutation = useChangeClientStatus(orgId, userId);
  const deleteMutation = useSoftDeleteClient(orgId);

  const allClients = clientsQuery.data ?? [];

  // Counts per lifecycle status for inline FilterChips badges
  const chipOptions = React.useMemo<FilterChipOption<ClientFilterValue>[]>(() => {
    const counts: Record<ClientStatus, number> = {
      active: 0,
      prospect: 0,
      paused: 0,
      completed: 0,
      lost: 0,
    };
    for (const c of allClients) {
      if (c.status in counts) {
        counts[c.status as ClientStatus] += 1;
      }
    }

    return [
      { value: 'all', label: 'All', count: allClients.length },
      ...FILTER_ORDER.map((status) => ({
        value: status,
        label: CLIENT_STATUS_META[status].label,
        count: counts[status],
      })),
    ];
  }, [allClients]);

  // Filtered client list (by status chip + debounced search)
  const filteredClients = React.useMemo(() => {
    const query = debouncedQuery.trim().toLowerCase();
    return allClients.filter((client) => {
      if (statusFilter !== 'all' && client.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      const haystacks = [
        client.name,
        client.company_name,
        client.email,
        client.phone,
        client.industry,
        client.source,
      ];
      return haystacks.some((field) => field?.toLowerCase().includes(query));
    });
  }, [allClients, statusFilter, debouncedQuery]);

  const handleCreateSubmit = async (values: CreateClientPayload) => {
    try {
      const created = await createMutation.mutateAsync(values);
      setAddModalOpen(false);
      toast.success(`Added ${created.name}`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleEditSubmit = async (values: CreateClientPayload) => {
    if (!editingClient) return;
    try {
      const updated = await updateMutation.mutateAsync({
        input: values,
        previousStatus: editingClient.status as ClientStatus,
      });
      setEditingClient(null);
      toast.success(`Updated ${updated.name}`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleStatusSubmit = async (payload: { new_status: ClientStatus; notes: string | null }) => {
    if (!statusClient) return;
    try {
      await statusMutation.mutateAsync({
        clientId: statusClient.id,
        input: {
          old_status: statusClient.status as ClientStatus,
          new_status: payload.new_status,
          notes: payload.notes,
        },
      });
      toast.success(
        `${statusClient.name} moved to ${CLIENT_STATUS_META[payload.new_status].label}`,
      );
      setStatusClient(null);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingClient) return;
    try {
      const name = deletingClient.name;
      await deleteMutation.mutateAsync(deletingClient.id);
      setDeletingClient(null);
      toast.success(`Deleted ${name}`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const focusSearch = () => {
    searchInputRef.current?.focus();
    searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const clearFilters = () => {
    setStatusFilter('all');
    setSearchText('');
    setDebouncedQuery('');
  };

  const headerIconBtn =
    'inline-flex h-11 w-11 items-center justify-center rounded-full bg-card text-foreground shadow-card transition-all duration-150 ease-brand hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border dark:border-border';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Screen 3 Header: Title + subtitle left, circular Search & + buttons right */}
      <PageHeader
        title="Clients"
        subtitle="Manage clients, projects, and communication."
        actions={
          <>
            <button
              type="button"
              onClick={focusSearch}
              aria-label="Search clients"
              className={headerIconBtn}
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              aria-label="Add client"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-card transition-all duration-150 ease-brand hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto sm:gap-1.5 sm:px-4"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span className="hidden text-[14px] font-semibold sm:inline">Add client</span>
            </button>
          </>
        }
      />

      {/* Debounced SearchInput */}
      <SearchInput
        ref={searchInputRef}
        value={searchText}
        onChange={setSearchText}
        onDebouncedChange={setDebouncedQuery}
        debounceMs={250}
        placeholder="Search by name, company, email, or industry…"
        aria-label="Search clients"
      />

      {/* Body states */}
      {clientsQuery.isLoading || !orgId ? (
        <ClientCardsGridSkeleton />
      ) : clientsQuery.isError ? (
        <ErrorState
          title="Could not load clients"
          error={clientsQuery.error}
          onRetry={() => void clientsQuery.refetch()}
        />
      ) : (
        <>
          {/* Lime-active status pipeline chips */}
          <FilterChips
            options={chipOptions}
            value={statusFilter}
            onChange={setStatusFilter}
            activeTone="lime"
            ariaLabel="Filter clients by status"
          />

          {allClients.length === 0 ? (
            <EmptyState
              icon={Users}
              iconTint="teal"
              title="No clients yet"
              description="Add your first prospect or active client to track projects, rates, notes, and invoices."
              actionLabel="Add client"
              onAction={() => setAddModalOpen(true)}
            />
          ) : filteredClients.length === 0 ? (
            <EmptyState
              icon={Search}
              iconTint="neutral"
              title={
                debouncedQuery.trim()
                  ? `No results for "${debouncedQuery.trim()}"`
                  : `No ${
                      statusFilter === 'all'
                        ? ''
                        : `${CLIENT_STATUS_META[statusFilter].label.toLowerCase()} `
                    }clients`
              }
              description="Try adjusting your search term or switching status filters."
              actionLabel="Show all clients"
              onAction={clearFilters}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
              {filteredClients.map((client) => (
                <ClientCard
                  key={client.id}
                  client={client}
                  onEdit={setEditingClient}
                  onChangeStatus={setStatusClient}
                  onDelete={setDeletingClient}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Add Client ModalSheet */}
      <ClientFormModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleCreateSubmit}
        isSubmitting={createMutation.isPending}
      />

      {/* Edit Client ModalSheet */}
      <ClientFormModal
        open={Boolean(editingClient)}
        onClose={() => setEditingClient(null)}
        client={editingClient}
        onSubmit={handleEditSubmit}
        isSubmitting={updateMutation.isPending}
      />

      {/* Status Change ModalSheet */}
      {statusClient ? (
        <ClientStatusModal
          open
          onClose={() => setStatusClient(null)}
          clientName={statusClient.name}
          currentStatus={statusClient.status as ClientStatus}
          onSubmit={handleStatusSubmit}
          isSubmitting={statusMutation.isPending}
        />
      ) : null}

      {/* Soft Delete ConfirmDialog */}
      <ConfirmDialog
        open={Boolean(deletingClient)}
        onClose={() => setDeletingClient(null)}
        tone="destructive"
        title={deletingClient ? `Delete ${deletingClient.name}?` : 'Delete client?'}
        description="This hides the client from all CRM lists. Linked projects, invoices, and payment history stay safely preserved."
        confirmLabel="Delete client"
        isLoading={deleteMutation.isPending}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
