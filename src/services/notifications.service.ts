import {
  isMissingSchemaError,
  normalizeSupabaseError,
  nowIso,
  validateInput,
} from '@/lib/api';
import { evaluateTaskPriority } from '@/lib/priority-engine';
import { supabase } from '@/lib/supabase';
import type { TaskPriority, TaskStatus } from '@/schemas/enums';
import {
  buildOverdueEscalationCandidate,
  DEFAULT_NOTIFICATION_PREFERENCES,
  ESCALATION_DEDUP_WINDOW_MS,
  filterDeduplicatedNotifications,
  sendFounderNudgeSchema,
  updateNotificationPreferencesSchema,
  type EscalationNotificationDraft,
  type ExistingDedupNotification,
  type NotificationPreferencesValues,
  type SendFounderNudgeInput,
  type UpdateNotificationPreferencesInput,
} from '@/schemas/notifications.schema';
import type { Database } from '@/types/database.types';

/* ========================================================================== */
/* Exported Domain Types                                                      */
/* ========================================================================== */

export type NotificationRow = Database['public']['Tables']['notifications']['Row'];
export type NotificationPreferencesRow =
  Database['public']['Tables']['notification_preferences']['Row'];

export interface NudgeEntityOption {
  id: string;
  label: string;
  meta: string | null;
}

export interface NudgeEntityOptions {
  tasks: NudgeEntityOption[];
  clients: NudgeEntityOption[];
  projects: NudgeEntityOption[];
}

export interface EscalationSyncResult {
  createdCount: number;
  skippedDuplicateCount: number;
  skippedDisabled: boolean;
  checkedTaskCount: number;
  created: NotificationRow[];
}

/* ========================================================================== */
/* Explicit Column Lists (Zero SELECT *)                                      */
/* ========================================================================== */

const NOTIFICATION_COLUMNS =
  'id, organization_id, recipient_user_id, type, title, body, entity_type, entity_id, priority, read_at, expires_at, created_at';

const PREFERENCES_COLUMNS =
  'id, organization_id, user_id, task_updates, due_reminders, client_updates, payment_alerts, workflow_alerts, system_alerts, created_at, updated_at';

const TASK_BASE_COLUMNS =
  'id, title, description, status, priority, task_type, due_at, estimated_minutes, created_at, updated_at';

const TASK_EXTENDED_COLUMNS =
  'id, title, description, status, priority, task_type, due_at, estimated_minutes, created_at, updated_at, client_id, last_acted_at';

const AVAILABILITY_COLUMNS = 'id, starts_at, ends_at, status';

/* ========================================================================== */
/* Internal Helpers                                                           */
/* ========================================================================== */

interface OpenTaskScanRow {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  task_type: string;
  due_at: string | null;
  estimated_minutes: number | null;
  created_at: string;
  updated_at: string;
  client_id?: string | null;
  last_acted_at?: string | null;
}

function computeUnavailableHoursBeforeDue(
  blocks: readonly { starts_at: string; ends_at: string }[],
  nowMs: number,
  dueAt: string | null,
): number {
  if (!dueAt || blocks.length === 0) return 0;
  const dueMs = Date.parse(dueAt);
  if (!Number.isFinite(dueMs) || dueMs <= nowMs) return 0;

  let overlapMs = 0;
  for (const block of blocks) {
    const startMs = Date.parse(block.starts_at);
    const endMs = Date.parse(block.ends_at);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;

    const clampedStart = Math.max(nowMs, startMs);
    const clampedEnd = Math.min(dueMs, endMs);
    if (clampedEnd > clampedStart) {
      overlapMs += clampedEnd - clampedStart;
    }
  }

  return Math.round((overlapMs / 3_600_000) * 10) / 10;
}

async function fetchOpenAssignedTasks(
  organizationId: string,
  taskIds: readonly string[],
): Promise<OpenTaskScanRow[]> {
  if (taskIds.length === 0) return [];

  const extendedRes = await supabase
    .from('tasks')
    .select(TASK_EXTENDED_COLUMNS)
    .eq('organization_id', organizationId)
    .in('id', [...taskIds])
    .is('deleted_at', null)
    .not('status', 'in', '(completed,cancelled)');

  if (!extendedRes.error) {
    return (extendedRes.data ?? []) as OpenTaskScanRow[];
  }

  // Graceful fallback when additive migration 0005 has not yet been applied.
  if (isMissingSchemaError(extendedRes.error)) {
    const baseRes = await supabase
      .from('tasks')
      .select(TASK_BASE_COLUMNS)
      .eq('organization_id', organizationId)
      .in('id', [...taskIds])
      .is('deleted_at', null)
      .not('status', 'in', '(completed,cancelled)');

    if (baseRes.error) throw baseRes.error;
    return (baseRes.data ?? []) as OpenTaskScanRow[];
  }

  throw extendedRes.error;
}

/* ========================================================================== */
/* Notifications Feed Queries & Mutations                                     */
/* ========================================================================== */

/**
 * Fetches the signed-in founder's notifications (bounded, newest first).
 * RLS enforces `recipient_user_id = auth.uid()` and org membership.
 */
export async function listNotifications(
  organizationId: string,
  userId: string,
  limit = 100,
): Promise<NotificationRow[]> {
  try {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const { data, error } = await supabase
      .from('notifications')
      .select(NOTIFICATION_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('recipient_user_id', userId)
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    if (error) throw error;
    return (data ?? []) as NotificationRow[];
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/** Marks a single notification owned by the current founder as read. */
export async function markNotificationRead(
  organizationId: string,
  userId: string,
  notificationId: string,
): Promise<NotificationRow> {
  try {
    const readAt = nowIso();
    const { data, error } = await supabase
      .from('notifications')
      .update({ read_at: readAt })
      .eq('id', notificationId)
      .eq('organization_id', organizationId)
      .eq('recipient_user_id', userId)
      .select(NOTIFICATION_COLUMNS)
      .single();

    if (error) throw error;
    return data as NotificationRow;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/** Marks every unread notification for the current founder as read. */
export async function markAllNotificationsRead(
  organizationId: string,
  userId: string,
): Promise<{ updatedCount: number }> {
  try {
    const readAt = nowIso();
    const { data, error } = await supabase
      .from('notifications')
      .update({ read_at: readAt })
      .eq('organization_id', organizationId)
      .eq('recipient_user_id', userId)
      .is('read_at', null)
      .select('id');

    if (error) throw error;
    return { updatedCount: data?.length ?? 0 };
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/**
 * Permanently dismisses (deletes) one of the current founder's own
 * notifications (permitted by `notifications_delete` RLS policy in 0004).
 */
export async function dismissNotification(
  organizationId: string,
  userId: string,
  notificationId: string,
): Promise<void> {
  try {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('organization_id', organizationId)
      .eq('recipient_user_id', userId);

    if (error) throw error;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/* ========================================================================== */
/* Send Founder Nudge (Founder-to-Founder Notification)                       */
/* ========================================================================== */

/**
 * Sends a concise, actionable nudge notification to an active founder in the
 * same organization (RLS `notifications_insert` verifies active org membership).
 *
 * Intentionally omits `.select().single()` (`INSERT ... RETURNING`) because
 * `notifications_select` restricts reads to `recipient_user_id = auth.uid()`,
 * which would trigger a 42501 RLS error when nudging the co-founder.
 */
export async function sendFounderNudge(
  organizationId: string,
  senderName: string | null,
  rawInput: SendFounderNudgeInput,
): Promise<void> {
  const input = validateInput(sendFounderNudgeSchema, rawInput);

  try {
    const trimmedSender = senderName?.trim();
    const bodyText = input.body
      ? trimmedSender
        ? `${input.body} — ${trimmedSender}`
        : input.body
      : trimmedSender
        ? `Nudge from ${trimmedSender}`
        : null;

    const { error } = await supabase.from('notifications').insert({
      organization_id: organizationId,
      recipient_user_id: input.recipient_user_id,
      type: 'nudge',
      title: input.title,
      body: bodyText,
      entity_type: input.entity_type,
      entity_id: input.entity_id,
      priority: input.priority,
    });

    if (error) throw error;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/**
 * Loads bounded entity options (open tasks, clients, active projects) for the
 * optional "Link to record" picker inside Send Founder Nudge.
 */
export async function listNudgeEntityOptions(
  organizationId: string,
): Promise<NudgeEntityOptions> {
  try {
    const [tasksRes, clientsRes, projectsRes] = await Promise.all([
      supabase
        .from('tasks')
        .select('id, title, priority, status')
        .eq('organization_id', organizationId)
        .is('deleted_at', null)
        .not('status', 'in', '(completed,cancelled)')
        .order('due_at', { ascending: true, nullsFirst: false })
        .limit(40),
      supabase
        .from('clients')
        .select('id, name, company_name, status')
        .eq('organization_id', organizationId)
        .is('deleted_at', null)
        .order('name', { ascending: true })
        .limit(40),
      supabase
        .from('projects')
        .select('id, name, status')
        .eq('organization_id', organizationId)
        .not('status', 'in', '(completed,cancelled)')
        .order('updated_at', { ascending: false })
        .limit(40),
    ]);

    if (tasksRes.error) throw tasksRes.error;
    if (clientsRes.error) throw clientsRes.error;
    if (projectsRes.error) throw projectsRes.error;

    return {
      tasks: (tasksRes.data ?? []).map((t) => ({
        id: t.id,
        label: t.title,
        meta: t.priority,
      })),
      clients: (clientsRes.data ?? []).map((c) => ({
        id: c.id,
        label: c.name,
        meta: c.company_name ?? c.status,
      })),
      projects: (projectsRes.data ?? []).map((p) => ({
        id: p.id,
        label: p.name,
        meta: p.status,
      })),
    };
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/* ========================================================================== */
/* Notification Preferences (Own-Only Upsert with Explicit updated_at)        */
/* ========================================================================== */

/**
 * Reads the signed-in founder's `notification_preferences` row.
 * Returns `null` when the founder hasn't saved custom preferences yet
 * (UI treats missing row as all-true defaults matching Migration 0004).
 */
export async function getNotificationPreferences(
  organizationId: string,
  userId: string,
): Promise<NotificationPreferencesRow | null> {
  try {
    const { data, error } = await supabase
      .from('notification_preferences')
      .select(PREFERENCES_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    return (data as NotificationPreferencesRow | null) ?? null;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/**
 * Upserts the signed-in founder's `notification_preferences` for
 * `(organization_id, user_id)` with app-managed `updated_at: nowIso()`.
 */
export async function upsertNotificationPreferences(
  organizationId: string,
  userId: string,
  rawPatch: UpdateNotificationPreferencesInput,
  currentValues?: Partial<NotificationPreferencesValues> | null,
): Promise<NotificationPreferencesRow> {
  const patch = validateInput(updateNotificationPreferencesSchema, rawPatch);

  try {
    let base: NotificationPreferencesValues = {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...(currentValues ?? {}),
    };

    if (!currentValues) {
      const existing = await getNotificationPreferences(organizationId, userId);
      if (existing) {
        base = {
          task_updates: existing.task_updates,
          due_reminders: existing.due_reminders,
          client_updates: existing.client_updates,
          payment_alerts: existing.payment_alerts,
          workflow_alerts: existing.workflow_alerts,
          system_alerts: existing.system_alerts,
        };
      }
    }

    const merged: NotificationPreferencesValues = {
      ...base,
      ...patch,
    };

    const { data, error } = await supabase
      .from('notification_preferences')
      .upsert(
        {
          organization_id: organizationId,
          user_id: userId,
          ...merged,
          updated_at: nowIso(),
        },
        { onConflict: 'organization_id,user_id' },
      )
      .select(PREFERENCES_COLUMNS)
      .single();

    if (error) throw error;
    return data as NotificationPreferencesRow;
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}

/* ========================================================================== */
/* Overdue & Escalation Reminder Sync (24-Hour Deduplicated)                  */
/* ========================================================================== */

/**
 * Scans the founder's open assigned tasks through `evaluateTaskPriority`,
 * builds overdue (`task_due`) and escalated (`task_escalated`) notifications,
 * deduplicates against the last 24 hours per `(recipient_user_id, entity_id, type)`,
 * and batch-inserts any new reminders.
 *
 * Honors `notification_preferences.due_reminders`: when disabled, exits cleanly
 * without creating alerts.
 */
export async function syncOverdueEscalationReminders(
  organizationId: string,
  userId: string,
  now: Date = new Date(),
): Promise<EscalationSyncResult> {
  try {
    const [prefs, assigneesRes] = await Promise.all([
      getNotificationPreferences(organizationId, userId),
      supabase
        .from('task_assignees')
        .select('task_id')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .is('removed_at', null),
    ]);

    if (prefs && !prefs.due_reminders) {
      return {
        createdCount: 0,
        skippedDuplicateCount: 0,
        skippedDisabled: true,
        checkedTaskCount: 0,
        created: [],
      };
    }

    if (assigneesRes.error) throw assigneesRes.error;
    const assignedTaskIds = Array.from(
      new Set((assigneesRes.data ?? []).map((row) => row.task_id)),
    );

    if (assignedTaskIds.length === 0) {
      return {
        createdCount: 0,
        skippedDuplicateCount: 0,
        skippedDisabled: false,
        checkedTaskCount: 0,
        created: [],
      };
    }

    const nowMs = now.getTime();
    const cutoffIso = new Date(nowMs - ESCALATION_DEDUP_WINDOW_MS).toISOString();

    const [openTasks, depsRes, availabilityRes, recentRes] = await Promise.all([
      fetchOpenAssignedTasks(organizationId, assignedTaskIds),
      supabase
        .from('task_dependencies')
        .select('depends_on_task_id')
        .eq('organization_id', organizationId)
        .in('depends_on_task_id', assignedTaskIds),
      supabase
        .from('availability_entries')
        .select(AVAILABILITY_COLUMNS)
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .eq('status', 'unavailable')
        .gte('ends_at', now.toISOString()),
      supabase
        .from('notifications')
        .select('recipient_user_id, entity_id, type, created_at')
        .eq('organization_id', organizationId)
        .eq('recipient_user_id', userId)
        .in('type', ['task_due', 'task_escalated'])
        .gte('created_at', cutoffIso),
    ]);

    if (recentRes.error) throw recentRes.error;

    const downstreamCounts = new Map<string, number>();
    if (!depsRes.error && depsRes.data) {
      for (const row of depsRes.data) {
        downstreamCounts.set(
          row.depends_on_task_id,
          (downstreamCounts.get(row.depends_on_task_id) ?? 0) + 1,
        );
      }
    }

    const unavailableBlocks =
      !availabilityRes.error && availabilityRes.data ? availabilityRes.data : [];

    const candidates: EscalationNotificationDraft[] = [];

    for (const task of openTasks) {
      const evaluation = evaluateTaskPriority({
        title: task.title,
        description: task.description,
        status: task.status as TaskStatus,
        currentPriority: task.priority as TaskPriority,
        taskType: task.task_type,
        dueAt: task.due_at,
        createdAt: task.created_at,
        lastActedAt: task.last_acted_at ?? task.updated_at,
        estimatedMinutes: task.estimated_minutes,
        hasClient: Boolean(task.client_id),
        downstreamDependencyCount: downstreamCounts.get(task.id) ?? 0,
        assigneeUnavailableHours: computeUnavailableHoursBeforeDue(
          unavailableBlocks,
          nowMs,
          task.due_at,
        ),
        now,
      });

      const candidate = buildOverdueEscalationCandidate({
        organizationId,
        recipientUserId: userId,
        task: {
          id: task.id,
          title: task.title,
          status: task.status,
          priority: task.priority,
          due_at: task.due_at,
        },
        evaluation,
      });

      if (candidate) {
        candidates.push(candidate);
      }
    }

    const existingRecent = (recentRes.data ?? []) as ExistingDedupNotification[];
    const { toInsert, skippedCount } = filterDeduplicatedNotifications(
      candidates,
      existingRecent,
      now,
      ESCALATION_DEDUP_WINDOW_MS,
    );

    if (toInsert.length === 0) {
      return {
        createdCount: 0,
        skippedDuplicateCount: skippedCount,
        skippedDisabled: false,
        checkedTaskCount: openTasks.length,
        created: [],
      };
    }

    const { data: inserted, error: insertError } = await supabase
      .from('notifications')
      .insert(toInsert)
      .select(NOTIFICATION_COLUMNS);

    if (insertError) throw insertError;

    const created = (inserted ?? []) as NotificationRow[];
    return {
      createdCount: created.length,
      skippedDuplicateCount: skippedCount,
      skippedDisabled: false,
      checkedTaskCount: openTasks.length,
      created,
    };
  } catch (err) {
    throw normalizeSupabaseError(err);
  }
}
