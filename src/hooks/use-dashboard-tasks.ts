import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { dashboardKeys, logQueryError } from './use-dashboard-shared';

/**
 * Dashboard task lists (docs/design/pages/dashboard.md §4 TaskRow, §8).
 *
 * Known limitation (audit F5, documented): `tasks` has no client/project link
 * columns and `task_assignees.user_id` FKs to `auth.users` — PostgREST cannot
 * embed profiles through it. So assignee rows are fetched org-wide
 * (independent query), profile display names are fetched in a second,
 * data-dependent query keyed by the assignee ids, and everything is merged
 * client-side. A profiles failure degrades rows to no-name (logged, best
 * effort) — it never fails the section on its own.
 *
 * Day boundaries arrive as org-timezone ISO instants (see use-dashboard-day.ts):
 * overdue = due_at < start of today; today = [today 00:00, tomorrow 00:00);
 * upcoming = [tomorrow 00:00, today+7d 00:00) — all org-local, status open,
 * soft-deleted tasks excluded. Completion updates are optimistic with
 * rollback; `updated_at`/`updated_by` are set explicitly (app-managed, F6).
 */

/** Exactly the columns the task-list queries select (keep in sync). */
export interface TaskListRow {
  id: string;
  organization_id: string;
  title: string;
  status: string;
  priority: string;
  task_type: string;
  due_at: string | null;
  sort_order: number;
  completed_at: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface TaskAssignee {
  userId: string;
  fullName: string | null;
  email: string | null;
}

export interface DashboardTask {
  task: TaskListRow;
  assignees: TaskAssignee[];
}

export interface DashboardTasksSection {
  tasks: DashboardTask[];
  /** Exact open-task count in the window (may exceed the fetched rows). */
  total: number | null;
  isLoading: boolean;
  /** True once every underlying read for this section succeeded. */
  isSuccess: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

/** Optimistic-update shape of the tasks queries in the react-query cache. */
export interface DashboardTasksPage {
  tasks: TaskListRow[];
  total: number | null;
}

const TASK_COLUMNS =
  'id,organization_id,title,status,priority,task_type,due_at,sort_order,completed_at,updated_at,updated_by';

interface RangeOptions {
  /** Today orders by sort_order, due_at (spec §8); upcoming by due_at. */
  orderBySortOrder: boolean;
  limit: number;
}

function useTasksWithAssignees(
  organizationId: string | undefined,
  rangeFromIso: string,
  rangeToIso: string,
  options: RangeOptions,
  scope: 'tasks-today' | 'tasks-upcoming',
): DashboardTasksSection {
  const tasksQuery = useQuery<DashboardTasksPage, Error>({
    queryKey:
      scope === 'tasks-today'
        ? dashboardKeys.tasksToday(organizationId ?? 'unknown', rangeFromIso)
        : dashboardKeys.tasksUpcoming(organizationId ?? 'unknown', rangeFromIso),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        let query = supabase
          .from('tasks')
          .select(TASK_COLUMNS, { count: 'exact' })
          .eq('organization_id', organizationId)
          .is('deleted_at', null)
          .not('status', 'in', '(completed,cancelled)')
          .gte('due_at', rangeFromIso)
          .lt('due_at', rangeToIso)
          .limit(options.limit);
        query = options.orderBySortOrder
          ? query.order('sort_order', { ascending: true }).order('due_at', { ascending: true })
          : query.order('due_at', { ascending: true });
        const { data, count, error } = await query;
        if (error) throw error;
        return { tasks: (data ?? []) as TaskListRow[], total: count ?? null };
      } catch (cause) {
        throw logQueryError(scope, cause);
      }
    },
  });

  const assigneesQuery = useQuery({
    queryKey: dashboardKeys.orgAssignees(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('task_assignees')
          .select('task_id,user_id')
          .eq('organization_id', organizationId)
          .is('removed_at', null);
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logQueryError('org-assignees', cause);
      }
    },
  });

  const profileIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of assigneesQuery.data ?? []) ids.add(row.user_id);
    return [...ids].sort();
  }, [assigneesQuery.data]);

  const profilesQuery = useQuery({
    queryKey: dashboardKeys.profiles(organizationId ?? 'unknown', profileIds.join(',')),
    enabled: organizationId !== undefined && profileIds.length > 0,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id,full_name,email')
          .in('id', profileIds);
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logQueryError('profiles', cause);
      }
    },
  });

  // Best-effort enrichment: names are secondary metadata, rows still render.
  useEffect(() => {
    if (profilesQuery.isError) {
      logQueryError('profiles (non-fatal)', profilesQuery.error);
    }
  }, [profilesQuery.isError, profilesQuery.error]);

  const merged = useMemo<DashboardTask[]>(() => {
    const tasks = tasksQuery.data?.tasks;
    if (!tasks) return [];
    const profileById = new Map<string, TaskAssignee>();
    for (const row of profilesQuery.data ?? []) {
      profileById.set(row.id, { userId: row.id, fullName: row.full_name, email: row.email });
    }
    const userIdsByTask = new Map<string, string[]>();
    for (const row of assigneesQuery.data ?? []) {
      const ids = userIdsByTask.get(row.task_id) ?? [];
      ids.push(row.user_id);
      userIdsByTask.set(row.task_id, ids);
    }
    return tasks
      .filter((task) => task.status !== 'completed' && task.status !== 'cancelled')
      .map((task) => ({
        task,
        assignees: (userIdsByTask.get(task.id) ?? [])
          .map((userId) => profileById.get(userId))
          .filter((assignee): assignee is TaskAssignee => assignee !== undefined),
      }));
  }, [tasksQuery.data, assigneesQuery.data, profilesQuery.data]);

  const refetch = (): void => {
    void tasksQuery.refetch();
    void assigneesQuery.refetch();
    void profilesQuery.refetch();
  };

  const profilesPending =
    profileIds.length > 0 &&
    profilesQuery.isPending &&
    profilesQuery.fetchStatus !== 'idle';

  return {
    tasks: merged,
    total: tasksQuery.data?.total ?? null,
    isLoading: tasksQuery.isLoading || assigneesQuery.isLoading || profilesPending,
    isSuccess:
      tasksQuery.isSuccess &&
      assigneesQuery.isSuccess &&
      (profileIds.length === 0 || profilesQuery.isSuccess),
    isError: tasksQuery.isError || assigneesQuery.isError,
    error: tasksQuery.error ?? assigneesQuery.error,
    refetch,
  };
}

/** Overdue = due_at before org-local start of today, status still open. */
export function useDashboardOverdueCount(organizationId: string | undefined, todayStartIso: string) {
  return useQuery<number, Error>({
    queryKey: dashboardKeys.overdueCount(organizationId ?? 'unknown', todayStartIso),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { count, error } = await supabase
          .from('tasks')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', organizationId)
          .is('deleted_at', null)
          .not('status', 'in', '(completed,cancelled)')
          .lt('due_at', todayStartIso);
        if (error) throw error;
        return count ?? 0;
      } catch (cause) {
        throw logQueryError('overdue-count', cause);
      }
    },
  });
}

/** Tasks due today (org-local), limit 5 — spec §8 "limit ~5 per section". */
export function useDashboardTodayTasks(
  organizationId: string | undefined,
  todayStartIso: string,
  tomorrowStartIso: string,
): DashboardTasksSection {
  return useTasksWithAssignees(
    organizationId,
    todayStartIso,
    tomorrowStartIso,
    { orderBySortOrder: true, limit: 5 },
    'tasks-today',
  );
}

/** Deadlines in [tomorrow, today+7d), org-local, ordered by due_at. */
export function useDashboardUpcomingTasks(
  organizationId: string | undefined,
  tomorrowStartIso: string,
  weekEndIso: string,
): DashboardTasksSection {
  return useTasksWithAssignees(
    organizationId,
    tomorrowStartIso,
    weekEndIso,
    { orderBySortOrder: false, limit: 5 },
    'tasks-upcoming',
  );
}

export interface CompleteTaskState {
  complete: (taskId: string) => void;
  /** The single task id currently being completed, or null when idle. */
  completingId: string | null;
  isCompleting: boolean;
  /** Inline copy shown near the Today list after a failed completion. */
  inlineError: string | null;
  dismissInlineError: () => void;
}

/**
 * Marks a Today task completed — optimistic with rollback. The update writes
 * `status`, `completed_at`, `updated_by` and `updated_at` (app-managed, no
 * trigger; audit F6) and explicitly scopes by `organization_id`. On settle
 * both dashboard and tasks caches invalidate from fresh server truth.
 */
export function useDashboardCompleteTask(options: {
  organizationId: string | undefined;
  userId: string | undefined;
  todayStartIso: string;
}): CompleteTaskState {
  const { organizationId, userId, todayStartIso } = options;
  const queryClient = useQueryClient();
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (taskId: string) => {
      if (!organizationId || !userId) {
        throw new Error('Workspace or user is not loaded yet.');
      }
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('tasks')
        .update({
          status: 'completed',
          completed_at: nowIso,
          updated_by: userId,
          updated_at: nowIso,
        })
        .eq('id', taskId)
        .eq('organization_id', organizationId);
      if (error) throw error;
    },
    onMutate: async (taskId: string) => {
      const orgKey = organizationId ?? 'unknown';
      const todayKey = dashboardKeys.tasksToday(orgKey, todayStartIso);
      const openCountKey = dashboardKeys.openTasksCount(orgKey);

      setCompletingId(taskId);
      setInlineError(null);

      await Promise.all([
        queryClient.cancelQueries({ queryKey: todayKey }),
        queryClient.cancelQueries({ queryKey: openCountKey }),
      ]);

      const previousToday = queryClient.getQueryData<DashboardTasksPage>(todayKey);
      const previousOpenCount = queryClient.getQueryData<number>(openCountKey);

      const nowIso = new Date().toISOString();
      queryClient.setQueryData<DashboardTasksPage>(todayKey, (old) => {
        if (!old) return old;
        const foundOpen = old.tasks.some(
          (task) => task.id === taskId && task.status !== 'completed' && task.status !== 'cancelled',
        );
        return {
          ...old,
          total:
            foundOpen && old.total !== null ? Math.max(0, old.total - 1) : old.total,
          tasks: old.tasks.map((task) =>
            task.id === taskId
              ? {
                  ...task,
                  status: 'completed',
                  completed_at: nowIso,
                  updated_by: userId ?? task.updated_by,
                  updated_at: nowIso,
                }
              : task,
          ),
        };
      });

      if (typeof previousOpenCount === 'number') {
        queryClient.setQueryData<number>(openCountKey, Math.max(0, previousOpenCount - 1));
      }

      return { previousToday, previousOpenCount, todayKey, openCountKey };
    },
    onError: (error: Error, _taskId: string, context) => {
      if (context?.previousToday !== undefined) {
        queryClient.setQueryData<DashboardTasksPage>(context.todayKey, context.previousToday);
      }
      if (context?.previousOpenCount !== undefined) {
        queryClient.setQueryData<number>(context.openCountKey, context.previousOpenCount);
      }
      logQueryError('complete-task', error);
      setInlineError("Couldn't mark the task complete — it's still open. Try again.");
    },
    onSettled: () => {
      setCompletingId(null);
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });

  return {
    complete: (taskId: string) => mutation.mutate(taskId),
    completingId,
    isCompleting: mutation.isPending,
    inlineError,
    dismissInlineError: () => setInlineError(null),
  };
}
