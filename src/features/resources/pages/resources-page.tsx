import * as React from 'react';
import { Bookmark, FolderKanban, Plus, Search } from 'lucide-react';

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
import type { CreateResourcePayload } from '@/schemas/resources.schema';
import { RESOURCE_TYPES, RESOURCE_TYPE_META } from '@/schemas/enums';
import type { ResourceWithRelations } from '@/services/resources.service';
import { ManageTaxonomyModal } from '@/features/resources/components/manage-taxonomy-modal';
import { ResourceCard } from '@/features/resources/components/resource-card';
import { ResourceFormModal } from '@/features/resources/components/resource-form-modal';
import {
  useArchiveResource,
  useCreateResource,
  useCreateResourceCategory,
  useCreateResourceCollection,
  useDeleteResource,
  useDeleteResourceCategory,
  useDeleteResourceCollection,
  useResourcesWorkspace,
  useToggleResourceFavorite,
  useUpdateResource,
} from '@/features/resources/hooks/use-resources';

type ResourceScopeTab = 'all' | 'favorites' | 'archived';

function ResourcesGridSkeleton() {
  return (
    <div role="status" aria-label="Loading saved resources" className="space-y-4">
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-11 w-28 shrink-0 rounded-full" />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="rounded-md bg-card p-4 shadow-card sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Skeleton className="h-10 w-10 shrink-0 rounded-sm" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              <Skeleton className="h-9 w-9 rounded-full" />
            </div>
            <Skeleton className="mt-3 h-10 w-full rounded-sm" />
            <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3">
              <div className="flex gap-2">
                <Skeleton className="h-11 w-24 rounded-full" />
                <Skeleton className="h-11 w-11 rounded-full" />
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
 * Saved Links & Resources (`/resources` — Epic 3A / User Story RS-01):
 * Shared founder library with strict http/https URL validation, categories,
 * collections, optimistic favorite toggles, search, and archive lifecycle.
 */
export function ResourcesPage() {
  const { organization, user } = useSession();
  const toast = useToast();
  const orgId = organization?.id;
  const userId = user?.id;

  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [searchText, setSearchText] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [scopeTab, setScopeTab] = React.useState<ResourceScopeTab>('all');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [collectionFilter, setCollectionFilter] = React.useState<string>('all');
  const [typeFilter, setTypeFilter] = React.useState<string>('all');

  const [addModalOpen, setAddModalOpen] = React.useState(false);
  const [editingResource, setEditingResource] = React.useState<ResourceWithRelations | null>(null);
  const [taxonomyModalOpen, setTaxonomyModalOpen] = React.useState(false);
  const [deletingResource, setDeletingResource] = React.useState<ResourceWithRelations | null>(null);

  const workspaceQuery = useResourcesWorkspace(orgId);
  const createMutation = useCreateResource(orgId, userId);
  const updateMutation = useUpdateResource(orgId);
  const favoriteMutation = useToggleResourceFavorite(orgId);
  const archiveMutation = useArchiveResource(orgId);
  const deleteMutation = useDeleteResource(orgId);
  const createCategoryMutation = useCreateResourceCategory(orgId);
  const deleteCategoryMutation = useDeleteResourceCategory(orgId);
  const createCollectionMutation = useCreateResourceCollection(orgId, userId);
  const deleteCollectionMutation = useDeleteResourceCollection(orgId);

  const allResources = workspaceQuery.data?.resources ?? [];
  const categories = workspaceQuery.data?.categories ?? [];
  const collections = workspaceQuery.data?.collections ?? [];

  const scopeCounts = React.useMemo(() => {
    let active = 0;
    let favorites = 0;
    let archived = 0;
    for (const res of allResources) {
      if (res.archived_at) {
        archived += 1;
      } else {
        active += 1;
        if (res.is_favorite) favorites += 1;
      }
    }
    return { active, favorites, archived };
  }, [allResources]);

  const scopeChipOptions = React.useMemo<FilterChipOption<ResourceScopeTab>[]>(
    () => [
      { value: 'all', label: 'All', count: scopeCounts.active },
      { value: 'favorites', label: 'Favorites', count: scopeCounts.favorites },
      { value: 'archived', label: 'Archived', count: scopeCounts.archived },
    ],
    [scopeCounts],
  );

  const categoryChipOptions = React.useMemo<FilterChipOption<string>[]>(
    () => [
      { value: 'all', label: 'All categories' },
      ...categories.map((cat) => ({
        value: cat.id,
        label: cat.name,
        count: cat.activeResourceCount,
      })),
    ],
    [categories],
  );

  const filteredResources = React.useMemo(() => {
    const query = debouncedQuery.trim().toLowerCase();
    return allResources.filter((res) => {
      const isArchived = Boolean(res.archived_at);
      if (scopeTab === 'archived' && !isArchived) return false;
      if (scopeTab !== 'archived' && isArchived) return false;
      if (scopeTab === 'favorites' && !res.is_favorite) return false;

      if (categoryFilter !== 'all' && !res.categoryIds.includes(categoryFilter)) {
        return false;
      }
      if (collectionFilter !== 'all' && !res.collectionIds.includes(collectionFilter)) {
        return false;
      }
      if (typeFilter !== 'all' && res.resource_type !== typeFilter) {
        return false;
      }

      if (!query) return true;

      const haystacks = [
        res.title,
        res.url,
        res.description,
        res.notes,
        ...res.categories.map((c) => c.name),
        ...res.collections.map((c) => c.name),
      ];
      return haystacks.some((field) => field?.toLowerCase().includes(query));
    });
  }, [allResources, scopeTab, categoryFilter, collectionFilter, typeFilter, debouncedQuery]);

  const handleCreateSubmit = async (values: CreateResourcePayload) => {
    try {
      const created = await createMutation.mutateAsync(values);
      setAddModalOpen(false);
      toast.success(`Saved "${created.title}"`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleEditSubmit = async (values: CreateResourcePayload) => {
    if (!editingResource) return;
    try {
      const updated = await updateMutation.mutateAsync({
        resourceId: editingResource.id,
        input: values,
      });
      setEditingResource(null);
      toast.success(`Updated "${updated.title}"`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleToggleFavorite = (resource: ResourceWithRelations) => {
    const nextFavorite = !resource.is_favorite;
    favoriteMutation.mutate(
      { resourceId: resource.id, isFavorite: nextFavorite },
      {
        onError: (err) => {
          toast.error(normalizeSupabaseError(err).message);
        },
      },
    );
  };

  const handleToggleArchive = async (resource: ResourceWithRelations) => {
    const nextArchived = !resource.archived_at;
    try {
      await archiveMutation.mutateAsync({ resourceId: resource.id, archived: nextArchived });
      toast.success(
        nextArchived ? `Archived "${resource.title}"` : `Restored "${resource.title}"`,
      );
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingResource) return;
    try {
      const title = deletingResource.title;
      await deleteMutation.mutateAsync(deletingResource.id);
      setDeletingResource(null);
      toast.success(`Deleted "${title}"`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleQuickCreateCategory = async (name: string): Promise<string | null> => {
    try {
      const created = await createCategoryMutation.mutateAsync({ name });
      toast.success(`Created category "${created.name}"`);
      return created.id;
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
      return null;
    }
  };

  const handleCreateCategory = async (name: string) => {
    try {
      const created = await createCategoryMutation.mutateAsync({ name });
      toast.success(`Created category "${created.name}"`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await deleteCategoryMutation.mutateAsync(id);
      if (categoryFilter === id) setCategoryFilter('all');
      toast.success('Category deleted');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleCreateCollection = async (name: string, description: string | null) => {
    try {
      const created = await createCollectionMutation.mutateAsync({ name, description });
      toast.success(`Created collection "${created.name}"`);
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const handleDeleteCollection = async (id: string) => {
    try {
      await deleteCollectionMutation.mutateAsync(id);
      if (collectionFilter === id) setCollectionFilter('all');
      toast.success('Collection deleted');
    } catch (err) {
      toast.error(normalizeSupabaseError(err).message);
    }
  };

  const clearFilters = () => {
    setScopeTab('all');
    setCategoryFilter('all');
    setCollectionFilter('all');
    setTypeFilter('all');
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
        title="Saved Links & Resources"
        subtitle="Shared library of references, templates, tools, and research."
        actions={
          <>
            <button
              type="button"
              onClick={focusSearch}
              aria-label="Search resources"
              className={headerIconBtn}
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setTaxonomyModalOpen(true)}
              aria-label="Manage collections and categories"
              title="Collections & categories"
              className={headerIconBtn}
            >
              <FolderKanban className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              aria-label="Save new resource"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-card transition-all duration-150 ease-brand hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto sm:gap-1.5 sm:px-4"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span className="hidden text-[14px] font-semibold sm:inline">Save resource</span>
            </button>
          </>
        }
      />

      {/* Search + Collection & Type filters */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_200px_170px]">
        <SearchInput
          ref={searchInputRef}
          value={searchText}
          onChange={setSearchText}
          onDebouncedChange={setDebouncedQuery}
          debounceMs={250}
          placeholder="Search title, URL, description, or notes…"
          aria-label="Search saved resources"
        />

        <select
          value={collectionFilter}
          onChange={(e) => setCollectionFilter(e.target.value)}
          aria-label="Filter by collection"
          className="h-11 w-full rounded-full border border-input bg-card px-4 text-[13px] font-medium text-foreground shadow-card transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="all">All collections</option>
          {collections.map((col) => (
            <option key={col.id} value={col.id}>
              {col.name} ({col.activeResourceCount})
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by resource type"
          className="h-11 w-full rounded-full border border-input bg-card px-4 text-[13px] font-medium text-foreground shadow-card transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="all">All types</option>
          {RESOURCE_TYPES.map((type) => (
            <option key={type} value={type}>
              {RESOURCE_TYPE_META[type].label}
            </option>
          ))}
        </select>
      </div>

      {/* Main Content States */}
      {workspaceQuery.isLoading || !orgId ? (
        <ResourcesGridSkeleton />
      ) : workspaceQuery.isError ? (
        <ErrorState
          title="Could not load saved resources"
          error={workspaceQuery.error}
          onRetry={() => void workspaceQuery.refetch()}
        />
      ) : (
        <>
          {/* Primary lime-active filter chips: All · Favorites · Archived */}
          <FilterChips
            options={scopeChipOptions}
            value={scopeTab}
            onChange={setScopeTab}
            activeTone="lime"
            ariaLabel="Filter resources by view"
          />

          {/* Category filter row (shown when categories exist) */}
          {categories.length > 0 ? (
            <FilterChips
              options={categoryChipOptions}
              value={categoryFilter}
              onChange={setCategoryFilter}
              activeTone="accent"
              ariaLabel="Filter resources by category"
            />
          ) : null}

          {allResources.length === 0 ? (
            <EmptyState
              icon={Bookmark}
              iconTint="teal"
              title="No saved resources yet"
              description="Bookmark client references, editing inspiration, templates, and useful tools in one searchable library."
              actionLabel="Save first resource"
              onAction={() => setAddModalOpen(true)}
            />
          ) : filteredResources.length === 0 ? (
            <EmptyState
              icon={Search}
              iconTint="neutral"
              title={
                debouncedQuery.trim()
                  ? `No results for "${debouncedQuery.trim()}"`
                  : scopeTab === 'favorites'
                    ? 'No favorite resources yet'
                    : scopeTab === 'archived'
                      ? 'No archived resources'
                      : 'No matching resources'
              }
              description={
                scopeTab === 'favorites'
                  ? 'Star your most-used links and templates so they stay pinned here.'
                  : 'Try adjusting your search term, category, or collection filter.'
              }
              actionLabel="Show all resources"
              onAction={clearFilters}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
              {filteredResources.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  onToggleFavorite={handleToggleFavorite}
                  onEdit={setEditingResource}
                  onToggleArchive={handleToggleArchive}
                  onDelete={setDeletingResource}
                  onCopySuccess={() => toast.success('Link copied to clipboard')}
                  onCopyError={() => toast.error('Could not copy link')}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Save New Resource Modal */}
      <ResourceFormModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        categories={categories}
        collections={collections}
        onSubmit={handleCreateSubmit}
        onQuickCreateCategory={handleQuickCreateCategory}
        isSubmitting={createMutation.isPending}
      />

      {/* Edit Resource Modal */}
      <ResourceFormModal
        open={Boolean(editingResource)}
        onClose={() => setEditingResource(null)}
        resource={editingResource}
        categories={categories}
        collections={collections}
        onSubmit={handleEditSubmit}
        onQuickCreateCategory={handleQuickCreateCategory}
        isSubmitting={updateMutation.isPending}
      />

      {/* Manage Categories & Collections Modal */}
      <ManageTaxonomyModal
        open={taxonomyModalOpen}
        onClose={() => setTaxonomyModalOpen(false)}
        categories={categories}
        collections={collections}
        onCreateCategory={handleCreateCategory}
        onDeleteCategory={handleDeleteCategory}
        onCreateCollection={handleCreateCollection}
        onDeleteCollection={handleDeleteCollection}
        isMutating={
          createCategoryMutation.isPending ||
          deleteCategoryMutation.isPending ||
          createCollectionMutation.isPending ||
          deleteCollectionMutation.isPending
        }
      />

      {/* Delete Resource ConfirmDialog */}
      <ConfirmDialog
        open={Boolean(deletingResource)}
        onClose={() => setDeletingResource(null)}
        tone="destructive"
        title={deletingResource ? `Delete "${deletingResource.title}"?` : 'Delete resource?'}
        description="Permanently removes this resource from your workspace library. If you might need it later, archive it instead."
        confirmLabel="Delete resource"
        isLoading={deleteMutation.isPending}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
