import { normalizeSupabaseError, nowIso } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  resolveFounderLiveAvailability,
  type AvailabilityEntryLike,
} from '@/schemas/availability.schema';
import type { AvailabilityStatus } from '@/schemas/enums';

export interface FounderActiveProjectSummary {
  id: string;
  name: string;
  due_date: string | null;
}

export interface FounderWorkloadSummary {
  userId: string;
  openTaskCount: number;
  overdueTaskCount: number;
  activeProjects: FounderActiveProjectSummary[];
  liveAvailability: AvailabilityStatus;
  activeBlockReason: string | null;
  activeBlockEndsAt: string | null;
}

/**
 * Loads live workload & availability metrics for the workspace's two peer
 * founders in one parallel batched wave (zero N+1, zero `SELECT *`).
 */
export async function getFounderWorkloads(
  organizationId: string,
  memberIds: readonly string[],
): Promise<Record<string, FounderWorkloadSummary>> {
  const result: Record<string, FounderWorkloadSummary> = {};
  for (const id of memberIds) {
    result[id] = {
      userId: id,
      openTaskCount: 0,
      overdueTaskCount: 0,
      activeProjects: [],
      liveAvailability: 'available',
      activeBlockReason: null,
      activeBlockEndsAt: null,
    };
  }

  if (memberIds.length === 0) return result;

  try {
    const now = nowIso();
    const nowMs = Date.parse(now);

    const [tasksRes, assigneesRes, projectsRes, projectMembersRes, availabilityRes] =
      await Promise.all([
        supabase
          .from('tasks')
          .select('id, due_at, status')
          .eq('organization_id', organizationId)
          .is('deleted_at', null)
          .not('status', 'in', '(completed,cancelled)'),
        supabase
          .from('task_assignees')
          .select('task_id, user_id')
          .eq('organization_id', organizationId)
          .is('removed_at', null)
          .in('user_id', [...memberIds]),
        supabase
          .from('projects')
          .select('id, name, due_date, status')
          .eq('organization_id', organizationId)
          .eq('status', 'active'),
        supabase
          .from('project_members')
          .select('project_id, user_id')
          .eq('organization_id', organizationId)
          .in('user_id', [...memberIds]),
        supabase
          .from('availability_entries')
          .select('id, user_id, status, starts_at, ends_at, all_day, reason')
          .eq('organization_id', organizationId)
          .gte('ends_at', now),
      ]);

    if (tasksRes.error) throw tasksRes.error;
    if (assigneesRes.error) throw assigneesRes.error;
    if (projectsRes.error) throw projectsRes.error;
    if (projectMembersRes.error) throw projectMembersRes.error;
    if (availabilityRes.error) throw availabilityRes.error;

    const openTaskById = new Map((tasksRes.data ?? []).map((t) => [t.id, t]));
    const activeProjectById = new Map((projectsRes.data ?? []).map((p) => [p.id, p]));

    // Deduplicate (user_id, task_id) assignments
    const countedTasksByUser = new Map<string, Set<string>>();
    for (const row of assigneesRes.data ?? []) {
      const task = openTaskById.get(row.task_id);
      const summary = result[row.user_id];
      if (!task || !summary) continue;

      let seen = countedTasksByUser.get(row.user_id);
      if (!seen) {
        seen = new Set<string>();
        countedTasksByUser.set(row.user_id, seen);
      }
      if (seen.has(task.id)) continue;
      seen.add(task.id);

      summary.openTaskCount += 1;
      if (task.due_at && Date.parse(task.due_at) < nowMs) {
        summary.overdueTaskCount += 1;
      }
    }

    // Deduplicate active projects per founder
    const countedProjectsByUser = new Map<string, Set<string>>();
    for (const row of projectMembersRes.data ?? []) {
      const proj = activeProjectById.get(row.project_id);
      const summary = result[row.user_id];
      if (!proj || !summary) continue;

      let seen = countedProjectsByUser.get(row.user_id);
      if (!seen) {
        seen = new Set<string>();
        countedProjectsByUser.set(row.user_id, seen);
      }
      if (seen.has(proj.id)) continue;
      seen.add(proj.id);

      summary.activeProjects.push({
        id: proj.id,
        name: proj.name,
        due_date: proj.due_date,
      });
    }

    // Resolve live availability for each founder
    const entries = (availabilityRes.data ?? []) as AvailabilityEntryLike[];
    for (const id of memberIds) {
      const summary = result[id]!;
      const live = resolveFounderLiveAvailability(entries, id, nowMs);
      summary.liveAvailability = live.status;
      summary.activeBlockReason = live.activeEntry?.reason ?? null;
      summary.activeBlockEndsAt = live.activeEntry?.ends_at ?? null;
    }

    return result;
  } catch (cause) {
    throw normalizeSupabaseError(cause);
  }
}
