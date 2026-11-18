import type { PostgrestError } from '@supabase/supabase-js';

import { queryKeys } from '@/lib/api';

/**
 * Shared plumbing for the Dashboard data hooks (docs/design/pages/dashboard.md):
 * query keys (module prefix per src/lib/query-client.ts), and error helpers so
 * every section can render its own honest error state — never fake zeros.
 */

/**
 * Query keys for every Dashboard query. Sections include the org-local day
 * boundary they were computed against so the data rolls over at org midnight
 * even within the 30s staleTime window.
 */
export const dashboardKeys = {
  all: ['dashboard'] as const,
  openTasksCount: (orgId: string) => ['dashboard', 'stats', 'open-tasks', orgId] as const,
  activeProjectsCount: (orgId: string) => ['dashboard', 'stats', 'active-projects', orgId] as const,
  activeClientsCount: (orgId: string) => ['dashboard', 'stats', 'active-clients', orgId] as const,
  monthIncome: (orgId: string) => ['dashboard', 'income-month', orgId] as const,
  recentTransactions: (orgId: string) => ['dashboard', 'recent-transactions', orgId] as const,
  activeGoal: (orgId: string) => ['dashboard', 'active-goal', orgId] as const,
  unreadNotifications: (orgId: string, userId: string) =>
    queryKeys.notifications.unreadCount(orgId, userId),
  overdueCount: (orgId: string, todayStartIso: string) =>
    ['dashboard', 'overdue-count', orgId, todayStartIso] as const,
  tasksToday: (orgId: string, todayStartIso: string) =>
    ['dashboard', 'tasks-today', orgId, todayStartIso] as const,
  tasksUpcoming: (orgId: string, tomorrowStartIso: string) =>
    ['dashboard', 'tasks-upcoming', orgId, tomorrowStartIso] as const,
  activeProjects: (orgId: string) => ['dashboard', 'active-projects', orgId] as const,
  activeClientNames: (orgId: string) => ['dashboard', 'client-names', orgId] as const,
  projectProgress: (orgId: string, projectIds: string) =>
    ['dashboard', 'project-progress', orgId, projectIds] as const,
  orgAssignees: (orgId: string) => ['dashboard', 'assignees', orgId] as const,
  /** Profile names for the given assignee user ids (postgrest can't embed them). */
  profiles: (orgId: string, userIds: string) =>
    ['dashboard', 'profiles', orgId, userIds] as const,
};

/** Logs the failure for diagnostics (message + code only, never row data). */
export function logQueryError(scope: string, cause: unknown): Error {
  const message = cause instanceof Error ? cause.message : String(cause);
  console.error(`[dashboard] ${scope} failed:`, message);
  return cause instanceof Error ? cause : new Error(message);
}

/**
 * User-facing copy for a failed section. Never raw driver text in the UI —
 * a short generic line; details stay in the console for debugging.
 */
export function sectionFailureCopy(scope: string): string {
  const labels: Record<string, string> = {
    'open-tasks': 'Open tasks count',
    'active-projects-count': 'Active projects count',
    'active-clients-count': 'Active clients count',
    'income-month': 'Income received this month',
    'recent-transactions': 'Recent transactions',
    'active-goal': 'Active money goal',
    'overdue-count': 'Overdue tasks',
    'tasks-today': "Today's tasks",
    'tasks-upcoming': 'Upcoming deadlines',
    'active-projects': 'Active projects',
    'client-names': 'Client names',
    'org-assignees': 'Task assignees',
    'unread-notifications': 'Unread notifications',
    'focus-banner': "Today's focus",
  };
  const label = labels[scope];
  return label ? `${label} couldn't be loaded.` : 'This section couldn’t be loaded.';
}

/** Narrow `unknown` to a PostgrestError-ish shape for logging/copy only. */
export function describeDbError(cause: unknown): string {
  const pg = cause as Partial<PostgrestError> | null;
  if (pg && typeof pg === 'object' && typeof pg.message === 'string') return pg.message;
  if (cause instanceof Error) return cause.message;
  return 'Unknown error';
}
