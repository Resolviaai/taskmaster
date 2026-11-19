import * as React from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Folder,
  Plus,
  SlidersHorizontal,
  Tag,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import {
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
import { Skeleton } from '@/components/ui/skeleton';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import type {
  CreateKnowledgeDocumentInput,
  KnowledgeDocumentStatus,
} from '@/schemas/knowledge.schema';
import { KnowledgeDocModal } from '../components/knowledge-doc-modal';
import { TaxonomyManagerModal } from '../components/taxonomy-manager-modal';
import {
  useCreateKnowledgeDocument,
  useKnowledgeCategories,
  useKnowledgeDocuments,
  useKnowledgeTags,
} from '../hooks/use-knowledge';

type StatusFilter = 'all' | KnowledgeDocumentStatus;

const STATUS_FILTER_ORDER: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
];

function KnowledgeGridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading SOP documents"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="h-10 w-10 rounded-sm" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          <div className="mt-3 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <div className="mt-4 flex gap-2 border-t border-border/70 pt-3">
            <Skeleton className="h-5 w-14 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Knowledge & SOP Library Directory (`/knowledge`) — Epic 3E (User Story KN-01).
 */
export function KnowledgePage() {
  const { organization, user } = useSession();
  const orgId = organization?.id;
  const userId = user?.id;
  const toast = useToast();
  const navigate = useNavigate();
  const { timeZone } = useDashboardDay(organization?.timezone);

  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [tagFilter, setTagFilter] = React.useState<string>('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [createOpen, setCreateOpen] = React.useState(false);
  const [taxonomyOpen, setTaxonomyOpen] = React.useState(false);

  const docsQuery = useKnowledgeDocuments(orgId);
  const categoriesQuery = useKnowledgeCategories(orgId);
  const tagsQuery = useKnowledgeTags(orgId);
  const createMutation = useCreateKnowledgeDocument(orgId, userId);

  const docs = docsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const tags = tagsQuery.data ?? [];

  const searchLower = searchQuery.trim().toLowerCase();

  const scopeFiltered = React.useMemo(() => {
    return docs.filter((doc) => {
      if (categoryFilter === 'uncategorized') {
        if (doc.category_id !== null) return false;
      } else if (categoryFilter !== 'all') {
        if (doc.category_id !== categoryFilter) return false;
      }

      if (tagFilter !== 'all') {
        if (!doc.tags.some((t) => t.id === tagFilter)) return false;
      }

      if (searchLower.length > 0) {
        const haystack = [
          doc.title,
          doc.description ?? '',
          doc.content ?? '',
          doc.categoryName ?? '',
          ...doc.tags.map((t) => t.name),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchLower)) return false;
      }

      return true;
    });
  }, [docs, categoryFilter, tagFilter, searchLower]);

  const chipOptions: FilterChipOption<StatusFilter>[] = React.useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: scopeFiltered.length,
      published: 0,
      draft: 0,
      archived: 0,
    };
    for (const doc of scopeFiltered) {
      if (doc.status in counts) {
        counts[doc.status as KnowledgeDocumentStatus] += 1;
      }
    }
    return STATUS_FILTER_ORDER.map((item) => ({
      value: item.value,
      label: item.label,
      count: counts[item.value],
    }));
  }, [scopeFiltered]);

  const visibleDocs = React.useMemo(() => {
    if (statusFilter === 'all') return scopeFiltered;
    return scopeFiltered.filter((doc) => doc.status === statusFilter);
  }, [scopeFiltered, statusFilter]);

  const handleCreateDoc = async (values: CreateKnowledgeDocumentInput) => {
    const created = await createMutation.mutateAsync(values);
    toast.success(`Created SOP "${created.title}"`);
    navigate(`/knowledge/${created.id}`);
  };

  if (!orgId || !userId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Knowledge & SOPs"
          subtitle="Versioned playbooks, checklists, and operating procedures."
        />
        <KnowledgeGridSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Knowledge & SOPs"
        subtitle="Versioned playbooks, checklists, and operating procedures."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => setTaxonomyOpen(true)}
              aria-label="Manage categories and tags"
              className="min-h-[44px] min-w-[44px] px-3 sm:px-4"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Categories &amp; tags</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => setCreateOpen(true)}
              className="min-h-[44px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New SOP</span>
            </Button>
          </div>
        }
      />

      {/* Search + Category & Tag Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search SOP titles, tags, or content…"
          aria-label="Search SOP documents"
          containerClassName="flex-1"
        />

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex items-center sm:w-48">
            <Folder
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-faint"
            />
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-11 w-full appearance-none rounded-full border border-input bg-secondary/40 pl-10 pr-9 text-[13px] font-medium text-foreground shadow-card transition-colors focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All categories</option>
              <option value="uncategorized">Uncategorized</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 h-4 w-4 text-faint"
            />
          </div>

          <div className="relative flex items-center sm:w-44">
            <Tag
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-faint"
            />
            <select
              aria-label="Filter by tag"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="h-11 w-full appearance-none rounded-full border border-input bg-secondary/40 pl-10 pr-9 text-[13px] font-medium text-foreground shadow-card transition-colors focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All tags</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  #{tag.name}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 h-4 w-4 text-faint"
            />
          </div>
        </div>
      </div>

      {/* Status Filter Chips */}
      <FilterChips
        options={chipOptions}
        value={statusFilter}
        onChange={setStatusFilter}
        activeTone="lime"
        ariaLabel="Filter SOP documents by status"
      />

      {/* Document Cards */}
      {docsQuery.isPending ? (
        <KnowledgeGridSkeleton />
      ) : docsQuery.isError ? (
        <ErrorState
          title="Could not load Knowledge library"
          error={docsQuery.error}
          onRetry={() => void docsQuery.refetch()}
        />
      ) : docs.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          iconTint="green"
          title="No SOP documents yet"
          description="Document your editing workflows, client onboarding checklists, and operating playbooks in Markdown."
          actionLabel="Write first SOP"
          onAction={() => setCreateOpen(true)}
        />
      ) : visibleDocs.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          iconTint="neutral"
          title="No matching SOP documents"
          description="Try clearing your search or switching category, tag, or status filters."
          actionLabel="Clear filters"
          onAction={() => {
            setStatusFilter('all');
            setCategoryFilter('all');
            setTagFilter('all');
            setSearchQuery('');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleDocs.map((doc) => (
            <Link
              key={doc.id}
              to={`/knowledge/${doc.id}`}
              className={cn(
                'group flex flex-col justify-between rounded-md border border-border/70 bg-card p-4 text-card-foreground shadow-card transition-all duration-150 ease-brand md:p-5',
                'hover:-translate-y-0.5 hover:border-border hover:shadow-float active:scale-[0.99] motion-reduce:transform-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                'dark:border-white/10 dark:hover:border-white/20',
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <IconTile tint="green" size="md">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                  </IconTile>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
                      v{doc.latestVersion}
                    </span>
                    <StatusBadge domain="knowledge_document" status={doc.status} />
                  </div>
                </div>

                <h2 className="mt-3 line-clamp-2 text-[15px] font-semibold leading-snug text-foreground group-hover:text-green-800 dark:group-hover:text-green-300">
                  {doc.title}
                </h2>
                <p className="mt-0.5 text-caption font-medium text-muted-foreground">
                  {doc.categoryName ?? 'Uncategorized'}
                </p>

                {doc.description ? (
                  <p className="mt-2 line-clamp-2 text-meta text-muted-foreground">
                    {doc.description}
                  </p>
                ) : null}

                {doc.tags.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {doc.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag.id}
                        className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                      >
                        #{tag.name}
                      </span>
                    ))}
                    {doc.tags.length > 4 ? (
                      <span className="text-[11px] font-medium text-faint">
                        +{doc.tags.length - 4}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 text-caption text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {doc.updated_at
                      ? new Intl.DateTimeFormat('en-IN', {
                          timeZone,
                          month: 'short',
                          day: 'numeric',
                        }).format(new Date(doc.updated_at))
                      : 'Just now'}
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-faint transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transform-none"
                  aria-hidden="true"
                />
              </div>
            </Link>
          ))}
        </div>
      )}

      <KnowledgeDocModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        mode="create"
        categories={categories}
        tags={tags}
        isSubmitting={createMutation.isPending}
        onSubmit={handleCreateDoc}
      />

      <TaxonomyManagerModal
        open={taxonomyOpen}
        onClose={() => setTaxonomyOpen(false)}
        organizationId={orgId}
        organizationName={organization?.name}
        categories={categories}
        tags={tags}
      />
    </div>
  );
}
