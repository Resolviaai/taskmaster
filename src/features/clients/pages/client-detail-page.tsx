import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  FolderKanban,
  Mail,
  Pencil,
  Phone,
  Trash2,
  UserX,
} from 'lucide-react';

import {
  ConfirmDialog,
  DetailSkeleton,
  EmptyState,
  ErrorState,
  Money,
  PageHeader,
  StatusBadge,
  useToast,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useSession } from '@/hooks/use-session';
import { normalizeSupabaseError } from '@/lib/api';
import type {
  CreateClientContactPayload,
  CreateClientPayload,
  CreateClientRatePayload,
} from '@/schemas/clients.schema';
import { CLIENT_STATUS_META, type ClientStatus } from '@/schemas/enums';
import { cn } from '@/lib/utils';
import {
  CLIENT_DETAIL_TABS,
  ClientContactsTab,
  ClientInvoicesPaymentsTab,
  ClientNotesTab,
  ClientOverviewTab,
  ClientProjectsTab,
  ClientRatesTab,
  ClientSharingTab,
  ClientStatusHistoryTab,
  type ClientDetailTabId,
} from '@/features/clients/components/client-detail-tabs';
import { ClientFormModal } from '@/features/clients/components/client-form-modal';
import { ClientMonogram } from '@/features/clients/components/client-monogram';
import { ClientStatusModal } from '@/features/clients/components/client-status-modal';
import {
  useChangeClientStatus,
  useClientDetail,
  useClientHubData,
  useCreateClientContact,
  useCreateClientNote,
  useCreateClientRate,
  useDeleteClientContact,
  useSetPrimaryClientContact,
  useSoftDeleteClient,
  useUpdateClient,
} from '@/features/clients/hooks/use-clients';
import { formatClientSubtitle } from '@/features/clients/utils';

const VALID_TABS = new Set<string>(CLIENT_DETAIL_TABS.map((t) => t.id));

function resolveTab(raw: string | null): ClientDetailTabId {
  if (raw && VALID_TABS.has(raw)) return raw as ClientDetailTabId;
  return 'overview';
}

/**
 * Client 360° Detail Hub (`/clients/:id`):
 * - Cleanly handles deleted / missing clients ("This client is deleted" + Back button)
 * - Two-pane desktop (summary rail left + tabbed hub right), stacked on mobile
 * - Tabs: Overview · Contacts · Projects · Invoices & Payments · Rates · Notes · Sharing Tracker · Status History
 */
export function ClientDetailPage() {
  const { id: clientId } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { organization, user } = useSession();

  const orgId = organization?.id;
  const userId = user?.id;

  const activeTab = resolveTab(searchParams.get('tab'));
  const setActiveTab = (nextTab: ClientDetailTabId) => {
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const [editModalOpen, setEditModalOpen] = React.useState(false);
  const [statusModalOpen, setStatusModalOpen] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);

  const clientQuery = useClientDetail(orgId, clientId);
  const foundClient =
    clientQuery.data?.status === 'found' ? clientQuery.data.client : null;

  const hubQuery = useClientHubData(orgId, clientId, Boolean(foundClient));

  const updateMutation = useUpdateClient(orgId, clientId, userId);
  const statusMutation = useChangeClientStatus(orgId, userId);
  const deleteMutation = useSoftDeleteClient(orgId);
  const addContactMutation = useCreateClientContact(orgId, clientId);
  const setPrimaryMutation = useSetPrimaryClientContact(orgId, clientId);
  const deleteContactMutation = useDeleteClientContact(orgId, clientId);
  const addNoteMutation = useCreateClientNote(orgId, clientId, userId);
  const addRateMutation = useCreateClientRate(orgId, clientId);

  if (clientQuery.isLoading || !orgId) {
    return (
      <div className="space-y-4">
        <PageHeader title="Client" backTo="/clients" backLabel="Back to clients" />
        <DetailSkeleton />
      </div>
    );
  }

  if (clientQuery.isError) {
    return (
      <div className="space-y-4">
        <PageHeader title="Client" backTo="/clients" backLabel="Back to clients" />
        <ErrorState
          title="Could not load client"
          error={clientQuery.error}
          onRetry={() => void clientQuery.refetch()}
        />
      </div>
    );
  }

  if (clientQuery.data?.status === 'deleted') {
    return (
      <div className="space-y-4">
        <PageHeader title="Clients" backTo="/clients" backLabel="Back to clients" />
        <EmptyState
          icon={UserX}
          iconTint="neutral"
          title="This client is deleted"
          description={`${clientQuery.data.clientName} was removed from active CRM lists. Their historical projects, invoices, and payments remain intact in their respective modules.`}
          actionLabel="Back to clients"
          onAction={() => navigate('/clients')}
        />
      </div>
    );
  }

  if (!foundClient) {
    return (
      <div className="space-y-4">
        <PageHeader title="Clients" backTo="/clients" backLabel="Back to clients" />
        <EmptyState
          icon={UserX}
          iconTint="neutral"
          title="Client not found"
          description="This client link doesn't match an active record in your workspace."
          actionLabel="Back to clients"
          onAction={() => navigate('/clients')}
        />
      </div>
    );
  }

  const client = foundClient;
  const hub = hubQuery.data;

  const handleEditSubmit = async (values: CreateClientPayload) => {
    try {
      await updateMutation.mutateAsync({
        input: values,
        previousStatus: client.status as ClientStatus,
      });
      setEditModalOpen(false);
      toast.success('Client details updated');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleStatusSubmit = async (payload: { new_status: ClientStatus; notes: string | null }) => {
    try {
      await statusMutation.mutateAsync({
        clientId: client.id,
        input: {
          old_status: client.status as ClientStatus,
          new_status: payload.new_status,
          notes: payload.notes,
        },
      });
      setStatusModalOpen(false);
      toast.success(`Status updated to ${CLIENT_STATUS_META[payload.new_status].label}`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleDeleteConfirm = async () => {
    try {
      await deleteMutation.mutateAsync(client.id);
      toast.success(`Deleted ${client.name}`);
      navigate('/clients', { replace: true });
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleAddContact = async (values: CreateClientContactPayload) => {
    try {
      await addContactMutation.mutateAsync(values);
      toast.success(`Added ${values.name}`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
      throw err;
    }
  };

  const handleSetPrimaryContact = async (contactId: string) => {
    try {
      await setPrimaryMutation.mutateAsync(contactId);
      toast.success('Primary contact updated');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleDeleteContact = async (contactId: string) => {
    try {
      await deleteContactMutation.mutateAsync(contactId);
      toast.success('Contact removed');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleAddNote = async (content: string) => {
    try {
      await addNoteMutation.mutateAsync({ content });
      toast.success('Note added');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
      throw err;
    }
  };

  const handleAddRate = async (values: CreateClientRatePayload) => {
    try {
      await addRateMutation.mutateAsync(values);
      toast.success(`Added rate for ${values.service_name}`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
      throw err;
    }
  };

  const tabCountFor = (tabId: ClientDetailTabId): number | undefined => {
    if (!hub) return undefined;
    switch (tabId) {
      case 'contacts':
        return hub.contacts.length;
      case 'projects':
        return hub.projects.length;
      case 'invoices':
        return hub.invoices.length;
      case 'rates':
        return hub.rates.length;
      case 'notes':
        return hub.notes.length;
      case 'sharing':
        return hub.sharedItems.length;
      case 'history':
        return hub.statusHistory.length;
      default:
        return undefined;
    }
  };

  const activeProjectsCount = hub
    ? hub.projects.filter((p) => p.status === 'active').length
    : 0;

  return (
    <div className="space-y-5">
      {/* Detail Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('/clients')}
            aria-label="Back to clients"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-card transition-all duration-150 ease-brand hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border dark:border-border"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <ClientMonogram name={client.name} companyName={client.company_name} size="md" />

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-h1 tracking-tight text-foreground">{client.name}</h1>
              <StatusBadge domain="client" status={client.status} />
            </div>
            <p className="mt-0.5 truncate text-meta text-muted-foreground">
              {formatClientSubtitle(client)}
            </p>
          </div>
        </div>

        {/* Header actions: Change status, Edit, Soft Delete */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="tinted"
            size="sm"
            onClick={() => setStatusModalOpen(true)}
            className="min-h-[44px]"
          >
            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
            <span>Change status</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditModalOpen(true)}
            className="min-h-[44px]"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Edit</span>
          </Button>
          <Button
            variant="secondary"
            size="iconLg"
            onClick={() => setDeleteDialogOpen(true)}
            aria-label={`Delete ${client.name}`}
            title="Delete client"
            className="text-red-600 hover:bg-pill-danger/60 dark:text-pill-danger-text"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Two-pane desktop / stacked mobile */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start">
        {/* Left rail: Quick outreach + key commercial summary */}
        <aside className="space-y-4">
          <Card className="space-y-4">
            {/* Quick Call / Email buttons (≥44px, disabled at 50% if missing) */}
            <div className="grid grid-cols-2 gap-2.5">
              {client.phone ? (
                <a
                  href={`tel:${client.phone}`}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-secondary px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  <span>Call</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="No phone number on file"
                  className="inline-flex min-h-[44px] cursor-not-allowed items-center justify-center gap-2 rounded-full bg-secondary px-4 text-[13px] font-semibold text-muted-foreground opacity-50"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  <span>Call</span>
                </button>
              )}

              {client.email ? (
                <a
                  href={`mailto:${client.email}`}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-secondary px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>Email</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="No email on file"
                  className="inline-flex min-h-[44px] cursor-not-allowed items-center justify-center gap-2 rounded-full bg-secondary px-4 text-[13px] font-semibold text-muted-foreground opacity-50"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>Email</span>
                </button>
              )}
            </div>

            {/* Commercial snapshot */}
            <div className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between text-[13px]">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <FolderKanban className="h-4 w-4" aria-hidden="true" />
                  Active projects
                </span>
                <span className="font-bold tabular-nums text-foreground">
                  {hub ? activeProjectsCount : '—'}
                </span>
              </div>

              <div>
                <p className="text-[12px] font-semibold text-muted-foreground">
                  Outstanding (invoiced)
                </p>
                {hub ? (
                  hub.financials.outstandingByCurrency.length === 0 ? (
                    <p className="mt-0.5 text-[14px] font-semibold text-foreground">
                      No open invoices
                    </p>
                  ) : (
                    <div className="mt-1 space-y-1">
                      {hub.financials.outstandingByCurrency.map((item) => (
                        <div
                          key={item.currency}
                          className="flex items-baseline justify-between gap-2"
                        >
                          <span className="text-[12px] text-faint">{item.currency}</span>
                          <Money
                            amount={item.outstandingAmount}
                            currency={item.currency}
                            decimals={2}
                            alignRight
                            className="text-[15px] font-bold text-foreground"
                          />
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <p className="mt-0.5 text-meta text-faint">Loading…</p>
                )}
              </div>

              {client.payment_terms ? (
                <div className="border-t border-border pt-3">
                  <p className="text-[12px] font-medium text-muted-foreground">Payment terms</p>
                  <p className="mt-0.5 text-[13px] font-medium text-foreground">
                    {client.payment_terms}
                  </p>
                </div>
              ) : null}
            </div>
          </Card>
        </aside>

        {/* Right pane: Tabbed Hub */}
        <section className="min-w-0 space-y-4">
          {/* Scrollable on mobile, wrapped on desktop (≥44px touch targets) */}
          <div
            role="tablist"
            aria-label="Client sections"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:overflow-visible"
          >
            {CLIENT_DETAIL_TABS.map((tab) => {
              const isSelected = activeTab === tab.id;
              const count = tabCountFor(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-4 text-[13px] font-semibold transition-colors duration-150 ease-brand',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    isSelected
                      ? 'bg-lime-300 text-green-900 shadow-card dark:bg-lime-300/20 dark:text-lime-300'
                      : 'bg-secondary text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{tab.label}</span>
                  {typeof count === 'number' ? (
                    <span className="ml-1 tabular-nums opacity-80">({count})</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Tab panels */}
          {activeTab === 'overview' ? (
            <ClientOverviewTab client={client} onEdit={() => setEditModalOpen(true)} />
          ) : hubQuery.isLoading ? (
            <DetailSkeleton />
          ) : hubQuery.isError ? (
            <ErrorState
              title="Could not load client activity"
              error={hubQuery.error}
              onRetry={() => void hubQuery.refetch()}
            />
          ) : !hub ? null : activeTab === 'contacts' ? (
            <ClientContactsTab
              contacts={hub.contacts}
              onAddContact={handleAddContact}
              onSetPrimary={handleSetPrimaryContact}
              onDeleteContact={handleDeleteContact}
              isAdding={addContactMutation.isPending}
              isMutating={setPrimaryMutation.isPending || deleteContactMutation.isPending}
            />
          ) : activeTab === 'projects' ? (
            <ClientProjectsTab projects={hub.projects} clientId={client.id} />
          ) : activeTab === 'invoices' ? (
            <ClientInvoicesPaymentsTab
              invoices={hub.invoices}
              allocatedPayments={hub.allocatedPayments}
              financials={hub.financials}
            />
          ) : activeTab === 'rates' ? (
            <ClientRatesTab
              rates={hub.rates}
              onAddRate={handleAddRate}
              isAdding={addRateMutation.isPending}
            />
          ) : activeTab === 'notes' ? (
            <ClientNotesTab
              notes={hub.notes}
              onAddNote={handleAddNote}
              isAdding={addNoteMutation.isPending}
            />
          ) : activeTab === 'sharing' ? (
            <ClientSharingTab sharedItems={hub.sharedItems} />
          ) : (
            <ClientStatusHistoryTab statusHistory={hub.statusHistory} />
          )}
        </section>
      </div>

      {/* Edit modal */}
      <ClientFormModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        client={client}
        onSubmit={handleEditSubmit}
        isSubmitting={updateMutation.isPending}
      />

      {/* Status transition modal */}
      <ClientStatusModal
        open={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        clientName={client.name}
        currentStatus={client.status as ClientStatus}
        onSubmit={handleStatusSubmit}
        isSubmitting={statusMutation.isPending}
      />

      {/* Soft delete confirm dialog */}
      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        tone="destructive"
        title={`Delete ${client.name}?`}
        description="This hides the client from all CRM lists. Linked projects, invoices, and payment records stay safely preserved."
        confirmLabel="Delete client"
        isLoading={deleteMutation.isPending}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
