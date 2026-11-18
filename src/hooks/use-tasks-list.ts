import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import {
  COMPLETED_TASKS_LIMIT,
  OPEN_TASKS_LIMIT,
  TASK_BUCKET_TITLES,
  compareDatedTasks,
  compareUndatedTasks,
  logTaskError,
  taskKeys,
  type TaskAssigneeRow,
  type TaskAssigneeView,
  type TaskBucketKind,
  type TaskRow,
} from './use-tasks-shared';
import type { DashboardDay } from '@/hooks/use-dashboard-day';

/**
 * Tasks-page data layer (docs/design/pages/tasks.md §8):
 * - ONE query for all open tasks (status not completed/cancelled, org scope,
 *   soft deletes excluded, sort_order ordered, capped at 500).
 * - ONE query for completed tasks (completed_at desc, capped at 100).
 * - Two exact head-count queries for the All/Completed chips.
 * - Assignee rows + profile names via the two-query merge (the assignee FK
 *   targets auth.users, so PostgREST cannot embed profiles through it).
 * Bucketing, chip counts beyond All/Completed and search filtering happen
 * client-side against these loaded rows.
 */

/* ------------------------------------------------------------------ */
/* List queries                                                         */
/* ------------------------------------------------------------------ */

export interface TasksListResult {
  rows: TaskRow[];
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

function useTasksListQuery(
  organizationId: string | undefined,
  scope: 'open' | 'completed',
): TasksListResult {
  const enabled = organizationId !== undefined;
  const query = useQuery<TaskRow[], Error>({
    queryKey:
      scope === 'open'
        ? taskKeys.open(organizationId ?? 'unknown')
        : taskKeys.completed(organizationId ?? 'unknown'),
    enabled,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const base = supabase
          .from('tasks')
          .select('*')
          .eq('organization_id', organizationId)
          .is('deleted_at', null)
          // Subtasks surface inside the parent's detail panel, not the lists.
          .is('parent_task_id', null)
          .limit(scope === 'open' ? OPEN_TASKS_LIMIT : COMPLETED_TASKS_LIMIT);
        const request =
          scope === 'open'
            ? base
                .not('status', 'in', '(completed,cancelled)')
                .order('sort_order', { ascending: true })
                .order('due_at', { ascending: true, nullsFirst: false })
            : base
                .eq('status', 'completed')
                .order('completed_at', { ascending: false, nullsFirst: false });
        const { data, error } = await request;
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logTaskError(scope === 'open' ? 'tasks-open' : 'tasks-completed', cause);
      }
    },
  });

  return {
    rows: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: () => void query.refetch(),
  };
}

/** Every open task on the plate (not completed/cancelled, not deleted). */
export function useOpenTasks(organizationId: string | undefined): TasksListResult {
  return useTasksListQuery(organizationId, 'open');
}

/** Completed tasks, newest completion first (restore via checkbox). */
export function useCompletedTasks(organizationId: string | undefined): TasksListResult {
  return useTasksListQuery(organizationId, 'completed');
}

/* ------------------------------------------------------------------ */
/* Exact chip counts (head queries — integers only)                     */
/* ------------------------------------------------------------------ */

function useTasksHeadCount(
  organizationId: string | undefined,
  scope: 'open' | 'completed',
) {
  return useQuery<number, Error>({
    queryKey:
      scope === 'open'
        ? taskKeys.openCount(organizationId ?? 'unknown')
        : taskKeys.completedCount(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const base = supabase
          .from('tasks')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', organizationId)
          .is('deleted_at', null)
          .is('parent_task_id', null);
        const request =
          scope === 'open'
            ? base.not('status', 'in', '(completed,cancelled)')
            : base.eq('status', 'completed');
        const { count, error } = await request;
        if (error) throw error;
        return count ?? 0;
      } catch (cause) {
        throw logTaskError('tasks-counts', cause);
      }
    },
  });
}

/** Exact open-task count for the `All (n)` chip. */
export function useOpenTasksCount(organizationId: string | undefined) {
  return useTasksHeadCount(organizationId, 'open');
}

/** Exact completed-task count for the `Completed (n)` chip. */
export function useCompletedTasksCount(organizationId: string | undefined) {
  return useTasksHeadCount(organizationId, 'completed');
}

/* ------------------------------------------------------------------ */
/* Assignees + profiles (two-query merge)                               */
/* ------------------------------------------------------------------ */

/** Org-wide current assignee rows (full rows — removal updates need the id). */
export function useTasksOrgAssignees(organizationId: string | undefined) {
  return useQuery<TaskAssigneeRow[], Error>({
    queryKey: taskKeys.assignees(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('task_assignees')
          .select('*')
          .eq('organization_id', organizationId)
          .is('removed_at', null);
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logTaskError('task-assignees', cause);
      }
    },
  });
}

/**
 * Profile display data for the given user ids. Fetched once per unique id
 * set; a failure degrades rows to no-name rendering (never fails a section).
 */
export function useTaskNameProfiles(organizationId: string | undefined, userIds: string[]) {
  const idsKey = [...userIds].sort().join(',');
  return useQuery<Record<string, TaskAssigneeView>, Error>({
    queryKey: taskKeys.profiles(organizationId ?? 'unknown', idsKey),
    enabled: organizationId !== undefined && userIds.length > 0,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .in('id', userIds);
        if (error) throw error;
        const byId: Record<string, TaskAssigneeView> = {};
        for (const row of data ?? []) {
          byId[row.id] = {
            userId: row.id,
            fullName: row.full_name,
            email: row.email,
            avatarUrl: row.avatar_url,
          };
        }
        return byId;
      } catch (cause) {
        throw logTaskError('task-profiles', cause);
      }
    },
  });
}

export interface TasksAssigneeMerge {
  /** taskId → assignee views (profile name/email/avatar merged). */
  assigneesByTask: Map<string, TaskAssigneeView[]>;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/**
 * Merges org-wide assignee rows with profile names. The profiles read is
 * secondary metadata — its failure is logged but never blocks the rows.
 */
export function useTasksAssigneeViews(organizationId: string | undefined): TasksAssigneeMerge {
  const assignees = useTasksOrgAssignees(organizationId);
  const userIds = useMemo(
    () => [...new Set((assignees.data ?? []).map((row) => row.user_id))],
    [assignees.data],
  );
  const profiles = useTaskNameProfiles(organizationId, userIds);

  const assigneesByTask = useMemo(() => {
    const map = new Map<string, TaskAssigneeView[]>();
    const profileById = profiles.data ?? {};
    for (const row of assignees.data ?? []) {
      const list = map.get(row.task_id) ?? [];
      const profile = profileById[row.user_id];
      if (profile) list.push(profile);
      else list.push({ userId: row.user_id, fullName: null, email: null, avatarUrl: null });
      map.set(row.task_id, list);
    }
    return map;
  }, [assignees.data, profiles.data]);

  const refetch = (): void => {
    void assignees.refetch();
    void profiles.refetch();
  };

  return {
    assigneesByTask,
    isLoading: assignees.isLoading,
    isError: assignees.isError,
    refetch,
  };
}

/**
 * Assignee views for ONE task (detail panel). Shares the org-wide query keys
 * with the list page, so no duplicate network reads happen.
 */
export function useTaskAssigneeList(
  organizationId: string | undefined,
  taskId: string | undefined,
): { assignees: TaskAssigneeView[]; isLoading: boolean; isError: boolean; refetch: () => void } {
  const merge = useTasksAssigneeViews(organizationId);
  return {
    assignees: useMemo(
      () => (taskId === undefined ? [] : (merge.assigneesByTask.get(taskId) ?? [])),
      [merge.assigneesByTask, taskId],
    ),
    isLoading: merge.isLoading,
    isError: merge.isError,
    refetch: merge.refetch,
  };
}

/* ------------------------------------------------------------------ */
/* Bucket builder (client-side, org-timezone windows)                   */
/* ------------------------------------------------------------------ */

export interface TaskBucket {
  kind: TaskBucketKind;
  title: string;
  rows: TaskRow[];
}

/**
 * Groups open rows into Overdue → Today → Upcoming → No date. Empty buckets
 * are omitted; the Completed group is handled separately by the page (it is
 * collapsed, restored via checkbox and comes from its own query).
 */
export function buildTaskBuckets(openRows: TaskRow[], day: DashboardDay): TaskBucket[] {
  const todayStartMs = Date.parse(day.todayStartIso);
  const tomorrowStartMs = Date.parse(day.tomorrowStartIso);
  const grouped = new Map<TaskBucketKind, TaskRow[]>([
    ['overdue', []],
    ['today', []],
    ['upcoming', []],
    ['no-date', []],
  ]);

  for (const task of openRows) {
    const kind = taskBucketKind(task, todayStartMs, tomorrowStartMs);
    if (kind === null) continue; // completed/cancelled (or completion in flight)
    grouped.get(kind)?.push(task);
  }

  const buckets: TaskBucket[] = [];
  for (const kind of ['overdue', 'today', 'upcoming', 'no-date'] as const) {
    const rows = grouped.get(kind) ?? [];
    if (rows.length === 0) continue;
    rows.sort(kind === 'no-date' ? compareUndatedTasks : compareDatedTasks);
    buckets.push({ kind, title: TASK_BUCKET_TITLES[kind], rows });
  }
  return buckets;
}
