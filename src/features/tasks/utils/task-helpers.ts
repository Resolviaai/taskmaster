import {
  addDaysKey,
  orgDateKey,
  orgMidnightMs,
  safeTimeZone,
} from '@/hooks/use-dashboard-day';
import {
  sortByPriorityEvaluation,
  type PriorityEvaluation,
} from '@/lib/priority-engine';
import type {
  AiPriorityLevel,
  ClientStatus,
  TaskPriority,
  TaskStatus,
} from '@/schemas/enums';
import type {
  TaskFilterChip,
  TaskSortMode,
} from '@/schemas/tasks.schema';
import {
  evaluateWorkspaceTask,
  type AvailabilityEntryRow,
  type FounderMember,
  type TaskRow,
  type TasksWorkspaceData,
} from '@/services/tasks.service';

/* ========================================================================== */
/* Types                                                                      */
/* ========================================================================== */

export type TaskBucketKey = 'overdue' | 'today' | 'upcoming' | 'no_date' | 'completed';

export interface OrgDayBoundaries {
  timeZone: string;
  todayKey: string;
  tomorrowKey: string;
  todayStartMs: number;
  tomorrowStartMs: number;
  afterTomorrowStartMs: number;
}

export interface EnrichedTask {
  task: TaskRow;
  assignees: FounderMember[];
  clientName: string | null;
  clientStatus: ClientStatus | null;
  projectName: string | null;
  blockedByCount: number;
  blockedByTaskIds: string[];
  downstreamDependencyCount: number;
  subtaskCount: number;
  completedSubtaskCount: number;
  unavailableEntries: AvailabilityEntryRow[];
  unavailableHours: number;
  evaluation: PriorityEvaluation;
}

export interface TaskFilterCriteria {
  chip: TaskFilterChip;
  currentUserId: string | null;
  search: string;
  statusFilter: TaskStatus | 'all';
  priorityFilter: TaskPriority | 'all';
  aiLevelFilter: AiPriorityLevel | 'escalated' | 'all';
  clientFilter: string | 'all';
  sortMode: TaskSortMode;
}

export interface TaskBucketGroup {
  key: TaskBucketKey;
  label: string;
  tasks: EnrichedTask[];
  defaultCollapsed: boolean;
}

export interface KanbanColumnSpec {
  id: 'inbox' | 'todo' | 'in_progress' | 'blocked_waiting' | 'completed';
  label: string;
  statuses: readonly TaskStatus[];
  dropStatus: TaskStatus;
}

export const KANBAN_COLUMNS: readonly KanbanColumnSpec[] = [
  { id: 'inbox', label: 'Inbox', statuses: ['inbox'], dropStatus: 'inbox' },
  { id: 'todo', label: 'To do', statuses: ['todo'], dropStatus: 'todo' },
  { id: 'in_progress', label: 'In progress', statuses: ['in_progress'], dropStatus: 'in_progress' },
  {
    id: 'blocked_waiting',
    label: 'Blocked / Waiting',
    statuses: ['blocked', 'waiting'],
    dropStatus: 'blocked',
  },
  { id: 'completed', label: 'Completed', statuses: ['completed'], dropStatus: 'completed' },
] as const;

/* ========================================================================== */
/* Timezone-Safe Boundaries                                                   */
/* ========================================================================== */

export function getOrgDayBoundaries(
  timeZone: string | null | undefined,
  now: Date = new Date(),
): OrgDayBoundaries {
  const resolved = safeTimeZone(timeZone ?? 'Asia/Kolkata');
  const todayKey = orgDateKey(resolved, now);
  const tomorrowKey = addDaysKey(todayKey, 1);
  const afterTomorrowKey = addDaysKey(todayKey, 2);

  return {
    timeZone: resolved,
    todayKey,
    tomorrowKey,
    todayStartMs: orgMidnightMs(resolved, todayKey),
    tomorrowStartMs: orgMidnightMs(resolved, tomorrowKey),
    afterTomorrowStartMs: orgMidnightMs(resolved, afterTomorrowKey),
  };
}

export function isTaskOpen(status: string): boolean {
  return status !== 'completed' && status !== 'cancelled';
}

export function getTaskBucket(
  task: Pick<TaskRow, 'status' | 'due_at'>,
  boundaries: OrgDayBoundaries,
): TaskBucketKey {
  if (task.status === 'completed') return 'completed';
  if (!isTaskOpen(task.status)) return 'no_date';
  if (!task.due_at) return 'no_date';

  const dueMs = Date.parse(task.due_at);
  if (!Number.isFinite(dueMs)) return 'no_date';

  if (dueMs < boundaries.todayStartMs) return 'overdue';
  if (dueMs < boundaries.tomorrowStartMs) return 'today';
  return 'upcoming';
}

/* ========================================================================== */
/* Founder Availability Overlap                                               */
/* ========================================================================== */

const MS_PER_HOUR = 3_600_000;

/**
 * Computes unavailability entries and overlapping hours for assigned founders
 * between `now` and `dueAt` (or overlapping the due date itself).
 */
export function computeAssigneeUnavailability(
  assigneeUserIds: readonly string[],
  availability: readonly AvailabilityEntryRow[],
  dueAt: string | null,
  now: Date = new Date(),
): { entries: AvailabilityEntryRow[]; hours: number } {
  if (assigneeUserIds.length === 0 || availability.length === 0) {
    return { entries: [], hours: 0 };
  }

  const userSet = new Set(assigneeUserIds);
  const nowMs = now.getTime();
  const dueMs = dueAt ? Date.parse(dueAt) : Number.NaN;
  const hasDue = Number.isFinite(dueMs);

  const matching: AvailabilityEntryRow[] = [];
  let totalHours = 0;

  for (const entry of availability) {
    if (entry.status !== 'unavailable') continue;
    if (!userSet.has(entry.user_id)) continue;

    const startMs = Date.parse(entry.starts_at);
    const endMs = Date.parse(entry.ends_at);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;

    if (hasDue) {
      const windowStart = Math.min(nowMs, dueMs);
      const windowEnd = Math.max(nowMs, dueMs);
      const overlapStart = Math.max(windowStart, startMs);
      const overlapEnd = Math.min(windowEnd, endMs);
      const coversDuePoint = startMs <= dueMs && dueMs <= endMs;

      if (overlapEnd > overlapStart || coversDuePoint) {
        matching.push(entry);
        if (overlapEnd > overlapStart) {
          totalHours += (overlapEnd - overlapStart) / MS_PER_HOUR;
        }
      }
    } else if (startMs <= nowMs && nowMs <= endMs) {
      // Currently unavailable when task has no due date
      matching.push(entry);
      totalHours += Math.max(0, (endMs - nowMs) / MS_PER_HOUR);
    }
  }

  return {
    entries: matching,
    hours: Math.round(totalHours * 10) / 10,
  };
}

/* ========================================================================== */
/* Workspace Enrichment                                                       */
/* ========================================================================== */

export function enrichWorkspaceTasks(
  workspace: TasksWorkspaceData,
  now: Date = new Date(),
): EnrichedTask[] {
  const founderById = new Map<string, FounderMember>();
  for (const f of workspace.founders) {
    founderById.set(f.userId, f);
  }

  const clientById = new Map<string, { name: string; status: ClientStatus }>();
  for (const c of workspace.clients) {
    clientById.set(c.id, { name: c.name, status: c.status });
  }

  const projectById = new Map<string, string>();
  for (const p of workspace.projects) {
    projectById.set(p.id, p.name);
  }

  const taskById = new Map<string, TaskRow>();
  const subtaskTotals = new Map<string, { total: number; done: number }>();

  for (const t of workspace.tasks) {
    taskById.set(t.id, t);
    if (t.parent_task_id) {
      const current = subtaskTotals.get(t.parent_task_id) ?? { total: 0, done: 0 };
      current.total += 1;
      if (t.status === 'completed') current.done += 1;
      subtaskTotals.set(t.parent_task_id, current);
    }
  }

  const assigneesByTask = new Map<string, FounderMember[]>();
  for (const row of workspace.assignees) {
    if (row.removed_at) continue;
    const list = assigneesByTask.get(row.task_id) ?? [];
    const member = founderById.get(row.user_id) ?? {
      userId: row.user_id,
      fullName: null,
      email: null,
      avatarUrl: null,
      role: 'founder',
    };
    if (!list.some((m) => m.userId === member.userId)) {
      list.push(member);
    }
    assigneesByTask.set(row.task_id, list);
  }

  const blockedByMap = new Map<string, string[]>();
  const downstreamCountMap = new Map<string, number>();

  for (const dep of workspace.dependencies) {
    const prereq = taskById.get(dep.depends_on_task_id);
    if (prereq && isTaskOpen(prereq.status)) {
      const list = blockedByMap.get(dep.task_id) ?? [];
      list.push(dep.depends_on_task_id);
      blockedByMap.set(dep.task_id, list);
    }

    const dependent = taskById.get(dep.task_id);
    if (dependent && isTaskOpen(dependent.status)) {
      downstreamCountMap.set(
        dep.depends_on_task_id,
        (downstreamCountMap.get(dep.depends_on_task_id) ?? 0) + 1,
      );
    }
  }

  return workspace.tasks.map((task) => {
    const assignees = assigneesByTask.get(task.id) ?? [];
    const clientInfo = task.client_id ? clientById.get(task.client_id) : undefined;
    const projectName = task.project_id ? (projectById.get(task.project_id) ?? null) : null;
    const blockedByTaskIds = blockedByMap.get(task.id) ?? [];
    const downstreamDependencyCount = downstreamCountMap.get(task.id) ?? 0;
    const subStats = subtaskTotals.get(task.id) ?? { total: 0, done: 0 };

    const unavailability = computeAssigneeUnavailability(
      assignees.map((a) => a.userId),
      workspace.availability,
      task.due_at,
      now,
    );

    const evaluation = evaluateWorkspaceTask({
      task,
      clientStatus: clientInfo?.status ?? null,
      downstreamDependencyCount,
      assigneeUnavailableHours: unavailability.hours,
      now,
    });

    return {
      task,
      assignees,
      clientName: clientInfo?.name ?? null,
      clientStatus: clientInfo?.status ?? null,
      projectName,
      blockedByCount: blockedByTaskIds.length,
      blockedByTaskIds,
      downstreamDependencyCount,
      subtaskCount: subStats.total,
      completedSubtaskCount: subStats.done,
      unavailableEntries: unavailability.entries,
      unavailableHours: unavailability.hours,
      evaluation,
    };
  });
}

/* ========================================================================== */
/* Filtering, Counts, Sorting & Bucketing                                     */
/* ========================================================================== */

function matchesMyTasks(item: EnrichedTask, currentUserId: string | null): boolean {
  if (!isTaskOpen(item.task.status)) return false;
  if (!currentUserId) return true;
  if (item.assignees.some((a) => a.userId === currentUserId)) return true;
  // Unassigned tasks created by the signed-in founder stay visible in My Tasks
  return item.assignees.length === 0 && item.task.created_by === currentUserId;
}

export function computeTaskChipCounts(
  items: readonly EnrichedTask[],
  currentUserId: string | null,
  boundaries: OrgDayBoundaries,
): Record<TaskFilterChip, number> {
  const topLevel = items.filter((item) => !item.task.parent_task_id);
  const counts: Record<TaskFilterChip, number> = {
    my: 0,
    shared: 0,
    today: 0,
    overdue: 0,
    upcoming: 0,
    inbox: 0,
    completed: 0,
  };

  for (const item of topLevel) {
    const bucket = getTaskBucket(item.task, boundaries);
    if (matchesMyTasks(item, currentUserId)) counts.my += 1;
    if (isTaskOpen(item.task.status)) counts.shared += 1;
    if (bucket === 'today') counts.today += 1;
    if (bucket === 'overdue') counts.overdue += 1;
    if (bucket === 'upcoming') counts.upcoming += 1;
    if (item.task.status === 'inbox') counts.inbox += 1;
    if (item.task.status === 'completed') counts.completed += 1;
  }

  return counts;
}

const PRIORITY_WEIGHT: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function sortEnrichedTasks(
  items: readonly EnrichedTask[],
  sortMode: TaskSortMode,
): EnrichedTask[] {
  if (sortMode === 'ai_priority') {
    const wrapped = items.map((item) => ({
      id: item.task.id,
      dueAt: item.task.due_at,
      createdAt: item.task.created_at,
      evaluation: item.evaluation,
      item,
    }));
    return sortByPriorityEvaluation(wrapped).map((w) => w.item);
  }

  return [...items].sort((a, b) => {
    if (sortMode === 'manual' && a.task.sort_order !== b.task.sort_order) {
      return a.task.sort_order - b.task.sort_order;
    }

    const aDue = a.task.due_at ? Date.parse(a.task.due_at) : Number.POSITIVE_INFINITY;
    const bDue = b.task.due_at ? Date.parse(b.task.due_at) : Number.POSITIVE_INFINITY;
    if (aDue !== bDue) return aDue - bDue;

    const aPrio = PRIORITY_WEIGHT[a.task.priority] ?? 4;
    const bPrio = PRIORITY_WEIGHT[b.task.priority] ?? 4;
    if (aPrio !== bPrio) return aPrio - bPrio;

    return Date.parse(b.task.created_at) - Date.parse(a.task.created_at);
  });
}

export function filterAndSortTasks(
  items: readonly EnrichedTask[],
  criteria: TaskFilterCriteria,
  boundaries: OrgDayBoundaries,
): EnrichedTask[] {
  const query = criteria.search.trim().toLowerCase();

  // Top-level tasks populate the main list & board (subtasks live inside detail)
  const filtered = items.filter((item) => {
    if (item.task.parent_task_id) return false;

    const bucket = getTaskBucket(item.task, boundaries);

    // Chip filter
    switch (criteria.chip) {
      case 'my':
        if (!matchesMyTasks(item, criteria.currentUserId)) return false;
        break;
      case 'shared':
        if (!isTaskOpen(item.task.status)) return false;
        break;
      case 'today':
        if (bucket !== 'today') return false;
        break;
      case 'overdue':
        if (bucket !== 'overdue') return false;
        break;
      case 'upcoming':
        if (bucket !== 'upcoming') return false;
        break;
      case 'inbox':
        if (item.task.status !== 'inbox') return false;
        break;
      case 'completed':
        if (item.task.status !== 'completed') return false;
        break;
    }

    if (criteria.statusFilter !== 'all' && item.task.status !== criteria.statusFilter) {
      return false;
    }

    if (criteria.priorityFilter !== 'all' && item.task.priority !== criteria.priorityFilter) {
      return false;
    }

    if (criteria.aiLevelFilter === 'escalated') {
      if (
        item.evaluation.escalationState !== 'escalated' &&
        item.evaluation.escalationState !== 'overdue' &&
        item.evaluation.escalationState !== 'at_risk'
      ) {
        return false;
      }
    } else if (
      criteria.aiLevelFilter !== 'all' &&
      item.evaluation.level !== criteria.aiLevelFilter
    ) {
      return false;
    }

    if (criteria.clientFilter !== 'all' && item.task.client_id !== criteria.clientFilter) {
      return false;
    }

    if (query.length > 0) {
      const haystack = [
        item.task.title,
        item.task.description ?? '',
        item.clientName ?? '',
        item.projectName ?? '',
        ...item.assignees.map((a) => `${a.fullName ?? ''} ${a.email ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  if (criteria.chip === 'completed') {
    return [...filtered].sort((a, b) => {
      const aDone = a.task.completed_at ? Date.parse(a.task.completed_at) : 0;
      const bDone = b.task.completed_at ? Date.parse(b.task.completed_at) : 0;
      return bDone - aDone;
    });
  }

  return sortEnrichedTasks(filtered, criteria.sortMode);
}

export function groupTasksIntoBuckets(
  items: readonly EnrichedTask[],
  boundaries: OrgDayBoundaries,
  includeCompletedFromAll?: readonly EnrichedTask[],
  chip?: TaskFilterChip,
): TaskBucketGroup[] {
  const grouped: Record<TaskBucketKey, EnrichedTask[]> = {
    overdue: [],
    today: [],
    upcoming: [],
    no_date: [],
    completed: [],
  };

  for (const item of items) {
    const bucket = getTaskBucket(item.task, boundaries);
    grouped[bucket].push(item);
  }

  // On My / Shared / Today views, optionally include collapsed Completed group
  if (
    includeCompletedFromAll &&
    chip !== 'completed' &&
    chip !== 'overdue' &&
    chip !== 'inbox' &&
    grouped.completed.length === 0
  ) {
    const completed = includeCompletedFromAll
      .filter((i) => !i.task.parent_task_id && i.task.status === 'completed')
      .sort((a, b) => {
        const aDone = a.task.completed_at ? Date.parse(a.task.completed_at) : 0;
        const bDone = b.task.completed_at ? Date.parse(b.task.completed_at) : 0;
        return bDone - aDone;
      })
      .slice(0, 20);
    grouped.completed = completed;
  }

  const order: Array<{ key: TaskBucketKey; label: string; defaultCollapsed: boolean }> = [
    { key: 'overdue', label: 'Overdue', defaultCollapsed: false },
    { key: 'today', label: 'Today', defaultCollapsed: false },
    { key: 'upcoming', label: 'Upcoming', defaultCollapsed: false },
    { key: 'no_date', label: 'No date', defaultCollapsed: false },
    {
      key: 'completed',
      label: 'Completed',
      defaultCollapsed: chip !== 'completed',
    },
  ];

  return order
    .filter((b) => grouped[b.key].length > 0)
    .map((b) => ({
      key: b.key,
      label: b.label,
      tasks: grouped[b.key],
      defaultCollapsed: b.defaultCollapsed,
    }));
}

/* ========================================================================== */
/* Date & Duration Formatting Helpers                                         */
/* ========================================================================== */

function formatTimeInZone(date: Date, timeZone: string): string {
  // Check hour & minute in 24h cycle to avoid midnight 24:00 quirks
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  if (hour === 0 && minute === 0) return '';

  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const minStr = String(minute).padStart(2, '0');
  return `${hour12}:${minStr} ${period}`;
}

export function formatTaskDueLabel(
  dueAt: string | null,
  boundaries: OrgDayBoundaries,
): string | null {
  if (!dueAt) return null;
  const ms = Date.parse(dueAt);
  if (!Number.isFinite(ms)) return null;

  const date = new Date(ms);
  const dateKey = orgDateKey(boundaries.timeZone, date);
  const timeStr = formatTimeInZone(date, boundaries.timeZone);

  if (dateKey === boundaries.todayKey) {
    return timeStr ? `Today, ${timeStr}` : 'Today';
  }
  if (dateKey === boundaries.tomorrowKey) {
    return timeStr ? `Tomorrow, ${timeStr}` : 'Tomorrow';
  }

  const dayStr = new Intl.DateTimeFormat('en-US', {
    timeZone: boundaries.timeZone,
    month: 'short',
    day: 'numeric',
  }).format(date);

  return timeStr ? `${dayStr}, ${timeStr}` : dayStr;
}

export function formatEstimatedMinutes(minutes: number | null | undefined): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function formatRelativeTimestamp(
  iso: string | null | undefined,
  timeZone: string = 'Asia/Kolkata',
): string {
  if (!iso) return 'Just now';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Just now';

  const diffMin = Math.round((Date.now() - ms) / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;

  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTimeZone(timeZone),
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
}

export function isoToDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function datetimeLocalValueToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}
