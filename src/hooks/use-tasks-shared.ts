import { useEffect, useState } from 'react';
import type { QueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database, Json } from '@/types/database.types';
import { orgDateKey, type DashboardDay } from '@/hooks/use-dashboard-day';

/** Re-exported so Tasks components type the day without a second import site. */
export type { DashboardDay };

/**
 * Shared plumbing for the Tasks module (docs/design/pages/tasks.md):
 * canonical row types, query keys, org-timezone helpers, status/priority
 * labels, optimistic-cache utilities and activity-event appends.
 *
 * Conventions carried over from the Dashboard hooks:
 * - Every query is organization-scoped explicitly and respects soft deletes.
 * - `updated_at`/`updated_by` are app-managed (no DB trigger) — every UPDATE
 *   payload sets both (audit F6).
 * - `task_assignees.user_id` FKs to `auth.users`, so profiles are merged
 *   client-side (two-query pattern; PostgREST cannot embed them).
 * - `task_activity` is insert-only (RLS) — the app layer appends events; a
 *   failed append is logged as non-fatal so the user's edit is never lost.
 */

/* ------------------------------------------------------------------ */
/* Canonical row + view types                                           */
/* ------------------------------------------------------------------ */

export type TaskRow = Database['public']['Tables']['tasks']['Row'];
export type TaskAssigneeRow = Database['public']['Tables']['task_assignees']['Row'];
export type TaskCommentRow = Database['public']['Tables']['task_comments']['Row'];
export type TaskChecklistRow = Database['public']['Tables']['task_checklists']['Row'];
export type TaskChecklistItemRow = Database['public']['Tables']['task_checklist_items']['Row'];

/** Assignee display view (profile merged in client-side). */
export interface TaskAssigneeView {
  userId: string;
  fullName: string | null;
  email: string | null;
  avatarUrl: string | null;
}

/** Comment row + its author view. */
export interface TaskCommentView {
  comment: TaskCommentRow;
  author: TaskAssigneeView | null;
}

/* ------------------------------------------------------------------ */
/* Status / priority vocabulary (plain text + CHECK constraints)         */
/* ------------------------------------------------------------------ */

export const TASK_STATUSES = [
  'inbox',
  'todo',
  'in_progress',
  'blocked',
  'waiting',
  'completed',
  'cancelled',
] as const;

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

export const TASK_STATUS_LABELS: Record<string, string> = {
  inbox: 'Inbox',
  todo: 'To do',
  in_progress: 'In progress',
  blocked: 'Blocked',
  waiting: 'Waiting',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const TASK_PRIORITY_LABELS: Record<string, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

/** Statuses that leave a task "open" (spec §8 buckets/board exclude the rest). */
export function isTaskOpenStatus(status: string): boolean {
  return status !== 'completed' && status !== 'cancelled';
}

/* ------------------------------------------------------------------ */
/* Query keys — module prefix ['tasks']                                 */
/* ------------------------------------------------------------------ */

export const taskKeys = {
  all: ['tasks'] as const,
  open: (orgId: string) => ['tasks', 'open', orgId] as const,
  completed: (orgId: string) => ['tasks', 'completed', orgId] as const,
  openCount: (orgId: string) => ['tasks', 'counts', 'open', orgId] as const,
  completedCount: (orgId: string) => ['tasks', 'counts', 'completed', orgId] as const,
  assignees: (orgId: string) => ['tasks', 'assignees', orgId] as const,
  /** Profile names for the given assignee user ids (keyed by the id list). */
  profiles: (orgId: string, userIds: string) => ['tasks', 'profiles', orgId, userIds] as const,
  detail: (orgId: string, taskId: string) => ['tasks', 'detail', orgId, taskId] as const,
  subtasks: (orgId: string, taskId: string) => ['tasks', 'subtasks', orgId, taskId] as const,
  comments: (orgId: string, taskId: string) => ['tasks', 'comments', orgId, taskId] as const,
  checklist: (orgId: string, taskId: string) => ['tasks', 'checklist', orgId, taskId] as const,
  dependencies: (orgId: string, taskId: string) => ['tasks', 'dependencies', orgId, taskId] as const,
};

/** Row caps — the working surface loads the whole plate (spec §8). */
export const OPEN_TASKS_LIMIT = 500;
export const COMPLETED_TASKS_LIMIT = 100;
export const TASK_COMMENTS_LIMIT = 200;
export const TASK_CHECKLIST_ITEMS_LIMIT = 200;

/* ------------------------------------------------------------------ */
/* Error logging + user-facing copy                                     */
/* ------------------------------------------------------------------ */

/** Logs the failure for diagnostics (message only, never row data). */
export function logTaskError(scope: string, cause: unknown): Error {
  const message = cause instanceof Error ? cause.message : String(cause);
  console.error(`[tasks] ${scope} failed:`, message);
  return cause instanceof Error ? cause : new Error(message);
}

/** User-facing copy for a failed section — short, generic, honest. */
export function taskFailureCopy(scope: string): string {
  const labels: Record<string, string> = {
    'tasks-open': 'Your task list',
    'tasks-completed': 'Completed tasks',
    'tasks-counts': 'Task counts',
    'task-assignees': 'Task assignees',
    'task-profiles': 'Assignee names',
    'task-subtasks': 'Subtasks',
    'task-comments': 'Comments',
    'task-checklist': 'Checklist',
    'task-dependencies': 'Task dependencies',
    'task-detail': 'Task details',
    'task-save': 'Saving changes',
    'task-delete': 'Deleting the task',
    'task-quick-add': 'Creating the task',
  };
  const label = labels[scope];
  return label ? `${label} couldn't be loaded.` : "This section couldn't be loaded.";
}

/** Inline mutation copy — never raw driver text in the UI. */
export function taskMutationFailureCopy(fallback: string): string {
  return fallback;
}

/* ------------------------------------------------------------------ */
/* Presentation helpers (formatting only)                               */
/* ------------------------------------------------------------------ */

/** 'General' for a task_type value; empty values render ''. */
export function capitalizeLabel(value: string): string {
  return value.length === 0 ? value : value[0]!.toUpperCase() + value.slice(1);
}

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** Lower = more urgent; unknown priorities sort last (display ordering only). */
export function priorityRank(priority: string): number {
  return PRIORITY_RANK[priority] ?? 4;
}

/**
 * Overdue = due before the org-local start of today AND still open
 * (completed/cancelled tasks are never overdue).
 */
export function isTaskOverdue(
  task: Pick<TaskRow, 'due_at' | 'status'>,
  todayStartMs: number,
): boolean {
  if (!isTaskOpenStatus(task.status)) return false;
  if (task.due_at === null) return false;
  const dueMs = Date.parse(task.due_at);
  return Number.isFinite(dueMs) && dueMs < todayStartMs;
}

/** '6:00 PM' in the org timezone; null at midnight (date-only due times). */
function formatClock(instant: Date, timeZone: string): string | null {
  if (Number.isNaN(instant.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(instant);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value);
  if (hour === 0 && minute === 0) return null;
  const value = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${value('hour')}:${value('minute')} ${value('dayPeriod')}`.trim();
}

/** '13 Nov' in the org timezone. */
function formatDayNumber(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short' }).format(
    instant,
  );
}

/**
 * Meta label for any instant: "Today 6:00 PM" / "Tomorrow" / "13 Nov 6:00 PM"
 * — always in the org timezone, never the device clock.
 */
export function formatInstantMeta(iso: string | null, day: DashboardDay): string {
  if (!iso) return '';
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return '';
  const key = orgDateKey(day.timeZone, instant);
  const dayLabel =
    key === day.todayKey ? 'Today' : key === day.tomorrowKey ? 'Tomorrow' : formatDayNumber(instant, day.timeZone);
  const time = formatClock(instant, day.timeZone);
  return time ? `${dayLabel} ${time}` : dayLabel;
}

/* ------------------------------------------------------------------ */
/* Buckets + ordering (client-side; org-timezone day windows)            */
/* ------------------------------------------------------------------ */

export type TaskBucketKind = 'overdue' | 'today' | 'upcoming' | 'no-date';

export const TASK_BUCKET_TITLES: Record<TaskBucketKind, string> = {
  overdue: 'Overdue',
  today: 'Today',
  upcoming: 'Upcoming',
  'no-date': 'No date',
};

/**
 * Which open-list bucket a task belongs to. Completed/cancelled tasks are
 * never bucketed here — the Completed bucket comes from its own query.
 * Windows: overdue = due < today 00:00; today = [today, tomorrow); upcoming =
 * due >= tomorrow (everything on the plate stays visible — the spec's 7-day
 * horizon is applied by sorting, not by hiding future deadlines).
 */
export function taskBucketKind(
  task: TaskRow,
  todayStartMs: number,
  tomorrowStartMs: number,
): TaskBucketKind | null {
  if (!isTaskOpenStatus(task.status)) return null;
  if (task.due_at === null) return 'no-date';
  const dueMs = Date.parse(task.due_at);
  if (!Number.isFinite(dueMs)) return 'no-date';
  if (dueMs < todayStartMs) return 'overdue';
  if (dueMs < tomorrowStartMs) return 'today';
  return 'upcoming';
}

/** sort_order → due_at asc (no date last) → priority weight → title. */
export function compareDatedTasks(a: TaskRow, b: TaskRow): number {
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  const aDue = a.due_at === null ? Number.POSITIVE_INFINITY : Date.parse(a.due_at);
  const bDue = b.due_at === null ? Number.POSITIVE_INFINITY : Date.parse(b.due_at);
  if (aDue !== bDue) return aDue - bDue;
  const byPriority = priorityRank(a.priority) - priorityRank(b.priority);
  if (byPriority !== 0) return byPriority;
  const byTitle = a.title.localeCompare(b.title);
  return byTitle !== 0 ? byTitle : a.id.localeCompare(b.id);
}

/** No-date bucket: sort_order → priority weight → title. */
export function compareUndatedTasks(a: TaskRow, b: TaskRow): number {
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  const byPriority = priorityRank(a.priority) - priorityRank(b.priority);
  if (byPriority !== 0) return byPriority;
  const byTitle = a.title.localeCompare(b.title);
  return byTitle !== 0 ? byTitle : a.id.localeCompare(b.id);
}

/** Client-side search within the loaded org scope (title + description). */
export function matchesTaskSearch(task: Pick<TaskRow, 'title' | 'description'>, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return true;
  return (
    task.title.toLowerCase().includes(needle) ||
    (task.description ?? '').toLowerCase().includes(needle)
  );
}

/* ------------------------------------------------------------------ */
/* Optimistic cache utilities (lists + detail + subtasks)               */
/* ------------------------------------------------------------------ */

/** Narrow `unknown` cache payloads to a task row without `any`. */
function isTaskRow(value: unknown): value is TaskRow {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof (value as { id: unknown }).id === 'string' &&
    'status' in value &&
    'title' in value
  );
}

interface CacheEntry {
  key: readonly unknown[];
  data: unknown;
}

export interface TasksCacheSnapshot {
  entries: CacheEntry[];
}

/** Snapshots every cached query under the ['tasks'] prefix for rollback. */
export function captureTasksCaches(client: QueryClient): TasksCacheSnapshot {
  const entries = client
    .getQueryCache()
    .getAll()
    .filter((query) => Array.isArray(query.queryKey) && query.queryKey[0] === 'tasks')
    .map((query) => ({ key: query.queryKey, data: client.getQueryData(query.queryKey) }));
  return { entries };
}

/** Restores a snapshot captured before an optimistic update. */
export function restoreTasksCaches(client: QueryClient, snapshot: TasksCacheSnapshot): void {
  for (const entry of snapshot.entries) {
    client.setQueryData(entry.key, entry.data);
  }
}

const PATCHABLE_KINDS = new Set(['open', 'completed', 'detail', 'subtasks']);

/** Applies a partial update to a task across list/detail/subtask caches. */
export function patchTaskInCaches(client: QueryClient, taskId: string, patch: Partial<TaskRow>): void {
  for (const query of client.getQueryCache().getAll()) {
    const key = query.queryKey;
    if (!Array.isArray(key) || key[0] !== 'tasks' || key.length < 2) continue;
    const kind = key[1];
    if (typeof kind !== 'string' || !PATCHABLE_KINDS.has(kind)) continue;

    if (kind === 'detail') {
      const data = client.getQueryData(key);
      if (isTaskRow(data) && data.id === taskId) {
        client.setQueryData(key, { ...data, ...patch });
      }
      continue;
    }

    const data = client.getQueryData(key);
    if (!Array.isArray(data)) continue;
    let changed = false;
    const next = data.map((row): unknown => {
      if (isTaskRow(row) && row.id === taskId) {
        changed = true;
        return { ...row, ...patch };
      }
      return row;
    });
    if (changed) client.setQueryData(key, next);
  }
}

/** Soft-delete path: drop the row from lists/subtasks, null the detail. */
export function removeTaskFromCaches(client: QueryClient, taskId: string): void {
  for (const query of client.getQueryCache().getAll()) {
    const key = query.queryKey;
    if (!Array.isArray(key) || key[0] !== 'tasks' || key.length < 2) continue;
    const kind = key[1];
    if (kind === 'detail') {
      const data = client.getQueryData(key);
      if (isTaskRow(data) && data.id === taskId) client.setQueryData(key, null);
      continue;
    }
    if (typeof kind !== 'string' || !PATCHABLE_KINDS.has(kind)) continue;
    const data = client.getQueryData(key);
    if (!Array.isArray(data)) continue;
    if (data.some((row) => isTaskRow(row) && row.id === taskId)) {
      client.setQueryData(
        key,
        data.filter((row) => !(isTaskRow(row) && row.id === taskId)),
      );
    }
  }
}

/** Reads a task's cached status (pre-mutation) for activity event context. */
export function readCachedTaskStatus(client: QueryClient, taskId: string): string | null {
  for (const query of client.getQueryCache().getAll()) {
    const key = query.queryKey;
    if (!Array.isArray(key) || key[0] !== 'tasks' || key.length < 2) continue;
    const kind = key[1];
    if (typeof kind !== 'string' || !PATCHABLE_KINDS.has(kind)) continue;
    const data = client.getQueryData(key);
    if (kind === 'detail') {
      if (isTaskRow(data) && data.id === taskId) return data.status;
      continue;
    }
    if (!Array.isArray(data)) continue;
    for (const row of data) {
      if (isTaskRow(row) && row.id === taskId) return row.status;
    }
  }
  return null;
}

/** Appends an optimistic row to the open-list cache (quick add). */
export function prependTaskToOpenCache(
  client: QueryClient,
  orgId: string,
  row: TaskRow,
): void {
  const key = taskKeys.open(orgId);
  const data = client.getQueryData<TaskRow[]>(key);
  if (!data) return; // list not loaded yet — invalidate will bring it in
  client.setQueryData<TaskRow[]>(key, [...data, row]);
}

/* ------------------------------------------------------------------ */
/* Activity events (insert-only audit; app-managed)                     */
/* ------------------------------------------------------------------ */

export interface TaskActivityDraft {
  eventType: string;
  oldValue?: Json | null;
  newValue?: Json | null;
}

/**
 * Appends task_activity events. Best-effort by design: the primary write
 * (task update/insert) has already succeeded, and RLS keeps the audit table
 * insert-only — a failed append must never roll the user's edit back.
 */
export async function insertTaskActivity(
  organizationId: string,
  taskId: string,
  actorId: string | null,
  drafts: TaskActivityDraft[],
): Promise<void> {
  if (drafts.length === 0) return;
  try {
    const rows = drafts.map((draft) => ({
      organization_id: organizationId,
      task_id: taskId,
      actor_id: actorId,
      event_type: draft.eventType,
      old_value: draft.oldValue ?? null,
      new_value: draft.newValue ?? null,
    }));
    const { error } = await supabase.from('task_activity').insert(rows);
    if (error) throw error;
  } catch (cause) {
    logTaskError('task-activity (non-fatal)', cause);
  }
}

/* ------------------------------------------------------------------ */
/* Small utilities                                                      */
/* ------------------------------------------------------------------ */

/** Optimistic-row id that can never collide with a Postgres uuid. */
export function tempRowId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `temp-${crypto.randomUUID()}`;
  }
  return `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/* ------------------------------------------------------------------ */
/* Org-timezone wall-clock ⇄ instant (datetime-local inputs)            */
/* ------------------------------------------------------------------ */

/** Offset in ms of `timeZone` at `instant` — wall time = UTC + offset. */
function tzOffsetMsOf(timeZone: string, instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'longOffset',
  }).formatToParts(instant);
  const name = parts.find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';
  const match = /GMT([+-])(\d{1,2}):(\d{2})/.exec(name);
  if (!match) return 0; // plain "GMT" (±00:00)
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3])) * 60_000;
}

/**
 * Converts a datetime-local wall value ("2026-11-18T18:00") read in the ORG
 * timezone into a UTC ISO instant (two-pass offset refinement, mirroring
 * use-dashboard-day's orgMidnightMs). Returns null for blank/invalid input.
 */
export function orgWallToIso(timeZone: string, wall: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(wall)) return null;
  const naive = Date.parse(`${wall}:00Z`); // wall time as-if-UTC
  if (!Number.isFinite(naive)) return null;
  let instant = naive;
  for (let pass = 0; pass < 2; pass += 1) {
    instant = naive - tzOffsetMsOf(timeZone, new Date(instant));
  }
  return new Date(instant).toISOString();
}

/** Inverse of orgWallToIso — ISO instant → "YYYY-MM-DDTHH:mm" in the org timezone. */
export function isoToOrgWall(timeZone: string, iso: string | null): string {
  if (!iso) return '';
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}T${pick('hour')}:${pick('minute')}`;
}

/* ------------------------------------------------------------------ */
/* Media query (list ⇄ board + sheet ⇄ panel switching)                 */
/* ------------------------------------------------------------------ */

/** SSR-safe matchMedia hook (client-only app; kept defensive anyway). */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mql = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent): void => setMatches(event.matches);
    setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}
