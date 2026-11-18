import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { dashboardKeys, logQueryError } from './use-dashboard-shared';

/**
 * Dashboard "Active projects" section (dashboard.md §4, §8 — as adapted in
 * §10 for the F5 limitation: projects carry NO progress column and tasks
 * cannot link to projects yet, so rows show status/priority pills + due date
 * + client monogram instead of a progress bar).
 *
 * PostgREST cannot order sensibly by the text priority column (alphabetical
 * ≠ urgent..low), so the top-3-by-priority selection is a client-side rank
 * over an org-scoped fetch — ordering logic, never money math.
 * Client names come from a separate `.in('id', …)` lookup (no embeds), which
 * is independent of the projects query — no waterfall.
 */

/** Exactly the columns the projects query selects (keep in sync). */
export interface ProjectListRow {
  id: string;
  name: string;
  status: string;
  priority: string;
  due_date: string | null;
  client_id: string | null;
}

export interface ClientNameInfo {
  name: string;
  companyName: string | null;
}

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** Top 3 active projects by priority rank (ties: earliest due date first). */
export function useDashboardActiveProjects(organizationId: string | undefined) {
  return useQuery<ProjectListRow[], Error>({
    queryKey: dashboardKeys.activeProjects(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('projects')
          .select('id,name,status,priority,due_date,client_id')
          .eq('organization_id', organizationId)
          .eq('status', 'active')
          .order('due_date', { ascending: true, nullsFirst: false })
          .limit(30); // enough to rank; the section renders the top 3
        if (error) throw error;
        return (data ?? []) as ProjectListRow[];
      } catch (cause) {
        throw logQueryError('active-projects', cause);
      }
    },
    select: (rows) => {
      const rankOf = (priority: string): number => PRIORITY_RANK[priority] ?? 4;
      return [...rows]
        .sort((a, b) => {
          const byPriority = rankOf(a.priority) - rankOf(b.priority);
          if (byPriority !== 0) return byPriority;
          // Both may be null — nulls sort last.
          if (a.due_date === b.due_date) return 0;
          if (a.due_date === null) return 1;
          if (b.due_date === null) return -1;
          return a.due_date < b.due_date ? -1 : 1;
        })
        .slice(0, 3);
    },
  });
}

/** id → client display fields (all non-deleted client statuses so active projects for prospect/paused clients still resolve). */
export function useDashboardActiveClientNames(organizationId: string | undefined) {
  return useQuery<
    Array<{ id: string; name: string; company_name: string | null }>,
    Error,
    Record<string, ClientNameInfo>
  >({
    queryKey: dashboardKeys.activeClientNames(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('clients')
          .select('id,name,company_name')
          .eq('organization_id', organizationId)
          .is('deleted_at', null);
        if (error) throw error;
        return (data ?? []) as Array<{ id: string; name: string; company_name: string | null }>;
      } catch (cause) {
        throw logQueryError('client-names', cause);
      }
    },
    select: (rows: Array<{ id: string; name: string; company_name: string | null }>) => {
      const map: Record<string, ClientNameInfo> = {};
      for (const row of rows) {
        map[row.id] = { name: row.name, companyName: row.company_name };
      }
      return map;
    },
  });
}

export interface ProjectProgressCounts {
  total: number;
  delivered: number;
}

/**
 * Delivered/total deliverable counts per project (spec §4 ProjectRow) —
 * INTEGER counts from SQL rows, used only as a display ratio (never money).
 * Keyed by the exact project-id list; disabled until ids are known. Projects
 * without deliverables simply miss from the map (no bar), and a failure
 * degrades to "no bar" too (presentational enrichment, logged — the section
 * itself doesn't fail on it).
 */
export function useDashboardProjectProgress(organizationId: string, projectIds: string[]) {
  return useQuery<Record<string, ProjectProgressCounts>, Error>({
    queryKey: dashboardKeys.projectProgress(organizationId, projectIds.join(',')),
    enabled: projectIds.length > 0,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from('project_deliverables')
          .select('project_id,status')
          .eq('organization_id', organizationId)
          .in('project_id', projectIds);
        if (error) throw error;
        const counts: Record<string, ProjectProgressCounts> = {};
        for (const row of data ?? []) {
          const entry = counts[row.project_id] ?? { total: 0, delivered: 0 };
          entry.total += 1;
          if (row.status === 'delivered') entry.delivered += 1;
          counts[row.project_id] = entry;
        }
        return counts;
      } catch (cause) {
        throw logQueryError('project-progress', cause);
      }
    },
  });
}
