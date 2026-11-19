import * as React from 'react';
import { Building2, ChevronDown, FolderKanban, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

import {
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  SearchInput,
  useToast,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import { useSession } from '@/hooks/use-session';
import type { CreateProjectInput, ProjectStatus } from '@/schemas/projects.schema';
import type { FounderProfile } from '@/services/projects.service';
import { ProjectCard } from '../components/project-card';
import { ProjectFormModal } from '../components/project-form-modal';
import {
  useCreateProject,
  useProjectClients,
  useProjectFounders,
  useProjectsList,
} from '../hooks/use-projects';

type StatusFilterValue = 'all' | ProjectStatus;

const STATUS_FILTER_ORDER: ReadonlyArray<{ value: StatusFilterValue; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'planning', label: 'Planning' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const PRIORITY_SORT_RANK: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function ProjectsGridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading projects"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-1 items-center gap-3">
              <Skeleton className="h-11 w-11 shrink-0 rounded-sm" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          <div className="mt-4 space-y-2">
            <div className="flex justify-between">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3">
            <div className="flex items-center gap-2">
              <Skeleton className="h-6 w-16 rounded-full" />
              <Skeleton className="h-4 w-24" />
            </div>
            <Skeleton className="h-7 w-7 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Projects Directory (`/projects`) — Epic 1D User Story P-01.
 * Reference-matched header, search, lime-active status chips, client filter,
 * responsive 1/2/3-col card grid, and AddProjectModal.
 */
export function ProjectsPage() {
  const { organization, user } = useSession();
  const orgId = organization?.id;
  const userId = user?.id;
  const toast = useToast();
  const { todayKey, timeZone } = useDashboardDay(organization?.timezone);

  const [searchParams, setSearchParams] = useSearchParams();
  const initialClientParam = searchParams.get('client') ?? 'all';

  const [statusFilter, setStatusFilter] = React.useState<StatusFilterValue>('all');
  const [clientFilter, setClientFilter] = React.useState<string>(initialClientParam);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [addModalOpen, setAddModalOpen] = React.useState(
    () => searchParams.get('new') === '1',
  );

  // Clear one-shot `?new=1` parameter once consumed.
  React.useEffect(() => {
    if (searchParams.get('new') === '1') {
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const projectsQuery = useProjectsList(orgId);
  const clientsQuery = useProjectClients(orgId);
  const foundersQuery = useProjectFounders(orgId);
  const createProjectMutation = useCreateProject(orgId, userId);

  const allProjects = projectsQuery.data ?? [];
  const clients = clientsQuery.data ?? [];
  const founders = foundersQuery.data ?? [];

  const foundersById = React.useMemo(() => {
    const map = new Map<string, FounderProfile>();
    for (const founder of founders) {
      map.set(founder.id, founder);
    }
    return map;
  }, [founders]);

  // Apply client + search filters first so status chip counts reflect current scope.
  const scopeFilteredProjects = React.useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return allProjects.filter((project) => {
      if (clientFilter === 'internal') {
        if (project.client_id !== null) return false;
      } else if (clientFilter !== 'all') {
        if (project.client_id !== clientFilter) return false;
      }

      if (normalizedSearch.length > 0) {
        const haystack = [
          project.name,
          project.description ?? '',
          project.client?.name ?? '',
          project.client?.company_name ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedSearch)) return false;
      }

      return true;
    });
  }, [allProjects, clientFilter, searchQuery]);

  const statusCounts = React.useMemo(() => {
    const counts: Record<StatusFilterValue, number> = {
      all: scopeFilteredProjects.length,
      active: 0,
      planning: 0,
      on_hold: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const p of scopeFilteredProjects) {
      if (p.status in counts) {
        counts[p.status as ProjectStatus] += 1;
      }
    }
    return counts;
  }, [scopeFilteredProjects]);

  const chipOptions: FilterChipOption<StatusFilterValue>[] = React.useMemo(
    () =>
      STATUS_FILTER_ORDER.map((item) => ({
        value: item.value,
        label: item.label,
        count: statusCounts[item.value],
      })),
    [statusCounts],
  );

  const visibleProjects = React.useMemo(() => {
    const filtered =
      statusFilter === 'all'
        ? scopeFilteredProjects
        : scopeFilteredProjects.filter((p) => p.status === statusFilter);

    return [...filtered].sort((a, b) => {
      // Active & planning float ahead of completed/cancelled when viewing All.
      if (statusFilter === 'all') {
        const doneA = a.status === 'completed' || a.status === 'cancelled' ? 1 : 0;
        const doneB = b.status === 'completed' || b.status === 'cancelled' ? 1 : 0;
        if (doneA !== doneB) return doneA - doneB;
      }
      const rankDiff = (PRIORITY_SORT_RANK[a.priority] ?? 4) - (PRIORITY_SORT_RANK[b.priority] ?? 4);
      if (rankDiff !== 0) return rankDiff;
      if (a.due_date === b.due_date) return a.name.localeCompare(b.name);
      if (a.due_date === null) return 1;
      if (b.due_date === null) return -1;
      return a.due_date < b.due_date ? -1 : 1;
    });
  }, [scopeFilteredProjects, statusFilter]);

  const hasActiveFilters =
    statusFilter !== 'all' || clientFilter !== 'all' || searchQuery.trim().length > 0;

  const handleCreateProject = async (values: CreateProjectInput) => {
    await createProjectMutation.mutateAsync(values);
    toast.success(`Created project "${values.name.trim()}"`);
  };

  if (!orgId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Projects"
          subtitle="Client engagements, deliverables, and deadlines."
        />
        <ProjectsGridSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Projects"
        subtitle="Client engagements, deliverables, and deadlines."
        actions={
          <>
            <Button
              variant="primary"
              onClick={() => setAddModalOpen(true)}
              className="hidden min-h-[44px] sm:inline-flex"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New project</span>
            </Button>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              aria-label="New project"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border/70 bg-card text-foreground shadow-float transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/10 sm:hidden"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        }
      />

      {/* Search + Client Filter Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search projects or clients…"
          aria-label="Search projects"
          containerClassName="flex-1"
        />

        <div className="relative flex shrink-0 items-center sm:w-56">
          <Building2
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-faint"
          />
          <select
            aria-label="Filter by client"
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="h-11 w-full appearance-none rounded-full border border-input bg-secondary/40 pl-10 pr-9 text-[13px] font-medium text-foreground shadow-card transition-colors duration-150 focus:bg-card focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All clients</option>
            <option value="internal">Internal (no client)</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.company_name || client.name}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 h-4 w-4 text-faint"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Lime-active Status Filter Chips */}
      <FilterChips
        options={chipOptions}
        value={statusFilter}
        onChange={setStatusFilter}
        activeTone="lime"
        ariaLabel="Filter projects by status"
      />

      {/* Directory Content */}
      {projectsQuery.isPending ? (
        <ProjectsGridSkeleton />
      ) : projectsQuery.isError ? (
        <ErrorState
          title="Could not load projects"
          error={projectsQuery.error}
          onRetry={() => void projectsQuery.refetch()}
        />
      ) : allProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          iconTint="amber"
          title="No projects yet"
          description="Create your first project to organize deliverables, milestones, and client deadlines."
          actionLabel="New project"
          onAction={() => setAddModalOpen(true)}
        />
      ) : visibleProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          iconTint="neutral"
          title="No matching projects"
          description="Try clearing your search or switching the status or client filter."
          actionLabel={hasActiveFilters ? 'Clear filters' : undefined}
          onAction={
            hasActiveFilters
              ? () => {
                  setStatusFilter('all');
                  setClientFilter('all');
                  setSearchQuery('');
                }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              foundersById={foundersById}
              todayKey={todayKey}
              timeZone={timeZone}
            />
          ))}
        </div>
      )}

      {/* Add Project Modal */}
      <ProjectFormModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        mode="create"
        clients={clients}
        founders={founders}
        defaultFounderId={userId}
        isSubmitting={createProjectMutation.isPending}
        onSubmit={handleCreateProject}
      />
    </div>
  );
}
