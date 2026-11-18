import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  ChevronDown,
  LayoutGrid,
  List,
  Menu,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useSession } from '@/hooks/use-session';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import {
  buildTaskBuckets,
  useCompletedTasks,
  useCompletedTasksCount,
  useOpenTasks,
  useOpenTasksCount,
  useTasksAssigneeViews,
  type TaskBucket,
} from '@/hooks/use-tasks-list';
import { useChangeTaskStatus } from '@/hooks/use-task-detail';
import {
  compareDatedTasks,
  matchesTaskSearch,
  taskBucketKind,
  useMediaQuery,
  type TaskAssigneeView,
  type TaskRow,
} from '@/hooks/use-tasks-shared';
import { useUiStore } from '@/stores/ui-store';
import { TaskFilterChips, TaskFilterChipsSkeleton, type TaskChipDef, type TaskChipId } from '@/components/tasks/filter-chips';
import { TaskRow, TaskRowSkeleton } from '@/components/tasks/task-row';
import { TaskBoard, type BoardColumnDef } from '@/components/tasks/task-board';
import { TaskDetailSheet } from '@/components/tasks/task-detail-sheet';
import { TaskDetailSurface } from '@/components/tasks/task-detail-panel';
import { QuickAddSheet } from '@/components/tasks/quick-add-sheet';

/**
 * Tasks — "everything on your plate" (docs/design/pages/tasks.md v1.0;
 * visual language: DESIGN-SYSTEM.md).
 *
 * Structure: page-owned mobile header (variant B: menu · title · search) ·
 * ≥md plain heading row (+ desktop view toggle List | Board and New task) ·
 * filter chips (All/Today/Overdue/Inbox/Completed) · bucketed task list or
 * kanban board · detail as bottom sheet (<1024) or persistent right panel
 * (≥1024, two-pane). Quick add opens from `?quick-add=1` (shell FAB / sidebar).
 *
 * Data: ONE open-list query + ONE completed-list query + two exact head
 * counts; assignee names via the two-query profile merge. Bucketing, chip
 * counts and search are client-side; all mutations are optimistic with
 * rollback and invalidate the tasks + dashboard prefixes on settle.
 */

/* ------------------------------------------------------------------ */
/* Shared presentational bits (page-local, matching dashboard patterns) */
/* ------------------------------------------------------------------ */

function PageEmptyState({
  title,
  hint,
  actionLabel,
  onAction,
}: {
  title: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-md bg-card p-6 text-center shadow-card">
      <p className="text-body font-semibold text-foreground">{title}</p>
      {hint !== undefined && <p className="text-meta text-muted-foreground">{hint}</p>}
      {actionLabel !== undefined && onAction !== undefined && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex min-h-[44px] items-center rounded-full bg-accent px-4 text-caption font-semibold text-accent-foreground transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:bg-green-500/15"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

function ListErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-3 rounded-md bg-pill-danger p-4">
      <AlertCircle className="h-5 w-5 shrink-0 text-pill-danger-text" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-body font-semibold text-pill-danger-text">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-card px-4 text-caption text-foreground shadow-card transition-shadow hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}

function SectionHeading({
  id,
  title,
  count,
}: {
  id: string;
  title: string;
  count?: number | null;
}) {
  return (
    <div className="flex min-h-[44px] items-center gap-2">
      <h2 id={id} className="text-h2 text-foreground">
        {title}
        {count !== null && count !== undefined && count > 0 && (
          <span className="ml-2 text-meta font-medium text-faint tabular-nums">({count})</span>
        )}
      </h2>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* List sections                                                        */
/* ------------------------------------------------------------------ */

interface BucketSectionProps {
  bucket: TaskBucket;
  idPrefix: string;
  day: ReturnType<typeof useDashboardDay>;
  assigneesByTask: Map<string, TaskAssigneeView[]>;
  selectedTaskId: string | null;
  onSelect: (taskId: string) => void;
  onToggleComplete: (task: TaskRow) => void;
  toggling: boolean;
}

function BucketSection({
  bucket,
  idPrefix,
  day,
  assigneesByTask,
  selectedTaskId,
  onSelect,
  onToggleComplete,
  toggling,
}: BucketSectionProps) {
  return (
    <section aria-labelledby={`${idPrefix}-heading`} className="flex flex-col gap-3">
      <SectionHeading id={`${idPrefix}-heading`} title={bucket.title} count={bucket.rows.length} />
      <ul className="flex flex-col gap-3">
        {bucket.rows.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            assignees={assigneesByTask.get(task.id) ?? []}
            day={day}
            selected={selectedTaskId === task.id}
            onSelect={onSelect}
            onToggleComplete={onToggleComplete}
            toggling={toggling}
          />
        ))}
      </ul>
    </section>
  );
}

interface CompletedGroupProps {
  rows: TaskRow[];
  open: boolean;
  onToggleOpen: () => void;
  day: ReturnType<typeof useDashboardDay>;
  assigneesByTask: Map<string, TaskAssigneeView[]>;
  selectedTaskId: string | null;
  onSelect: (taskId: string) => void;
  onToggleComplete: (task: TaskRow) => void;
  toggling: boolean;
}

function CompletedGroup({
  rows,
  open,
  onToggleOpen,
  day,
  assigneesByTask,
  selectedTaskId,
  onSelect,
  onToggleComplete,
  toggling,
}: CompletedGroupProps) {
  const panelId = 'completed-group-rows';
  return (
    <section aria-labelledby="completed-heading" className="flex flex-col gap-2">
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex min-h-[44px] items-center justify-between gap-2 rounded-md bg-card px-3 shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span id="completed-heading" className="text-h2 text-foreground">
          Completed
          <span className="ml-2 text-meta font-medium text-faint tabular-nums">({rows.length})</span>
        </span>
        <ChevronDown
          className={cn('h-5 w-5 shrink-0 text-faint transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      {open && (
        <ul id={panelId} className="flex flex-col gap-3">
          {rows.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              assignees={assigneesByTask.get(task.id) ?? []}
              day={day}
              selected={selectedTaskId === task.id}
              onSelect={onSelect}
              onToggleComplete={onToggleComplete}
              toggling={toggling}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export function TasksPage() {
  const { user, profile, organization } = useSession();
  const openMore = useUiStore((state) => state.openMore);
  const day = useDashboardDay(organization?.timezone);
  const orgId = organization?.id;
  const userId = user?.id ?? null;
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const [chip, setChip] = useState<TaskChipId>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [view, setView] = useState<'list' | 'board'>('list');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [completedOpen, setCompletedOpen] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();

  // The shell FAB / sidebar navigate to /tasks?quick-add=1 — open the sheet
  // and clear the param (replace, no history entry).
  useEffect(() => {
    if (searchParams.get('quick-add') === '1') {
      setQuickAddOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('quick-add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Independent queries — the list never waits on counts or assignees.
  const openList = useOpenTasks(orgId);
  const completedList = useCompletedTasks(orgId);
  const openCount = useOpenTasksCount(orgId);
  const completedCount = useCompletedTasksCount(orgId);
  const assignees = useTasksAssigneeViews(orgId);
  const statusChange = useChangeTaskStatus({
    organizationId: orgId,
    userId: userId ?? undefined,
  });

  const openRows = openList.rows;
  const completedRows = useMemo(
    () => completedList.rows.filter((task) => task.status === 'completed'),
    [completedList.rows],
  );

  const todayStartMs = Date.parse(day.todayStartIso);
  const tomorrowStartMs = Date.parse(day.tomorrowStartIso);

  const searchActive = searchOpen && searchQuery.trim().length > 0;

  /** Chip predicate shared by the list and the board. */
  const chipMatches = (task: TaskRow): boolean => {
    switch (chip) {
      case 'all':
        return true;
      case 'today':
        return taskBucketKind(task, todayStartMs, tomorrowStartMs) === 'today';
      case 'overdue':
        return taskBucketKind(task, todayStartMs, tomorrowStartMs) === 'overdue';
      case 'inbox':
        return task.status === 'inbox';
      case 'completed':
        return task.status === 'completed';
      default:
        return true;
    }
  };

  // Chip counts: All/Completed from exact head counts; Today/Overdue/Inbox
  // from the loaded rows (spec §8).
  const chips = useMemo<TaskChipDef[]>(() => {
    let todayCount = 0;
    let overdueCount = 0;
    let inboxCount = 0;
    for (const task of openRows) {
      const kind = taskBucketKind(task, todayStartMs, tomorrowStartMs);
      if (kind === 'today') todayCount += 1;
      if (kind === 'overdue') overdueCount += 1;
      if (task.status === 'inbox') inboxCount += 1;
    }
    return [
      { id: 'all', label: 'All', count: openCount.isSuccess ? openCount.data : null },
      { id: 'today', label: 'Today', count: todayCount },
      { id: 'overdue', label: 'Overdue', count: overdueCount },
      { id: 'inbox', label: 'Inbox', count: inboxCount },
      { id: 'completed', label: 'Completed', count: completedCount.isSuccess ? completedCount.data : null },
    ];
  }, [openRows, openCount.isSuccess, openCount.data, completedCount.isSuccess, completedCount.data, todayStartMs, tomorrowStartMs]);

  /** Bucketed 'All' view from every open row (render filters search per bucket). */
  const allBuckets = useMemo(() => buildTaskBuckets(openRows, day), [openRows, day]);

  const todayRows = useMemo(
    () =>
      openRows
        .filter((task) => taskBucketKind(task, todayStartMs, tomorrowStartMs) === 'today')
        .sort(compareDatedTasks),
    [openRows, todayStartMs, tomorrowStartMs],
  );
  const overdueRows = useMemo(
    () =>
      openRows.filter((task) => taskBucketKind(task, todayStartMs, tomorrowStartMs) === 'overdue'),
    [openRows, todayStartMs, tomorrowStartMs],
  );
  const inboxRows = useMemo(
    () => openRows.filter((task) => task.status === 'inbox'),
    [openRows],
  );

  const retryLists = (): void => {
    openList.refetch();
    completedList.refetch();
    void openCount.refetch();
    void completedCount.refetch();
    assignees.refetch();
  };

  const toggleComplete = (task: TaskRow): void => {
    if (userId === null) return;
    statusChange.change(task.id, task.status === 'completed' ? 'todo' : 'completed');
  };

  const handleMoveTask = (taskId: string, status: string): void => {
    if (userId === null) return;
    const current =
      openRows.find((task) => task.id === taskId) ??
      completedRows.find((task) => task.id === taskId);
    if (current && current.status === status) return;
    statusChange.change(taskId, status);
  };

  // Board columns (desktop). Rows already filtered by chip + search below.
  const boardColumns = useMemo<BoardColumnDef[]>(() => {
    const predicate = (task: TaskRow): boolean =>
      chipMatches(task) && matchesTaskSearch(task, searchQuery);
    const openFiltered = openRows.filter(predicate).sort((a, b) => {
      const kindOrder: Record<string, number> = {
        overdue: 0,
        today: 1,
        upcoming: 2,
        'no-date': 3,
      };
      const kindDiff =
        (kindOrder[taskBucketKind(a, todayStartMs, tomorrowStartMs) ?? 'no-date'] ?? 4) -
        (kindOrder[taskBucketKind(b, todayStartMs, tomorrowStartMs) ?? 'no-date'] ?? 4);
      if (kindDiff !== 0) return kindDiff;
      return (a.due_at === null || b.due_at === null ? 0 : Date.parse(a.due_at) - Date.parse(b.due_at)) || a.title.localeCompare(b.title);
    });
    const completedFiltered = completedRows.filter(predicate);
    const byStatus = (status: string): TaskRow[] => openFiltered.filter((task) => task.status === status);
    const blockedWaiting = openFiltered.filter(
      (task) => task.status === 'blocked' || task.status === 'waiting',
    );
    return [
      { id: 'inbox', title: 'Inbox', statuses: ['inbox'], rows: byStatus('inbox') },
      { id: 'todo', title: 'To do', statuses: ['todo'], rows: byStatus('todo') },
      { id: 'in_progress', title: 'In progress', statuses: ['in_progress'], rows: byStatus('in_progress') },
      {
        id: 'blocked-waiting',
        title: 'Blocked / Waiting',
        statuses: ['blocked', 'waiting'],
        rows: blockedWaiting,
      },
      { id: 'done', title: 'Done', statuses: ['completed'], rows: completedFiltered },
    ];
    // chipMatches intentionally closes over the current chip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRows, completedRows, chip, searchQuery, todayStartMs, tomorrowStartMs]);

  // Selected task fallback: the row we already hold keeps the detail instant.
  const selectedFallback =
    selectedTaskId === null
      ? null
      : (openRows.find((task) => task.id === selectedTaskId) ??
        completedRows.find((task) => task.id === selectedTaskId) ??
        null);

  const listLoading = openList.isLoading || completedList.isLoading;

  /* ---------------- render ---------------- */

  if (!user || !organization || orgId === undefined) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center py-10">
        <div className="w-full max-w-md rounded-md bg-card p-6 text-center shadow-card">
          <h1 className="text-h2 text-foreground">Workspace unavailable</h1>
          <p className="mt-2 text-meta text-muted-foreground">
            Your account isn't linked to a company workspace right now. Try signing in again.
          </p>
        </div>
      </div>
    );
  }

  const boardActive = view === 'board' && isDesktop;

  const renderList = (): JSX.Element => {
    if (openList.isError) {
      return (
        <ListErrorCard message="Your task list couldn't be loaded." onRetry={retryLists} />
      );
    }
    if (listLoading) {
      return (
        <ul className="flex flex-col gap-3" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <TaskRowSkeleton key={index} />
          ))}
        </ul>
      );
    }

    // Search empty state overrides the per-chip copy (spec §7).
    const searchMiss = searchActive;
    const searchMissCopy = (
      <PageEmptyState
        title={`No results for '${searchQuery.trim()}'`}
        hint="Try a different word — search covers titles and descriptions."
      />
    );

    if (chip === 'all') {
      const visibleBuckets = allBuckets
        .map((bucket) => ({
          ...bucket,
          rows: bucket.rows.filter((task) => matchesTaskSearch(task, searchQuery)),
        }))
        .filter((bucket) => bucket.rows.length > 0);
      const visibleCompleted = completedRows.filter((task) =>
        matchesTaskSearch(task, searchQuery),
      );

      if (searchMiss && visibleBuckets.length === 0 && visibleCompleted.length === 0) {
        return searchMissCopy;
      }
      if (visibleBuckets.length === 0 && visibleCompleted.length === 0) {
        return (
          <PageEmptyState
            title="No tasks yet"
            hint="Capture the first thing on your plate — it takes seconds."
            actionLabel="Add a task"
            onAction={() => setQuickAddOpen(true)}
          />
        );
      }
      return (
        <div className="flex flex-col gap-6">
          {visibleBuckets.map((bucket) => (
            <BucketSection
              key={bucket.kind}
              bucket={bucket}
              idPrefix={`bucket-${bucket.kind}`}
              day={day}
              assigneesByTask={assignees.assigneesByTask}
              selectedTaskId={selectedTaskId}
              onSelect={setSelectedTaskId}
              onToggleComplete={toggleComplete}
              toggling={statusChange.changing}
            />
          ))}
          {visibleCompleted.length > 0 && (
            <CompletedGroup
              rows={visibleCompleted}
              open={completedOpen}
              onToggleOpen={() => setCompletedOpen((prev) => !prev)}
              day={day}
              assigneesByTask={assignees.assigneesByTask}
              selectedTaskId={selectedTaskId}
              onSelect={setSelectedTaskId}
              onToggleComplete={toggleComplete}
              toggling={statusChange.changing}
            />
          )}
        </div>
      );
    }

    // Single-bucket chip views.
    const singleViews: Record<
      Exclude<TaskChipId, 'all'>,
      { title: string; emptyTitle: string; emptyHint: string; rows: TaskRow[] }
    > = {
      today: {
        title: 'Today',
        emptyTitle: 'Nothing due today 🎉',
        emptyHint: 'Enjoy the clear deck — or pull something forward from Upcoming.',
        rows: todayRows,
      },
      overdue: {
        title: 'Overdue',
        emptyTitle: 'No overdue tasks',
        emptyHint: 'Everything dated is still on schedule.',
        rows: overdueRows,
      },
      inbox: {
        title: 'Inbox',
        emptyTitle: 'Inbox zero 🎉',
        emptyHint: 'Nothing is waiting to be triaged.',
        rows: inboxRows,
      },
      completed: {
        title: 'Completed',
        emptyTitle: 'No completed tasks yet',
        emptyHint: 'Finished work lands here — restore any of it with one tap.',
        rows: completedRows,
      },
    };
    const single = singleViews[chip];
    const filtered = single.rows.filter((task) => matchesTaskSearch(task, searchQuery));
    if (filtered.length === 0) {
      return searchMiss ? searchMissCopy : (
        <PageEmptyState title={single.emptyTitle} hint={single.emptyHint} />
      );
    }
    return (
      <section aria-labelledby={`chip-${chip}-heading`} className="flex flex-col gap-3">
        <SectionHeading id={`chip-${chip}-heading`} title={single.title} count={filtered.length} />
        <ul className="flex flex-col gap-3">
          {filtered.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              assignees={assignees.assigneesByTask.get(task.id) ?? []}
              day={day}
              selected={selectedTaskId === task.id}
              onSelect={setSelectedTaskId}
              onToggleComplete={toggleComplete}
              toggling={statusChange.changing}
            />
          ))}
        </ul>
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Mobile header (page-owned variant B) — menu opens the shell More sheet. */}
      <header className="flex items-center gap-3 md:hidden">
        <button
          type="button"
          onClick={openMore}
          aria-label="Open menu"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-h1 text-foreground">Tasks</h1>
          <p className="text-meta text-muted-foreground">Everything on your plate.</p>
        </div>
        <button
          type="button"
          onClick={() => setSearchOpen((prev) => !prev)}
          aria-label={searchOpen ? 'Close search' : 'Search tasks'}
          aria-expanded={searchOpen}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {searchOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Search className="h-5 w-5" aria-hidden="true" />}
        </button>
      </header>

      {/* ≥md plain heading — the shell topbar owns bell/avatar/title chrome. */}
      <div className="hidden items-start justify-between gap-4 md:flex">
        <div className="min-w-0">
          <h1 className="text-h1 text-foreground">Tasks</h1>
          <p className="text-meta text-muted-foreground">Everything on your plate.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {/* View toggle List | Board — desktop only (spec §3/§6). */}
          <div
            role="group"
            aria-label="View"
            className="hidden items-center gap-1 rounded-full bg-secondary p-1 lg:flex"
          >
            {(
              [
                { id: 'list', label: 'List', icon: List },
                { id: 'board', label: 'Board', icon: LayoutGrid },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={view === option.id}
                onClick={() => setView(option.id)}
                className={cn(
                  'flex h-9 items-center gap-1.5 rounded-full px-3 text-caption transition-colors duration-150 ease-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  view === option.id
                    ? 'bg-card font-semibold text-foreground shadow-card'
                    : 'font-medium text-muted-foreground hover:text-foreground',
                )}
              >
                <option.icon className="h-4 w-4" aria-hidden="true" />
                {option.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label={searchOpen ? 'Close search' : 'Search tasks'}
            aria-expanded={searchOpen}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {searchOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Search className="h-5 w-5" aria-hidden="true" />}
          </button>
          <Button className="hidden lg:inline-flex" onClick={() => setQuickAddOpen(true)}>
            <Plus className="h-5 w-5" aria-hidden="true" />
            New task
          </Button>
        </div>
      </div>

      {searchOpen && (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search tasks…"
            aria-label="Search tasks"
            className="pl-9 pr-11"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-faint transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,720px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          {openList.isLoading ? (
            <TaskFilterChipsSkeleton />
          ) : (
            <TaskFilterChips chips={chips} active={chip} onChange={setChip} />
          )}

          {statusChange.inlineError !== null && (
            <div role="alert" className="flex items-start gap-2 rounded-md bg-pill-danger p-3">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-pill-danger-text" aria-hidden="true" />
              <p className="text-meta font-medium text-pill-danger-text">
                {statusChange.inlineError}
              </p>
            </div>
          )}

          {boardActive ? (
            <TaskBoard
              columns={boardColumns}
              isLoading={listLoading}
              isError={openList.isError || completedList.isError}
              onRetry={retryLists}
              day={day}
              assigneesByTask={assignees.assigneesByTask}
              selectedTaskId={selectedTaskId}
              onSelect={setSelectedTaskId}
              onMoveTask={handleMoveTask}
              moving={statusChange.changing}
            />
          ) : (
            renderList()
          )}

          {completedList.isError && !openList.isError && !listLoading && (
            <ListErrorCard
              message="Completed tasks couldn't be loaded."
              onRetry={() => {
                completedList.refetch();
                void completedCount.refetch();
              }}
            />
          )}
        </div>

        {/* Desktop two-pane: persistent detail panel (≥1024). */}
        {isDesktop && (
          <aside
            aria-label="Task details"
            className="min-w-0 rounded-md bg-card shadow-card lg:sticky lg:top-24"
          >
            {selectedTaskId === null ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 p-8 text-center">
                <Check className="h-6 w-6 text-faint" aria-hidden="true" />
                <p className="text-body font-semibold text-foreground">Select a task</p>
                <p className="text-meta text-muted-foreground">
                  Tap any row on the left — its details open here.
                </p>
              </div>
            ) : (
              <TaskDetailSurface
                taskId={selectedTaskId}
                fallbackTask={selectedFallback}
                organizationId={orgId}
                userId={userId}
                day={day}
                onNavigateToTask={setSelectedTaskId}
                onDeleted={() => setSelectedTaskId(null)}
                onDismiss={() => setSelectedTaskId(null)}
                inSheet={false}
              />
            )}
          </aside>
        )}
      </div>

      {/* Mobile / tablet detail sheet (<1024). */}
      {!isDesktop && selectedTaskId !== null && (
        <TaskDetailSheet
          open
          onClose={() => setSelectedTaskId(null)}
          taskId={selectedTaskId}
          fallbackTask={selectedFallback}
          organizationId={orgId}
          userId={userId}
          day={day}
          onNavigateToTask={setSelectedTaskId}
          onDeleted={() => setSelectedTaskId(null)}
          onDismiss={() => setSelectedTaskId(null)}
        />
      )}

      <QuickAddSheet
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        organizationId={orgId}
        userId={userId ?? ''}
        timeZone={day.timeZone}
        currentUserFullName={profile?.full_name ?? null}
        currentUserEmail={profile?.email ?? user.email ?? null}
      />
    </div>
  );
}
