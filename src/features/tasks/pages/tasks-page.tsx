import * as React from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Inbox,
  Kanban,
  LayoutList,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';

import {
  CardListSkeleton,
  EmptyState,
  ErrorState,
  FilterChips,
  ModalSheet,
  PageHeader,
  SearchInput,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import type { AiPriorityLevel, TaskPriority, TaskStatus } from '@/schemas/enums';
import {
  taskFilterChipSchema,
  type TaskFilterChip,
  type TaskSortMode,
  type TaskViewMode,
} from '@/schemas/tasks.schema';
import {
  useCreateTask,
  useTasksWorkspace,
  useToggleTaskCompletion,
  useUpdateTask,
} from '@/features/tasks/hooks/use-tasks';
import {
  computeTaskChipCounts,
  enrichWorkspaceTasks,
  filterAndSortTasks,
  getOrgDayBoundaries,
  groupTasksIntoBuckets,
  type EnrichedTask,
} from '@/features/tasks/utils/task-helpers';
import { QuickAddSheet } from '@/features/tasks/components/quick-add-sheet';
import { TaskBoardView } from '@/features/tasks/components/task-board-view';
import { TaskDetailContent } from '@/features/tasks/components/task-detail-content';
import { TaskFilterSheet } from '@/features/tasks/components/task-filter-sheet';
import { TaskRow } from '@/features/tasks/components/task-row';

/* ========================================================================== */
/* Responsive & Network Hooks                                                 */
/* ========================================================================== */

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(query).matches;
  });

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

function useOnlineStatus(): boolean {
  const [online, setOnline] = React.useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );

  React.useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return online;
}

/* ========================================================================== */
/* Helpers                                                                    */
/* ========================================================================== */

function parseFilterParam(raw: string | null): TaskFilterChip | null {
  if (!raw) return null;
  const parsed = taskFilterChipSchema.safeParse(raw.toLowerCase());
  return parsed.success ? parsed.data : null;
}

const CIRCULAR_ICON_BTN_CLASS =
  'relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-card transition-all duration-150 ease-brand hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border dark:border-border';

/* ========================================================================== */
/* Page Component                                                             */
/* ========================================================================== */

export function TasksPage() {
  const { organization, user } = useSession();
  const { id: routeTaskId } = useParams<{ id?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isOnline = useOnlineStatus();
  const isOffline = !isOnline;

  const organizationId = organization?.id;
  const currentUserId = user?.id ?? null;

  // URL-synced chip filter (defaults to 'my' matching Reference Screen 2)
  const initialFilter = parseFilterParam(searchParams.get('filter')) ?? 'my';
  const [activeChip, setActiveChip] = React.useState<TaskFilterChip>(initialFilter);
  const [viewMode, setViewMode] = React.useState<TaskViewMode>('list');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [filterSheetOpen, setFilterSheetOpen] = React.useState(false);
  const [quickAddOpen, setQuickAddOpen] = React.useState(
    () => searchParams.get('quick-add') === '1',
  );
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(
    () => routeTaskId ?? searchParams.get('task'),
  );

  // Secondary filter sheet state
  const [statusFilter, setStatusFilter] = React.useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = React.useState<TaskPriority | 'all'>('all');
  const [aiLevelFilter, setAiLevelFilter] = React.useState<
    AiPriorityLevel | 'escalated' | 'all'
  >('all');
  const [clientFilter, setClientFilter] = React.useState<string | 'all'>('all');
  const [sortMode, setSortMode] = React.useState<TaskSortMode>('ai_priority');

  // Collapsed bucket map (Completed starts collapsed on open views)
  const [collapsedBuckets, setCollapsedBuckets] = React.useState<Record<string, boolean>>({
    completed: true,
  });

  // Sync URL query params into local UI state when navigating from Dashboard / FAB / Sidebar
  const urlQuickAdd = searchParams.get('quick-add');
  const urlFilter = searchParams.get('filter');
  const urlTaskId = searchParams.get('task');

  React.useEffect(() => {
    if (urlQuickAdd === '1') {
      setQuickAddOpen(true);
    }
  }, [urlQuickAdd]);

  React.useEffect(() => {
    const parsed = parseFilterParam(urlFilter);
    if (parsed) {
      setActiveChip(parsed);
    }
  }, [urlFilter]);

  React.useEffect(() => {
    if (routeTaskId) {
      setSelectedTaskId(routeTaskId);
    } else if (urlTaskId) {
      setSelectedTaskId(urlTaskId);
    }
  }, [routeTaskId, urlTaskId]);

  const handleCloseQuickAdd = React.useCallback(() => {
    setQuickAddOpen(false);
    if (searchParams.has('quick-add')) {
      const next = new URLSearchParams(searchParams);
      next.delete('quick-add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleChangeChip = React.useCallback(
    (chip: TaskFilterChip) => {
      setActiveChip(chip);
      const next = new URLSearchParams(searchParams);
      next.set('filter', chip);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleSelectTask = React.useCallback(
    (taskId: string | null) => {
      setSelectedTaskId(taskId);
      const next = new URLSearchParams(searchParams);
      if (taskId) {
        next.set('task', taskId);
      } else {
        next.delete('task');
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  // Data queries & mutations
  const workspaceQuery = useTasksWorkspace(organizationId);
  const createTaskMutation = useCreateTask(organizationId, currentUserId ?? undefined);
  const toggleCompleteMutation = useToggleTaskCompletion(
    organizationId,
    currentUserId ?? undefined,
  );
  const updateTaskMutation = useUpdateTask(organizationId, currentUserId ?? undefined);

  const boundaries = React.useMemo(
    () => getOrgDayBoundaries(organization?.timezone ?? 'Asia/Kolkata'),
    [organization?.timezone],
  );

  const enrichedTasks = React.useMemo(() => {
    if (!workspaceQuery.data) return [];
    return enrichWorkspaceTasks(workspaceQuery.data);
  }, [workspaceQuery.data]);

  const chipCounts = React.useMemo(
    () => computeTaskChipCounts(enrichedTasks, currentUserId, boundaries),
    [enrichedTasks, currentUserId, boundaries],
  );

  const chipOptions: FilterChipOption<TaskFilterChip>[] = React.useMemo(
    () => [
      { value: 'my', label: 'My Tasks', count: chipCounts.my },
      { value: 'shared', label: 'Shared', count: chipCounts.shared },
      { value: 'today', label: 'Today', count: chipCounts.today },
      { value: 'overdue', label: 'Overdue', count: chipCounts.overdue },
      { value: 'upcoming', label: 'Upcoming', count: chipCounts.upcoming },
      { value: 'inbox', label: 'Inbox', count: chipCounts.inbox },
      { value: 'completed', label: 'Completed', count: chipCounts.completed },
    ],
    [chipCounts],
  );

  const filteredTasks = React.useMemo(
    () =>
      filterAndSortTasks(
        enrichedTasks,
        {
          chip: activeChip,
          currentUserId,
          search: searchQuery,
          statusFilter,
          priorityFilter,
          aiLevelFilter,
          clientFilter,
          sortMode,
        },
        boundaries,
      ),
    [
      enrichedTasks,
      activeChip,
      currentUserId,
      searchQuery,
      statusFilter,
      priorityFilter,
      aiLevelFilter,
      clientFilter,
      sortMode,
      boundaries,
    ],
  );

  // Board shows all top-level tasks across statuses matching secondary filters + search
  const boardTasks = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return enrichedTasks.filter((item) => {
      if (item.task.parent_task_id) return false;
      if (
        activeChip === 'my' &&
        currentUserId &&
        !item.assignees.some((a) => a.userId === currentUserId) &&
        !(item.assignees.length === 0 && item.task.created_by === currentUserId)
      ) {
        return false;
      }
      if (statusFilter !== 'all' && item.task.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && item.task.priority !== priorityFilter) return false;
      if (aiLevelFilter === 'escalated') {
        if (
          item.evaluation.escalationState !== 'escalated' &&
          item.evaluation.escalationState !== 'overdue' &&
          item.evaluation.escalationState !== 'at_risk'
        ) {
          return false;
        }
      } else if (aiLevelFilter !== 'all' && item.evaluation.level !== aiLevelFilter) {
        return false;
      }
      if (clientFilter !== 'all' && item.task.client_id !== clientFilter) return false;
      if (query.length > 0) {
        const haystack = [
          item.task.title,
          item.task.description ?? '',
          item.clientName ?? '',
          item.projectName ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [
    enrichedTasks,
    activeChip,
    currentUserId,
    searchQuery,
    statusFilter,
    priorityFilter,
    aiLevelFilter,
    clientFilter,
  ]);

  const buckets = React.useMemo(
    () => groupTasksIntoBuckets(filteredTasks, boundaries, enrichedTasks, activeChip),
    [filteredTasks, boundaries, enrichedTasks, activeChip],
  );

  const selectedTask = React.useMemo(
    () => enrichedTasks.find((t) => t.task.id === selectedTaskId) ?? null,
    [enrichedTasks, selectedTaskId],
  );

  const activeSecondaryFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (priorityFilter !== 'all' ? 1 : 0) +
    (aiLevelFilter !== 'all' ? 1 : 0) +
    (clientFilter !== 'all' ? 1 : 0);

  const handleResetFilters = () => {
    setStatusFilter('all');
    setPriorityFilter('all');
    setAiLevelFilter('all');
    setClientFilter('all');
    setSortMode('ai_priority');
    setSearchQuery('');
  };

  const handleMoveBoardTask = (item: EnrichedTask, nextStatus: TaskStatus) => {
    if (item.task.status === nextStatus) return;
    updateTaskMutation.mutate({
      taskId: item.task.id,
      previous: {
        status: item.task.status,
        priority: item.task.priority,
        title: item.task.title,
      },
      input: { status: nextStatus },
      silentSuccess: true,
    });
  };

  const isBucketCollapsed = (key: string, defaultCollapsed: boolean) =>
    collapsedBuckets[key] ?? defaultCollapsed;

  const toggleBucketCollapsed = (key: string, defaultCollapsed: boolean) => {
    setCollapsedBuckets((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultCollapsed),
    }));
  };

  const showDesktopSidePanel = isDesktop && viewMode === 'list';
  const showDetailSheet = Boolean(selectedTask) && !showDesktopSidePanel;

  const totalOpenTasks = chipCounts.shared;
  const showOverdueStrip =
    !workspaceQuery.isLoading &&
    chipCounts.overdue > 0 &&
    activeChip !== 'overdue' &&
    activeChip !== 'completed';

  return (
    <div className="space-y-4">
      {/* Page Header — Reference Screen 2 */}
      <PageHeader
        title="Tasks"
        subtitle="All your work, in one place."
        actions={
          <>
            {/* Desktop List | Board toggle (≥ 1024px) */}
            <div
              role="group"
              aria-label="Task view mode"
              className="hidden lg:inline-flex items-center rounded-full bg-secondary p-1"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-150',
                  viewMode === 'list'
                    ? 'bg-card text-foreground shadow-card'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <LayoutList className="h-4 w-4" aria-hidden="true" />
                <span>List</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'board'}
                onClick={() => setViewMode('board')}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-150',
                  viewMode === 'board'
                    ? 'bg-card text-foreground shadow-card'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Kanban className="h-4 w-4" aria-hidden="true" />
                <span>Board</span>
              </button>
            </div>

            {/* Search toggle circular icon button */}
            <button
              type="button"
              aria-label={searchOpen ? 'Close search' : 'Search tasks'}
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

            {/* Filter circular icon button */}
            <button
              type="button"
              aria-label="Filter and sort tasks"
              onClick={() => setFilterSheetOpen(true)}
              className={CIRCULAR_ICON_BTN_CLASS}
            >
              <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
              {activeSecondaryFilterCount > 0 ? (
                <span
                  aria-label={`${activeSecondaryFilterCount} active filters`}
                  className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-green-600 ring-2 ring-card"
                />
              ) : null}
            </button>

            {/* Desktop primary New Task CTA (mobile uses AppShell lime FAB) */}
            <Button
              variant="primary"
              disabled={isOffline}
              onClick={() => setQuickAddOpen(true)}
              className="hidden md:inline-flex min-h-[44px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New task</span>
            </Button>
          </>
        }
      />

      {/* Offline Banner */}
      {isOffline ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-md bg-pill-warn px-4 py-3 text-meta font-medium text-pill-warn-text"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>You are offline. Viewing cached tasks — editing is paused until reconnected.</span>
        </div>
      ) : null}

      {/* Expandable Pill Search Bar */}
      {searchOpen ? (
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search tasks by title, client, project, or founder…"
          autoFocus
        />
      ) : null}

      {/* Horizontal Filter Chips — Lime active tone per Reference Screen 2 */}
      {workspaceQuery.isLoading ? (
        <div className="flex items-center gap-2 overflow-hidden py-1" aria-label="Loading filters">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-24 shrink-0 rounded-full" />
          ))}
        </div>
      ) : (
        <FilterChips
          options={chipOptions}
          value={activeChip}
          onChange={handleChangeChip}
          ariaLabel="Task buckets"
          activeTone="lime"
        />
      )}

      {/* Overdue Alert Strip (DESIGN-SYSTEM.md §15) */}
      {showOverdueStrip ? (
        <div className="flex items-center justify-between gap-3 rounded-md bg-pill-danger/85 px-4 py-3 text-pill-danger-text">
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="text-[13px] font-semibold">
              <span className="tabular-nums">{chipCounts.overdue}</span> overdue{' '}
              {chipCounts.overdue === 1 ? 'task needs' : 'tasks need'} attention
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleChangeChip('overdue')}
            className="inline-flex min-h-[36px] shrink-0 items-center rounded-full bg-card/90 px-3 text-[12px] font-semibold text-pill-danger-text transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Review overdue
          </button>
        </div>
      ) : null}

      {/* Active secondary filters summary pill bar */}
      {activeSecondaryFilterCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="font-medium text-muted-foreground">
            {activeSecondaryFilterCount} active{' '}
            {activeSecondaryFilterCount === 1 ? 'filter' : 'filters'}
          </span>
          <button
            type="button"
            onClick={handleResetFilters}
            className="font-semibold text-green-700 hover:underline dark:text-green-300"
          >
            Clear all
          </button>
        </div>
      ) : null}

      {/* Main Content Area */}
      {workspaceQuery.isLoading ? (
        <CardListSkeleton rows={6} />
      ) : workspaceQuery.isError ? (
        <ErrorState
          title="Could not load tasks"
          error={workspaceQuery.error}
          onRetry={() => void workspaceQuery.refetch()}
        />
      ) : viewMode === 'board' && isDesktop ? (
        <TaskBoardView
          items={boardTasks}
          boundaries={boundaries}
          selectedTaskId={selectedTaskId}
          disabled={isOffline}
          onSelectTask={(id) => handleSelectTask(id)}
          onMoveTask={handleMoveBoardTask}
        />
      ) : (
        <div
          className={cn(
            showDesktopSidePanel
              ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_460px] lg:items-start lg:gap-6'
              : 'mx-auto max-w-[720px] lg:max-w-none',
          )}
        >
          {/* Left Pane: Date-Bucketed Task List */}
          <div className="min-w-0 space-y-6">
            {buckets.length === 0 ? (
              <TasksEmptyState
                chip={activeChip}
                searchQuery={searchQuery}
                totalOpenTasks={totalOpenTasks}
                hasSecondaryFilters={activeSecondaryFilterCount > 0}
                isOffline={isOffline}
                onNewTask={() => setQuickAddOpen(true)}
                onClearFilters={handleResetFilters}
              />
            ) : (
              buckets.map((bucket) => {
                const collapsed = isBucketCollapsed(bucket.key, bucket.defaultCollapsed);
                const isOverdueBucket = bucket.key === 'overdue';

                return (
                  <section key={bucket.key} aria-label={bucket.label} className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleBucketCollapsed(bucket.key, bucket.defaultCollapsed)}
                        aria-expanded={!collapsed}
                        className="inline-flex min-h-[36px] items-center gap-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
                      >
                        {collapsed ? (
                          <ChevronRight className="h-4 w-4 text-faint" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-faint" aria-hidden="true" />
                        )}
                        <h2
                          className={cn(
                            'text-h2',
                            isOverdueBucket
                              ? 'text-red-600 dark:text-pill-danger-text'
                              : 'text-foreground',
                          )}
                        >
                          {bucket.label}
                        </h2>
                        <span className="text-meta font-medium text-faint tabular-nums">
                          · {bucket.tasks.length}{' '}
                          {bucket.tasks.length === 1 ? 'task' : 'tasks'}
                        </span>
                      </button>
                    </div>

                    {!collapsed ? (
                      <div className="space-y-3">
                        {bucket.tasks.map((item) => (
                          <TaskRow
                            key={item.task.id}
                            item={item}
                            boundaries={boundaries}
                            selected={selectedTaskId === item.task.id}
                            disabled={isOffline}
                            onSelect={(id) => handleSelectTask(id)}
                            onToggleComplete={(taskId, previousStatus, completed) =>
                              toggleCompleteMutation.mutate({
                                taskId,
                                previousStatus,
                                completed,
                              })
                            }
                          />
                        ))}
                      </div>
                    ) : null}
                  </section>
                );
              })
            )}
          </div>

          {/* Right Pane (Desktop ≥ 1024px List Mode): Persistent TaskDetailPanel */}
          {showDesktopSidePanel ? (
            <aside
              aria-label="Task details"
              className="hidden lg:block sticky top-20 max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-md bg-card p-5 shadow-card dark:border dark:border-border"
            >
              {selectedTask && organizationId && currentUserId ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                    <h2 className="text-h2 text-foreground truncate">Task details</h2>
                    <button
                      type="button"
                      aria-label="Close task details"
                      onClick={() => handleSelectTask(null)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <TaskDetailContent
                    organizationId={organizationId}
                    currentUserId={currentUserId}
                    item={selectedTask}
                    allTasks={workspaceQuery.data?.tasks ?? []}
                    founders={workspaceQuery.data?.founders ?? []}
                    clients={workspaceQuery.data?.clients ?? []}
                    projects={workspaceQuery.data?.projects ?? []}
                    availability={workspaceQuery.data?.availability ?? []}
                    supportsExtendedSchema={
                      workspaceQuery.data?.supportsExtendedSchema ?? false
                    }
                    boundaries={boundaries}
                    isOffline={isOffline}
                    onDeleted={() => handleSelectTask(null)}
                    onSelectOtherTask={(otherId) => handleSelectTask(otherId)}
                  />
                </div>
              ) : (
                <div className="flex min-h-[320px] flex-col items-center justify-center text-center px-4">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="text-body font-semibold text-foreground">
                    Select a task to inspect
                  </h2>
                  <p className="mt-1 max-w-xs text-meta text-muted-foreground">
                    View AI priority breakdown, override with a reason, manage subtasks,
                    checklists, blocking dependencies, and comments.
                  </p>
                </div>
              )}
            </aside>
          ) : null}
        </div>
      )}

      {/* Mobile / Tablet / Board-mode Task Detail ModalSheet */}
      <ModalSheet
        open={showDetailSheet}
        onClose={() => handleSelectTask(null)}
        title={selectedTask?.task.title ?? 'Task details'}
        description={
          selectedTask?.clientName ? `Client: ${selectedTask.clientName}` : undefined
        }
        size="xl"
      >
        {selectedTask && organizationId && currentUserId ? (
          <TaskDetailContent
            organizationId={organizationId}
            currentUserId={currentUserId}
            item={selectedTask}
            allTasks={workspaceQuery.data?.tasks ?? []}
            founders={workspaceQuery.data?.founders ?? []}
            clients={workspaceQuery.data?.clients ?? []}
            projects={workspaceQuery.data?.projects ?? []}
            availability={workspaceQuery.data?.availability ?? []}
            supportsExtendedSchema={workspaceQuery.data?.supportsExtendedSchema ?? false}
            boundaries={boundaries}
            isOffline={isOffline}
            onDeleted={() => handleSelectTask(null)}
            onSelectOtherTask={(otherId) => handleSelectTask(otherId)}
          />
        ) : null}
      </ModalSheet>

      {/* Quick Add Sheet (triggered by FAB ?quick-add=1 or desktop New task button) */}
      <QuickAddSheet
        open={quickAddOpen}
        onClose={handleCloseQuickAdd}
        currentUserId={currentUserId}
        founders={workspaceQuery.data?.founders ?? []}
        clients={workspaceQuery.data?.clients ?? []}
        projects={workspaceQuery.data?.projects ?? []}
        availability={workspaceQuery.data?.availability ?? []}
        supportsExtendedSchema={workspaceQuery.data?.supportsExtendedSchema ?? false}
        isSubmitting={createTaskMutation.isPending}
        isOffline={isOffline}
        onSubmit={async (input, clientStatus) => {
          const created = await createTaskMutation.mutateAsync({ input, clientStatus });
          if (isDesktop && viewMode === 'list') {
            handleSelectTask(created.id);
          }
        }}
      />

      {/* Filter & Sort ModalSheet */}
      <TaskFilterSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        priorityFilter={priorityFilter}
        onPriorityFilterChange={setPriorityFilter}
        aiLevelFilter={aiLevelFilter}
        onAiLevelFilterChange={setAiLevelFilter}
        clientFilter={clientFilter}
        onClientFilterChange={setClientFilter}
        sortMode={sortMode}
        onSortModeChange={setSortMode}
        clients={workspaceQuery.data?.clients ?? []}
        supportsExtendedSchema={workspaceQuery.data?.supportsExtendedSchema ?? false}
        onResetAll={handleResetFilters}
      />
    </div>
  );
}

/* ========================================================================== */
/* Constructive Empty State                                                   */
/* ========================================================================== */

function TasksEmptyState({
  chip,
  searchQuery,
  totalOpenTasks,
  hasSecondaryFilters,
  isOffline,
  onNewTask,
  onClearFilters,
}: {
  chip: TaskFilterChip;
  searchQuery: string;
  totalOpenTasks: number;
  hasSecondaryFilters: boolean;
  isOffline: boolean;
  onNewTask: () => void;
  onClearFilters: () => void;
}) {
  if (searchQuery.trim().length > 0) {
    return (
      <EmptyState
        icon={Search}
        iconTint="neutral"
        title={`No results for “${searchQuery.trim()}”`}
        description="Try a different keyword or clear active filters."
        actionLabel="Clear search & filters"
        onAction={onClearFilters}
      />
    );
  }

  if (hasSecondaryFilters) {
    return (
      <EmptyState
        icon={SlidersHorizontal}
        iconTint="neutral"
        title="No tasks match these filters"
        description="Adjust or reset your status, priority, or AI urgency filters."
        actionLabel="Reset filters"
        onAction={onClearFilters}
      />
    );
  }

  if (chip === 'today') {
    return (
      <EmptyState
        icon={CheckCircle2}
        iconTint="green"
        title="Nothing due today"
        description="You are clear for today. Capture a new commitment anytime."
        actionLabel={isOffline ? undefined : 'New task'}
        onAction={isOffline ? undefined : onNewTask}
      />
    );
  }

  if (chip === 'overdue') {
    return (
      <EmptyState
        icon={CheckCircle2}
        iconTint="green"
        title="No overdue tasks"
        description="Every dated commitment is on schedule."
      />
    );
  }

  if (chip === 'inbox') {
    return (
      <EmptyState
        icon={Inbox}
        iconTint="teal"
        title="Task inbox is clear"
        description="Unscheduled tasks captured with status Inbox appear here."
        actionLabel={isOffline ? undefined : 'New task'}
        onAction={isOffline ? undefined : onNewTask}
      />
    );
  }

  if (chip === 'completed') {
    return (
      <EmptyState
        icon={CheckCircle2}
        iconTint="green"
        title="No completed tasks yet"
        description="Check off tasks as you finish them to build your completion history."
      />
    );
  }

  return (
    <EmptyState
      icon={Inbox}
      iconTint="green"
      title={totalOpenTasks === 0 ? 'No tasks yet' : 'Nothing assigned here'}
      description={
        totalOpenTasks === 0
          ? 'Capture your first task or client commitment so nothing slips through the cracks.'
          : 'Switch to Shared to see all workspace tasks, or create a new task.'
      }
      actionLabel={isOffline ? undefined : 'New task'}
      onAction={isOffline ? undefined : onNewTask}
    />
  );
}

export default TasksPage;
