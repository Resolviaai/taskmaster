import { z } from 'zod';

import type { PriorityEvaluation } from '@/lib/priority-engine';
import {
  notificationPrioritySchema,
  type NotificationPriority,
  type TaskPriority,
  type TaskStatus,
} from '@/schemas/enums';

/* ========================================================================== */
/* Feed Filters & Page Tabs                                                   */
/* ========================================================================== */

export const NOTIFICATION_FEED_FILTERS = ['unread', 'all', 'urgent_high'] as const;
export const notificationFeedFilterSchema = z.enum(NOTIFICATION_FEED_FILTERS);
export type NotificationFeedFilter = z.infer<typeof notificationFeedFilterSchema>;

export const NOTIFICATION_TABS = ['feed', 'preferences'] as const;
export const notificationTabSchema = z.enum(NOTIFICATION_TABS);
export type NotificationTab = z.infer<typeof notificationTabSchema>;

/* ========================================================================== */
/* Notification Types & Icon Tile Metadata                                    */
/* ========================================================================== */

export const NOTIFICATION_ACTION_TYPES = [
  'task_assigned',
  'task_due',
  'task_escalated',
  'nudge',
  'finance',
  'system',
  'task',
  'project',
  'client',
  'payment',
  'workflow',
  'inbox',
  'editor',
  'client_sharing',
] as const;

export type NotificationActionType = (typeof NOTIFICATION_ACTION_TYPES)[number];

export type NotificationTileTint = 'green' | 'amber' | 'teal' | 'red' | 'neutral';

export type NotificationIconKey =
  | 'task_assigned'
  | 'task_due'
  | 'task_escalated'
  | 'nudge'
  | 'finance'
  | 'client'
  | 'project'
  | 'workflow'
  | 'inbox'
  | 'editor'
  | 'system';

export interface NotificationTypeMeta {
  label: string;
  tint: NotificationTileTint;
  iconKey: NotificationIconKey;
}

const NOTIFICATION_TYPE_MAP: Readonly<Record<string, NotificationTypeMeta>> = {
  task_assigned: {
    label: 'Task assigned',
    tint: 'teal',
    iconKey: 'task_assigned',
  },
  task_due: {
    label: 'Due reminder',
    tint: 'amber',
    iconKey: 'task_due',
  },
  task_escalated: {
    label: 'Escalation',
    tint: 'red',
    iconKey: 'task_escalated',
  },
  nudge: {
    label: 'Founder nudge',
    tint: 'green',
    iconKey: 'nudge',
  },
  finance: {
    label: 'Finance',
    tint: 'green',
    iconKey: 'finance',
  },
  payment: {
    label: 'Payment',
    tint: 'green',
    iconKey: 'finance',
  },
  task: {
    label: 'Task update',
    tint: 'teal',
    iconKey: 'task_assigned',
  },
  client: {
    label: 'Client',
    tint: 'teal',
    iconKey: 'client',
  },
  client_sharing: {
    label: 'Client sharing',
    tint: 'teal',
    iconKey: 'client',
  },
  project: {
    label: 'Project',
    tint: 'amber',
    iconKey: 'project',
  },
  workflow: {
    label: 'Workflow',
    tint: 'teal',
    iconKey: 'workflow',
  },
  inbox: {
    label: 'Shared inbox',
    tint: 'amber',
    iconKey: 'inbox',
  },
  editor: {
    label: 'Editor',
    tint: 'amber',
    iconKey: 'editor',
  },
  system: {
    label: 'System',
    tint: 'neutral',
    iconKey: 'system',
  },
};

function formatUnknownTypeLabel(rawType: string): string {
  const cleaned = rawType.trim();
  if (!cleaned) return 'System';
  return cleaned
    .replace(/[_-]+/g, ' ')
    .replace(/^\w/, (ch) => ch.toUpperCase());
}

/**
 * Resolves tinted icon tile styling, icon key, and human-readable label for
 * any `notifications.type` value (DB column is intentionally free-text per 0004).
 */
export function getNotificationTypeMeta(type: string): NotificationTypeMeta {
  const normalized = type.trim().toLowerCase();
  const exact = NOTIFICATION_TYPE_MAP[normalized];
  if (exact) return exact;

  if (normalized.startsWith('task_')) {
    return NOTIFICATION_TYPE_MAP.task!;
  }
  if (normalized.startsWith('payment') || normalized.startsWith('invoice') || normalized.startsWith('finance')) {
    return NOTIFICATION_TYPE_MAP.finance!;
  }
  if (normalized.startsWith('client')) {
    return NOTIFICATION_TYPE_MAP.client!;
  }
  if (normalized.startsWith('project')) {
    return NOTIFICATION_TYPE_MAP.project!;
  }
  if (normalized.startsWith('workflow')) {
    return NOTIFICATION_TYPE_MAP.workflow!;
  }

  return {
    label: formatUnknownTypeLabel(type),
    tint: 'neutral',
    iconKey: 'system',
  };
}

/* ========================================================================== */
/* Entity Deep-Link Resolution                                                */
/* ========================================================================== */

export const NUDGE_ENTITY_TYPES = [
  'task',
  'client',
  'project',
  'finance',
  'workflow',
  'inbox',
  'editor',
  'client_sharing',
] as const;

export const nudgeEntityTypeSchema = z.enum(NUDGE_ENTITY_TYPES);
export type NudgeEntityType = z.infer<typeof nudgeEntityTypeSchema>;

export const NUDGE_ENTITY_TYPE_LABELS: Readonly<Record<NudgeEntityType, string>> = {
  task: 'Task',
  client: 'Client',
  project: 'Project',
  finance: 'Finance',
  workflow: 'Workflows',
  inbox: 'Shared Inbox',
  editor: 'Editors',
  client_sharing: 'Client Sharing',
};

const SAFE_ENTITY_ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeEntityId(entityId?: string | null): string | null {
  if (!entityId) return null;
  const trimmed = entityId.trim();
  if (!SAFE_ENTITY_ID_REGEX.test(trimmed)) return null;
  return trimmed;
}

/**
 * Resolves `notifications.entity_type` + `entity_id` into an internal app route.
 * Returns `null` when no entity link applies or the entity type is unrecognized.
 * Rejects non-UUID entity IDs to prevent unsafe path injection.
 */
export function resolveNotificationHref(
  entityType?: string | null,
  entityId?: string | null,
): string | null {
  if (!entityType) return null;
  const normalized = entityType.trim().toLowerCase();
  const safeId = sanitizeEntityId(entityId);

  switch (normalized) {
    case 'task':
    case 'tasks':
      return safeId ? `/tasks?task=${encodeURIComponent(safeId)}` : '/tasks';
    case 'client':
    case 'clients':
      return safeId ? `/clients/${encodeURIComponent(safeId)}` : '/clients';
    case 'project':
    case 'projects':
      return safeId ? `/projects/${encodeURIComponent(safeId)}` : '/projects';
    case 'finance':
    case 'payment':
    case 'payments':
    case 'payment_record':
    case 'payment_records':
    case 'invoice':
    case 'invoices':
    case 'expense':
    case 'company_expense':
    case 'company_expenses':
    case 'journal_entry':
    case 'founder_transaction':
      return '/finance';
    case 'workflow':
    case 'workflows':
      return '/workflows';
    case 'workflow_run':
    case 'workflow_runs':
      return safeId ? `/workflows?tab=runs&run=${encodeURIComponent(safeId)}` : '/workflows';
    case 'workflow_template':
    case 'workflow_templates':
      return safeId
        ? `/workflows?tab=templates&template=${encodeURIComponent(safeId)}`
        : '/workflows';
    case 'inbox':
    case 'inbox_item':
    case 'inbox_items':
      return '/inbox';
    case 'editor':
    case 'editors':
    case 'editor_payable':
    case 'editor_payables':
      return '/editors';
    case 'client_sharing':
    case 'client_shared_item':
    case 'client_shared_items':
      return '/client-sharing';
    case 'resource':
    case 'resources':
      return '/resources';
    case 'voice_note':
    case 'voice_notes':
      return '/voice-notes';
    case 'money_goal':
    case 'money_goals':
      return '/money-goals';
    case 'vault':
    case 'vault_item':
    case 'vault_items':
      return '/vault';
    case 'knowledge':
    case 'knowledge_document':
    case 'knowledge_documents':
      return safeId ? `/knowledge/${encodeURIComponent(safeId)}` : '/knowledge';
    case 'availability':
    case 'availability_entry':
    case 'availability_entries':
      return '/availability';
    case 'team':
      return '/team';
    case 'settings':
      return '/settings';
    default:
      return null;
  }
}

/** Concise action button copy for a linked notification entity. */
export function getNotificationEntityActionLabel(entityType?: string | null): string {
  if (!entityType) return 'Open';
  const normalized = entityType.trim().toLowerCase();

  switch (normalized) {
    case 'task':
    case 'tasks':
      return 'Open task';
    case 'client':
    case 'clients':
      return 'Open client';
    case 'project':
    case 'projects':
      return 'Open project';
    case 'finance':
    case 'payment':
    case 'payments':
    case 'payment_record':
    case 'payment_records':
    case 'invoice':
    case 'invoices':
    case 'expense':
    case 'company_expense':
    case 'company_expenses':
    case 'journal_entry':
    case 'founder_transaction':
      return 'Open finance';
    case 'workflow':
    case 'workflows':
    case 'workflow_run':
    case 'workflow_runs':
    case 'workflow_template':
    case 'workflow_templates':
      return 'Open workflows';
    case 'inbox':
    case 'inbox_item':
    case 'inbox_items':
      return 'Open inbox';
    case 'editor':
    case 'editors':
    case 'editor_payable':
    case 'editor_payables':
      return 'Open editors';
    case 'client_sharing':
    case 'client_shared_item':
    case 'client_shared_items':
      return 'Open sharing';
    case 'resource':
    case 'resources':
      return 'Open resources';
    case 'voice_note':
    case 'voice_notes':
      return 'Open voice notes';
    case 'money_goal':
    case 'money_goals':
      return 'Open money goals';
    case 'vault':
    case 'vault_item':
    case 'vault_items':
      return 'Open vault';
    case 'knowledge':
    case 'knowledge_document':
    case 'knowledge_documents':
      return 'Open knowledge';
    case 'availability':
    case 'availability_entry':
    case 'availability_entries':
      return 'Open availability';
    case 'team':
      return 'Open team';
    case 'settings':
      return 'Open settings';
    default:
      return 'Open';
  }
}

/* ========================================================================== */
/* Send Founder Nudge Schema                                                  */
/* ========================================================================== */

const optionalTrimmedBodySchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine((val) => val === null || val.length <= 600, {
    message: 'Note must be 600 characters or fewer.',
  });

const optionalUuidSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine((val) => val === null || SAFE_ENTITY_ID_REGEX.test(val), {
    message: 'Linked item identifier must be a valid UUID.',
  });

export const sendFounderNudgeSchema = z
  .object({
    recipient_user_id: z.string().uuid('Choose a founder to notify.'),
    title: z
      .string()
      .trim()
      .min(2, 'Enter a short, actionable headline (at least 2 characters).')
      .max(140, 'Headline must be 140 characters or fewer.'),
    body: optionalTrimmedBodySchema,
    priority: notificationPrioritySchema.default('normal'),
    entity_type: nudgeEntityTypeSchema.nullable().optional().default(null),
    entity_id: optionalUuidSchema,
  })
  .refine((data) => !(data.entity_id !== null && data.entity_type === null), {
    message: 'Choose a linked section when attaching a specific record.',
    path: ['entity_type'],
  });

export type SendFounderNudgeInput = z.input<typeof sendFounderNudgeSchema>;
export type SendFounderNudgePayload = z.output<typeof sendFounderNudgeSchema>;

/* ========================================================================== */
/* Notification Preferences Schema (0004_notifications_availability.sql)      */
/* ========================================================================== */

export const notificationPreferencesSchema = z.object({
  task_updates: z.boolean(),
  due_reminders: z.boolean(),
  client_updates: z.boolean(),
  payment_alerts: z.boolean(),
  workflow_alerts: z.boolean(),
  system_alerts: z.boolean(),
});

export const updateNotificationPreferencesSchema = notificationPreferencesSchema
  .partial()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'Provide at least one preference to update.',
  });

export type NotificationPreferencesValues = z.infer<typeof notificationPreferencesSchema>;
export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;

export type NotificationPreferenceKey = keyof NotificationPreferencesValues;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferencesValues = {
  task_updates: true,
  due_reminders: true,
  client_updates: true,
  payment_alerts: true,
  workflow_alerts: true,
  system_alerts: true,
};

export interface NotificationPreferenceFieldMeta {
  key: NotificationPreferenceKey;
  label: string;
  description: string;
}

/** Exact 6 boolean columns defined on `public.notification_preferences` (Migration 0004). */
export const NOTIFICATION_PREFERENCE_FIELDS: readonly NotificationPreferenceFieldMeta[] = [
  {
    key: 'task_updates',
    label: 'Task updates',
    description: 'New assignments, handoffs, and founder nudges tied to tasks.',
  },
  {
    key: 'due_reminders',
    label: 'Due & escalation reminders',
    description: 'Overdue commitments and AI-escalated tasks surfaced automatically.',
  },
  {
    key: 'client_updates',
    label: 'Client updates',
    description: 'Pipeline transitions, client milestones, and shared deliverable tracking.',
  },
  {
    key: 'payment_alerts',
    label: 'Payment & finance alerts',
    description: 'Client payments, overdue invoices, and editor payout reminders.',
  },
  {
    key: 'workflow_alerts',
    label: 'Workflow alerts',
    description: 'Active workflow run transitions, blocked stages, and completions.',
  },
  {
    key: 'system_alerts',
    label: 'System & workspace notices',
    description: 'Operational notices and workspace-wide reminders.',
  },
] as const;

/* ========================================================================== */
/* 24-Hour Escalation Deduplication & Candidate Builder (NF-02)               */
/* ========================================================================== */

export const ESCALATION_DEDUP_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface ExistingDedupNotification {
  recipient_user_id: string;
  entity_id: string | null;
  type: string;
  created_at: string;
}

export interface EscalationNotificationDraft {
  organization_id: string;
  recipient_user_id: string;
  type: 'task_due' | 'task_escalated';
  title: string;
  body: string;
  entity_type: 'task';
  entity_id: string;
  priority: NotificationPriority;
}

export interface EscalationCandidateTask {
  id: string;
  title: string;
  status: TaskStatus | string;
  priority: TaskPriority | string;
  due_at: string | null;
}

/** Canonical deduplication key per `(recipient_user_id, entity_id, type)`. */
export function makeNotificationDedupKey(
  recipientUserId: string,
  entityId: string,
  type: string,
): string {
  return `${recipientUserId}::${entityId}::${type.trim().toLowerCase()}`;
}

/**
 * Returns true if an identical `(recipient_user_id, entity_id, type)` alert
 * already exists within the rolling deduplication window (default 24 hours).
 */
export function isNotificationDuplicateWithinWindow(
  existing: readonly ExistingDedupNotification[],
  candidate: {
    recipient_user_id: string;
    entity_id: string;
    type: string;
  },
  nowMs: number = Date.now(),
  windowMs: number = ESCALATION_DEDUP_WINDOW_MS,
): boolean {
  const targetKey = makeNotificationDedupKey(
    candidate.recipient_user_id,
    candidate.entity_id,
    candidate.type,
  );
  const cutoffMs = nowMs - windowMs;

  for (const row of existing) {
    if (!row.entity_id) continue;
    const rowKey = makeNotificationDedupKey(row.recipient_user_id, row.entity_id, row.type);
    if (rowKey !== targetKey) continue;
    const createdMs = Date.parse(row.created_at);
    if (!Number.isFinite(createdMs)) continue;
    if (createdMs >= cutoffMs && createdMs <= nowMs + 60_000) {
      return true;
    }
  }

  return false;
}

/**
 * Filters candidate escalation/overdue notifications against existing recent
 * notifications AND prevents duplicates within the same sync batch.
 */
export function filterDeduplicatedNotifications<
  T extends {
    recipient_user_id: string;
    entity_id: string | null;
    type: string;
  },
>(
  candidates: readonly T[],
  existing: readonly ExistingDedupNotification[],
  now: Date = new Date(),
  windowMs: number = ESCALATION_DEDUP_WINDOW_MS,
): { toInsert: T[]; skippedCount: number } {
  const nowMs = now.getTime();
  const cutoffMs = nowMs - windowMs;
  const seenKeys = new Set<string>();

  for (const row of existing) {
    if (!row.entity_id) continue;
    const createdMs = Date.parse(row.created_at);
    if (!Number.isFinite(createdMs)) continue;
    if (createdMs >= cutoffMs) {
      seenKeys.add(makeNotificationDedupKey(row.recipient_user_id, row.entity_id, row.type));
    }
  }

  const toInsert: T[] = [];
  let skippedCount = 0;

  for (const candidate of candidates) {
    if (!candidate.entity_id) {
      toInsert.push(candidate);
      continue;
    }
    const key = makeNotificationDedupKey(
      candidate.recipient_user_id,
      candidate.entity_id,
      candidate.type,
    );
    if (seenKeys.has(key)) {
      skippedCount += 1;
      continue;
    }
    seenKeys.add(key);
    toInsert.push(candidate);
  }

  return { toInsert, skippedCount };
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Converts a task + `evaluateTaskPriority` result into a low-noise overdue or
 * escalation notification draft. Returns `null` for terminal or non-escalated tasks.
 */
export function buildOverdueEscalationCandidate(params: {
  organizationId: string;
  recipientUserId: string;
  task: EscalationCandidateTask;
  evaluation: PriorityEvaluation;
}): EscalationNotificationDraft | null {
  const { organizationId, recipientUserId, task, evaluation } = params;

  if (task.status === 'completed' || task.status === 'cancelled') {
    return null;
  }

  if (!evaluation.shouldEscalate) {
    return null;
  }

  const taskTitle = truncateText(task.title, 100);

  if (evaluation.escalationState === 'overdue') {
    const priority: NotificationPriority =
      evaluation.level === 'P0' || evaluation.level === 'P1' || task.priority === 'urgent'
        ? 'urgent'
        : 'high';

    return {
      organization_id: organizationId,
      recipient_user_id: recipientUserId,
      type: 'task_due',
      title: `Overdue: ${taskTitle}`,
      body: evaluation.summary,
      entity_type: 'task',
      entity_id: task.id,
      priority,
    };
  }

  const priority: NotificationPriority =
    evaluation.level === 'P0' || task.priority === 'urgent' ? 'urgent' : 'high';

  return {
    organization_id: organizationId,
    recipient_user_id: recipientUserId,
    type: 'task_escalated',
    title: `Escalated (${evaluation.level}): ${taskTitle}`,
    body: evaluation.summary,
    entity_type: 'task',
    entity_id: task.id,
    priority,
  };
}

/* ========================================================================== */
/* Feed Filtering, Counts & Relative Timestamps                               */
/* ========================================================================== */

export interface NotificationFilterable {
  read_at: string | null;
  priority: string;
}

export interface NotificationFeedCounts {
  unread: number;
  all: number;
  urgent_high: number;
}

export function isUrgentOrHighPriority(priority: string): boolean {
  const normalized = priority.trim().toLowerCase();
  return normalized === 'urgent' || normalized === 'high';
}

export function computeNotificationCounts(
  items: readonly NotificationFilterable[],
): NotificationFeedCounts {
  let unread = 0;
  let urgentHigh = 0;

  for (const item of items) {
    if (item.read_at === null) unread += 1;
    if (isUrgentOrHighPriority(item.priority)) urgentHigh += 1;
  }

  return {
    unread,
    all: items.length,
    urgent_high: urgentHigh,
  };
}

export function filterNotifications<T extends NotificationFilterable>(
  items: readonly T[],
  filter: NotificationFeedFilter,
): T[] {
  if (filter === 'unread') {
    return items.filter((item) => item.read_at === null);
  }
  if (filter === 'urgent_high') {
    return items.filter((item) => isUrgentOrHighPriority(item.priority));
  }
  return [...items];
}

/**
 * Formats an ISO timestamp into a concise relative string for notification rows.
 * Uses deterministic injectable `now` for reliable unit testing.
 */
export function formatRelativeTimestamp(iso: string, now: Date = new Date()): string {
  const createdMs = Date.parse(iso);
  if (!Number.isFinite(createdMs)) return '';

  const diffMs = now.getTime() - createdMs;
  if (diffMs < 60_000) return 'Just now';

  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMs / 3_600_000);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffMs / 86_400_000);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: new Date(createdMs).getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    }).format(new Date(createdMs));
  } catch {
    return `${diffDays}d ago`;
  }
}
