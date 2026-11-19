import * as React from 'react';
import {
  Calendar,
  ChevronRight,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

import {
  CardListSkeleton,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  SearchInput,
  StatusBadge,
  useToast,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import {
  isVaultItemExpired,
  requiresExplicitReveal,
  type CreateVaultItemInput,
  type VaultSensitivity,
} from '@/schemas/vault.schema';
import { VaultDetailSheet } from '../components/vault-detail-sheet';
import { VaultFormModal } from '../components/vault-form-modal';
import { useCreateVaultItem, useVaultItems } from '../hooks/use-vault';

type SensitivityFilter = 'all' | VaultSensitivity | 'expired';

const SENSITIVITY_FILTERS: ReadonlyArray<{ value: SensitivityFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'normal', label: 'Normal' },
  { value: 'confidential', label: 'Confidential' },
  { value: 'restricted', label: 'Restricted' },
  { value: 'expired', label: 'Expired' },
];

/**
 * Important Details Vault (`/vault`) — Epic 3D (User Story VT-01).
 * Sensitivity-gated operational details with mandatory access logging,
 * version snapshots, expiration tracking, and zero-delete immutability.
 */
export function VaultPage() {
  const { organization, user, orgMembers } = useSession();
  const orgId = organization?.id;
  const userId = user?.id;
  const toast = useToast();
  const { timeZone } = useDashboardDay(organization?.timezone);

  const [filter, setFilter] = React.useState<SensitivityFilter>('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedItemId, setSelectedItemId] = React.useState<string | null>(null);

  const itemsQuery = useVaultItems(orgId);
  const createMutation = useCreateVaultItem(orgId, userId);

  const items = itemsQuery.data ?? [];
  const searchLower = searchQuery.trim().toLowerCase();

  const searchFiltered = React.useMemo(() => {
    if (!searchLower) return items;
    return items.filter((item) =>
      [item.title, item.category ?? ''].join(' ').toLowerCase().includes(searchLower),
    );
  }, [items, searchLower]);

  const chipOptions: FilterChipOption<SensitivityFilter>[] = React.useMemo(() => {
    const counts: Record<SensitivityFilter, number> = {
      all: searchFiltered.length,
      normal: 0,
      confidential: 0,
      restricted: 0,
      expired: 0,
    };
    for (const item of searchFiltered) {
      if (item.sensitivity === 'normal') counts.normal += 1;
      else if (item.sensitivity === 'confidential') counts.confidential += 1;
      else if (item.sensitivity === 'restricted') counts.restricted += 1;
      if (isVaultItemExpired(item.expires_at)) counts.expired += 1;
    }
    return SENSITIVITY_FILTERS.map((f) => ({
      value: f.value,
      label: f.label,
      count: counts[f.value],
    }));
  }, [searchFiltered]);

  const visibleItems = React.useMemo(() => {
    if (filter === 'all') return searchFiltered;
    if (filter === 'expired') return searchFiltered.filter((i) => isVaultItemExpired(i.expires_at));
    return searchFiltered.filter((i) => i.sensitivity === filter);
  }, [searchFiltered, filter]);

  const handleCreate = async (values: CreateVaultItemInput) => {
    const created = await createMutation.mutateAsync(values);
    toast.success(`Saved "${created.title}" to Vault (v1)`);
    setSelectedItemId(created.id);
  };

  if (!orgId || !userId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Important Details Vault"
          subtitle="Audited, versioned operational records for both founders."
        />
        <CardListSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Important Details Vault"
        subtitle="Audited, versioned operational records for both founders."
        actions={
          <Button
            variant="primary"
            onClick={() => setCreateOpen(true)}
            className="min-h-[44px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add record</span>
          </Button>
        }
      />

      {/* Security Guardrail Banner */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-md border border-amber-600/25 bg-pill-warn p-4 text-meta text-pill-warn-text"
      >
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="font-medium leading-relaxed">
          Operational details only (GST, bank details, entity IDs). Never store raw passwords or API
          keys as plain notes — use a dedicated secrets manager.
        </p>
      </div>

      {/* Search & Sensitivity Filter Chips */}
      <div className="space-y-3">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search by title or category…"
          aria-label="Search vault records"
        />

        <FilterChips
          options={chipOptions}
          value={filter}
          onChange={setFilter}
          activeTone="lime"
          ariaLabel="Filter vault items by sensitivity"
        />
      </div>

      {/* Vault List */}
      {itemsQuery.isPending ? (
        <CardListSkeleton rows={4} />
      ) : itemsQuery.isError ? (
        <ErrorState
          title="Unable to load Vault"
          error={itemsQuery.error}
          onRetry={() => void itemsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          iconTint="green"
          title="Vault is empty"
          description="Store GSTIN, company PAN, bank details, or entity registrations with full access logging."
          actionLabel="Add first record"
          onAction={() => setCreateOpen(true)}
        />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={Lock}
          iconTint="neutral"
          title="No matching records"
          description="Try clearing your search or switching sensitivity filters."
          actionLabel="Clear filters"
          onAction={() => {
            setFilter('all');
            setSearchQuery('');
          }}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visibleItems.map((item) => {
            const masked = requiresExplicitReveal(item.sensitivity);
            const expired = isVaultItemExpired(item.expires_at);

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setSelectedItemId(item.id)}
                  className={cn(
                    'group flex w-full items-center justify-between gap-3 rounded-md border border-border/70 bg-card p-4 text-left shadow-card transition-all duration-150 ease-brand md:p-5',
                    'hover:-translate-y-0.5 hover:border-border hover:shadow-float active:scale-[0.99] motion-reduce:transform-none',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    'dark:border-white/10 dark:hover:border-white/20',
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    <IconTile
                      tint={
                        item.sensitivity === 'restricted'
                          ? 'red'
                          : item.sensitivity === 'confidential'
                            ? 'amber'
                            : 'green'
                      }
                      size="md"
                    >
                      {masked ? (
                        <Lock className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                      )}
                    </IconTile>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-[15px] font-semibold text-foreground group-hover:text-primary">
                          {item.title}
                        </h2>
                        <StatusBadge domain="vault_sensitivity" status={item.sensitivity} />
                        {expired ? (
                          <span className="inline-flex items-center rounded-full bg-pill-danger px-2.5 py-0.5 text-[11px] font-semibold text-pill-danger-text">
                            Expired
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
                        <span>{item.category ?? 'General'}</span>
                        <span className="font-mono tabular-nums">v{item.versionCount}</span>
                        {masked ? (
                          <span className="font-medium">Click to reveal (audited)</span>
                        ) : null}
                        {item.expires_at ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {expired ? 'Expired' : 'Expires'}{' '}
                              {new Intl.DateTimeFormat('en-IN', {
                                timeZone,
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              }).format(new Date(item.expires_at))}
                            </span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <ChevronRight
                    className="h-5 w-5 shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transform-none"
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <VaultFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        mode="create"
        isSubmitting={createMutation.isPending}
        onSubmit={handleCreate}
      />

      <VaultDetailSheet
        open={selectedItemId !== null}
        onClose={() => setSelectedItemId(null)}
        organizationId={orgId}
        userId={userId}
        itemId={selectedItemId}
        orgMembers={orgMembers}
        timeZone={timeZone}
      />
    </div>
  );
}
