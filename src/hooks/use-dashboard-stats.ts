import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { dashboardKeys, logQueryError } from './use-dashboard-shared';

/**
 * Dashboard stat-tile counts (dashboard.md §4 StatTile) — independent
 * `head: true` + `count: 'exact'` queries so PostgREST returns only the
 * integer count. Counts are exact integers, safe as JS numbers; money NEVER
 * travels this path (see use-dashboard-money.ts — aggregates stay in SQL).
 * Every query is organization-scoped explicitly and respects soft deletes
 * where the column exists (tasks, clients — projects has none).
 */

function useOrgCount(
  organizationId: string | undefined,
  keyFor: (orgId: string) => readonly unknown[],
  scope: string,
  build: (orgId: string) => PromiseLike<{ count: number | null; error: unknown }>,
) {
  return useQuery<number, Error>({
    // Disabled queries never fetch; the key placeholder only avoids a crash.
    queryKey: keyFor(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { count, error } = await build(organizationId);
        if (error) throw error;
        return count ?? 0; // count:'exact' with head:true always yields a number
      } catch (cause) {
        throw logQueryError(scope, cause);
      }
    },
  });
}

/** Open tasks = status not completed/cancelled, not soft-deleted. */
export function useDashboardOpenTasksCount(organizationId: string | undefined) {
  return useOrgCount(
    organizationId,
    dashboardKeys.openTasksCount,
    'open-tasks',
    async (orgId) =>
      supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .is('deleted_at', null)
        .not('status', 'in', '(completed,cancelled)'),
  );
}

/** Active projects (no deleted_at column on projects). */
export function useDashboardActiveProjectsCount(organizationId: string | undefined) {
  return useOrgCount(
    organizationId,
    dashboardKeys.activeProjectsCount,
    'active-projects-count',
    async (orgId) =>
      supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .eq('status', 'active'),
  );
}

/** Active clients, not soft-deleted. */
export function useDashboardActiveClientsCount(organizationId: string | undefined) {
  return useOrgCount(
    organizationId,
    dashboardKeys.activeClientsCount,
    'active-clients-count',
    async (orgId) =>
      supabase
        .from('clients')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .eq('status', 'active')
        .is('deleted_at', null),
  );
}
