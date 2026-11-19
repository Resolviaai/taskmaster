import type { z } from 'zod';

import {
  AppError,
  isMissingSchemaError,
  normalizeSupabaseError,
  nowIso,
} from '@/lib/api';
import {
  evaluateTaskPriority,
  type PriorityEvaluation,
} from '@/lib/priority-engine';
import { supabase } from '@/lib/supabase';
import type {
  AiPriorityLevel,
  ClientStatus,
  TaskPriority,
  TaskStatus,
  TaskType,
} from '@/schemas/enums';
import {
  aiPriorityOverrideSchema,
  createChecklistItemSchema,
  createChecklistSchema,
  createSubtaskSchema,
  createTaskCommentSchema,
  createTaskDependencySchema,
  quickAddTaskSchema,
  toggleChecklistItemSchema,
  updateTaskSchema,
  type AiPriorityOverrideInput,
  type CreateChecklistInput,
  type CreateChecklistItemInput,
  type CreateSubtaskInput,
  type CreateTaskCommentInput,
  type CreateTaskDependencyInput,
  type QuickAddTaskInput,
  type UpdateTaskInput,
} from '@/schemas/tasks.schema';
import type { Database, Json } from '@/types/database.types';

/* ========================================================================== */
/* Exported Domain Types                                                      */
/* ========================================================================== */

export type TaskRow = Database['public']['Tables']['tasks']['Row'];
export type TaskAssigneeRow = Database['public']['Tables']['task_assignees']['Row'];
export type TaskChecklistRow = Database['public']['Tables']['task_checklists']['Row'];
export type TaskChecklistItemRow = Database['public']['Tables']['task_checklist_items']['Row'];
export type TaskCommentRow = Database['public']['Tables']['task_comments']['Row'];
export type TaskDependencyRow = Database['public']['Tables']['task_dependencies']['Row'];
export type TaskActivityRow = Database['public']['Tables']['task_activity']['Row'];
export type AvailabilityEntryRow = Database['public']['Tables']['availability_entries']['Row'];

export interface FounderMember {
  userId: string;
  fullName: string | null;
  email: string | null;
  avatarUrl: string | null;
  role: string;
}

export interface TaskClientOption {
  id: string;
  name: string;
  status: ClientStatus;
}

export interface TaskProjectOption {
  id: string;
  name: string;
  clientId: string | null;
  status: string;
}

export interface TaskPriorityOverrideEntry {
  id: string;
  taskId: string;
  aiPriorityLevel: AiPriorityLevel;
  aiPriorityScore: number;
  aiSuggestedPriority: TaskPriority;
  founderPriority: TaskPriority;
  reason: string | null;
  overriddenBy: string | null;
  createdAt: string;
  source: 'table' | 'activity_fallback';
}

export interface TaskChecklistWithItems extends TaskChecklistRow {
  items: TaskChecklistItemRow[];
}

export interface TasksWorkspaceData {
  tasks: TaskRow[];
  assignees: TaskAssigneeRow[];
  dependencies: TaskDependencyRow[];
  founders: FounderMember[];
  clients: TaskClientOption[];
  projects: TaskProjectOption[];
  availability: AvailabilityEntryRow[];
  supportsExtendedSchema: boolean;
}

export interface TaskDetailData {
  subtasks: TaskRow[];
  checklists: TaskChecklistWithItems[];
  comments: TaskCommentRow[];
  dependencies: TaskDependencyRow[];
  activity: TaskActivityRow[];
  overrides: TaskPriorityOverrideEntry[];
}

/* ========================================================================== */
/* Column Selects & 0005 Capability Probe                                     */
/* ========================================================================== */

const TASKS_BASE_COLUMNS =
  'id,organization_id,title,description,status,priority,task_type,start_at,due_at,completed_at,estimated_minutes,sort_order,parent_task_id,created_by,updated_by,created_at,updated_at,deleted_at';

const TASKS_EXTENDED_COLUMNS = `${TASKS_BASE_COLUMNS},client_id,project_id,ai_priority_level,ai_priority_score,ai_reasoning,ai_confidence,escalation_state,last_acted_at`;

const ASSIGNEES_COLUMNS =
  'id,organization_id,task_id,user_id,assigned_by,assigned_at,removed_at';

const DEPENDENCIES_COLUMNS =
  'id,organization_id,task_id,depends_on_task_id,created_at';

const CHECKLISTS_COLUMNS = 'id,organization_id,task_id,title,sort_order';

const CHECKLIST_ITEMS_COLUMNS =
  'id,organization_id,checklist_id,title,is_completed,completed_by,completed_at,sort_order';

const COMMENTS_COLUMNS = 'id,organization_id,task_id,user_id,content,created_at';

const ACTIVITY_COLUMNS =
  'id,organization_id,task_id,actor_id,event_type,old_value,new_value,created_at';

const OVERRIDES_COLUMNS =
  'id,organization_id,task_id,ai_priority_level,ai_priority_score,ai_suggested_priority,founder_priority,reason,overridden_by,created_at';

const AVAILABILITY_COLUMNS =
  'id,organization_id,user_id,status,starts_at,ends_at,all_day,reason,created_at,updated_at';

/**
 * Module-level capability cache for additive migration 0005.
 * `null` = not probed yet, `true` = 0005 present, `false` = base 0001–0004 schema.
 */
let supports0005Schema: boolean | null = null;

export function resetTasksSchemaProbe(): void {
  supports0005Schema = null;
}

export function getTasksSchemaSupports0005(): boolean {
  return supports0005Schema !== false;
}

/* ========================================================================== */
/* Internal Validation & Activity Helpers                                     */
/* ========================================================================== */

/**
 * Validates input against Zod schemas that include `.default()` / `.transform()`
 * (where `z.input !== z.output`), throwing the same structured `AppError` as `validateInput`.
 */
function parseTaskInput<Output, Input>(
  schema: z.ZodType<Output, z.ZodTypeDef, Input>,
  data: unknown,
): Output {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const fieldErrors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    const existing = fieldErrors[key] ?? [];
    existing.push(issue.message);
    fieldErrors[key] = existing;
  }

  throw new AppError({
    code: 'VALIDATION',
    message: result.error.issues[0]?.message ?? 'Invalid input.',
    status: 400,
    fieldErrors,
    cause: result.error,
    isRetryable: false,
  });
}

async function appendTaskActivity(params: {
  organizationId: string;
  taskId: string;
  actorId: string;
  eventType: string;
  oldValue?: Json | null;
  newValue?: Json | null;
  strict?: boolean;
}): Promise<void> {
  const { error } = await supabase.from('task_activity').insert({
    organization_id: params.organizationId,
    task_id: params.taskId,
    actor_id: params.actorId,
    event_type: params.eventType,
    old_value: params.oldValue ?? null,
    new_value: params.newValue ?? null,
    created_at: nowIso(),
  });

  if (error) {
    if (params.strict) {
      throw normalizeSupabaseError(error);
    }
    console.error(`[tasks.service] task_activity (${params.eventType}) insert failed:`, error.message);
  }
}

/* ========================================================================== */
/* Workspace Queries (Batched — Zero N+1)                                     */
/* ========================================================================== */

async function fetchTasksRows(organizationId: string): Promise<{
  rows: TaskRow[];
  extended: boolean;
}> {
  if (supports0005Schema !== false) {
    const { data, error } = await supabase
      .from('tasks')
      .select(TASKS_EXTENDED_COLUMNS)
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .order('due_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(300);

    if (!error) {
      supports0005Schema = true;
      return { rows: (data ?? []) as unknown as TaskRow[], extended: true };
    }

    if (!isMissingSchemaError(error)) {
      throw normalizeSupabaseError(error);
    }

    supports0005Schema = false;
  }

  const { data, error } = await supabase
    .from('tasks')
    .select(TASKS_BASE_COLUMNS)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('due_at', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(300);

  if (error) throw normalizeSupabaseError(error);
  return { rows: (data ?? []) as TaskRow[], extended: false };
}

async function fetchOrgFounders(organizationId: string): Promise<FounderMember[]> {
  const { data: memberRows, error: memberError } = await supabase
    .from('organization_members')
    .select('user_id,role,status')
    .eq('organization_id', organizationId)
    .eq('status', 'active');

  if (memberError) {
    console.error('[tasks.service] org members fetch failed:', memberError.message);
    return [];
  }

  const userIds = (memberRows ?? []).map((m) => m.user_id);
  if (userIds.length === 0) return [];

  const { data: profileRows, error: profileError } = await supabase
    .from('profiles')
    .select('id,full_name,email,avatar_url')
    .in('id', userIds);

  if (profileError) {
    console.error('[tasks.service] founder profiles fetch failed:', profileError.message);
    return userIds.map((uid) => ({
      userId: uid,
      fullName: null,
      email: null,
      avatarUrl: null,
      role: memberRows?.find((m) => m.user_id === uid)?.role ?? 'founder',
    }));
  }

  const profileMap = new Map(
    (profileRows ?? []).map((p) => [p.id, p]),
  );

  return (memberRows ?? []).map((m) => {
    const profile = profileMap.get(m.user_id);
    return {
      userId: m.user_id,
      fullName: profile?.full_name ?? null,
      email: profile?.email ?? null,
      avatarUrl: profile?.avatar_url ?? null,
      role: m.role,
    };
  });
}

async function fetchOptionalContext(organizationId: string): Promise<{
  clients: TaskClientOption[];
  projects: TaskProjectOption[];
  availability: AvailabilityEntryRow[];
}> {
  const [clientsRes, projectsRes, availabilityRes] = await Promise.all([
    supabase
      .from('clients')
      .select('id,name,status')
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .order('name', { ascending: true })
      .limit(200),
    supabase
      .from('projects')
      .select('id,name,client_id,status')
      .eq('organization_id', organizationId)
      .order('name', { ascending: true })
      .limit(200),
    supabase
      .from('availability_entries')
      .select(AVAILABILITY_COLUMNS)
      .eq('organization_id', organizationId)
      .gte('ends_at', new Date(Date.now() - 24 * 3_600_000).toISOString())
      .order('starts_at', { ascending: true })
      .limit(200),
  ]);

  if (clientsRes.error) {
    console.error('[tasks.service] optional clients fetch failed:', clientsRes.error.message);
  }
  if (projectsRes.error) {
    console.error('[tasks.service] optional projects fetch failed:', projectsRes.error.message);
  }
  if (availabilityRes.error) {
    console.error('[tasks.service] optional availability fetch failed:', availabilityRes.error.message);
  }

  return {
    clients: ((clientsRes.data ?? []) as Array<{ id: string; name: string; status: string }>).map(
      (c) => ({
        id: c.id,
        name: c.name,
        status: c.status as ClientStatus,
      }),
    ),
    projects: ((projectsRes.data ?? []) as Array<{
      id: string;
      name: string;
      client_id: string | null;
      status: string;
    }>).map((p) => ({
      id: p.id,
      name: p.name,
      clientId: p.client_id,
      status: p.status,
    })),
    availability: (availabilityRes.data ?? []) as AvailabilityEntryRow[],
  };
}

/**
 * Loads the complete Tasks workspace in parallel with zero N+1 queries.
 */
export async function fetchTasksWorkspace(
  organizationId: string,
): Promise<TasksWorkspaceData> {
  const [tasksResult, assigneesRes, dependenciesRes, founders, context] = await Promise.all([
    fetchTasksRows(organizationId),
    supabase
      .from('task_assignees')
      .select(ASSIGNEES_COLUMNS)
      .eq('organization_id', organizationId)
      .is('removed_at', null),
    supabase
      .from('task_dependencies')
      .select(DEPENDENCIES_COLUMNS)
      .eq('organization_id', organizationId),
    fetchOrgFounders(organizationId),
    fetchOptionalContext(organizationId),
  ]);

  if (assigneesRes.error) throw normalizeSupabaseError(assigneesRes.error);
  if (dependenciesRes.error) throw normalizeSupabaseError(dependenciesRes.error);

  return {
    tasks: tasksResult.rows,
    assignees: (assigneesRes.data ?? []) as TaskAssigneeRow[],
    dependencies: (dependenciesRes.data ?? []) as TaskDependencyRow[],
    founders,
    clients: context.clients,
    projects: context.projects,
    availability: context.availability,
    supportsExtendedSchema: tasksResult.extended,
  };
}

/* ========================================================================== */
/* Task Detail Queries                                                        */
/* ========================================================================== */

function parseOverridesFromActivity(
  activity: TaskActivityRow[],
): TaskPriorityOverrideEntry[] {
  const entries: TaskPriorityOverrideEntry[] = [];

  for (const row of activity) {
    if (
      row.event_type !== 'ai_priority_override' &&
      row.event_type !== 'priority_overridden'
    ) {
      continue;
    }

    const oldObj =
      row.old_value && typeof row.old_value === 'object' && !Array.isArray(row.old_value)
        ? (row.old_value as Record<string, unknown>)
        : {};
    const newObj =
      row.new_value && typeof row.new_value === 'object' && !Array.isArray(row.new_value)
        ? (row.new_value as Record<string, unknown>)
        : {};

    const aiLevel = (
      typeof oldObj.ai_priority_level === 'string' ? oldObj.ai_priority_level : 'P2'
    ) as AiPriorityLevel;
    const aiScore =
      typeof oldObj.ai_priority_score === 'number' ? oldObj.ai_priority_score : 50;
    const aiSuggested = (
      typeof oldObj.ai_suggested_priority === 'string'
        ? oldObj.ai_suggested_priority
        : 'medium'
    ) as TaskPriority;
    const founderPriority = (
      typeof newObj.founder_priority === 'string' ? newObj.founder_priority : 'medium'
    ) as TaskPriority;
    const reason = typeof newObj.reason === 'string' ? newObj.reason : null;

    entries.push({
      id: row.id,
      taskId: row.task_id,
      aiPriorityLevel: aiLevel,
      aiPriorityScore: aiScore,
      aiSuggestedPriority: aiSuggested,
      founderPriority,
      reason,
      overriddenBy: row.actor_id,
      createdAt: row.created_at ?? nowIso(),
      source: 'activity_fallback',
    });
  }

  return entries;
}

async function fetchOverridesWithFallback(
  organizationId: string,
  taskId: string,
  activityFallback: TaskActivityRow[],
): Promise<TaskPriorityOverrideEntry[]> {
  if (supports0005Schema === false) {
    return parseOverridesFromActivity(activityFallback);
  }

  const { data, error } = await supabase
    .from('task_priority_overrides')
    .select(OVERRIDES_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('task_id', taskId)
    .order('created_at', { ascending: false })
    .limit(25);

  if (!error) {
    return (data ?? []).map((row) => ({
      id: row.id,
      taskId: row.task_id,
      aiPriorityLevel: row.ai_priority_level as AiPriorityLevel,
      aiPriorityScore: row.ai_priority_score,
      aiSuggestedPriority: row.ai_suggested_priority as TaskPriority,
      founderPriority: row.founder_priority as TaskPriority,
      reason: row.reason,
      overriddenBy: row.overridden_by,
      createdAt: row.created_at,
      source: 'table' as const,
    }));
  }

  if (isMissingSchemaError(error)) {
    supports0005Schema = false;
    return parseOverridesFromActivity(activityFallback);
  }

  console.error('[tasks.service] overrides fetch failed:', error.message);
  return parseOverridesFromActivity(activityFallback);
}

/**
 * Fetches rich detail relations for one task (subtasks, checklists + items,
 * comments, dependencies, activity timeline, and AI priority overrides).
 */
export async function fetchTaskDetail(
  organizationId: string,
  taskId: string,
): Promise<TaskDetailData> {
  const [subtasksRes, checklistsRes, commentsRes, depsRes, activityRes] = await Promise.all([
    supabase
      .from('tasks')
      .select(TASKS_BASE_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('parent_task_id', taskId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('task_checklists')
      .select(CHECKLISTS_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('task_id', taskId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('task_comments')
      .select(COMMENTS_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('task_id', taskId)
      .order('created_at', { ascending: true })
      .limit(100),
    supabase
      .from('task_dependencies')
      .select(DEPENDENCIES_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('task_id', taskId)
      .order('created_at', { ascending: true }),
    supabase
      .from('task_activity')
      .select(ACTIVITY_COLUMNS)
      .eq('organization_id', organizationId)
      .eq('task_id', taskId)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (subtasksRes.error) throw normalizeSupabaseError(subtasksRes.error);
  if (checklistsRes.error) throw normalizeSupabaseError(checklistsRes.error);
  if (commentsRes.error) throw normalizeSupabaseError(commentsRes.error);
  if (depsRes.error) throw normalizeSupabaseError(depsRes.error);
  if (activityRes.error) throw normalizeSupabaseError(activityRes.error);

  const checklistRows = (checklistsRes.data ?? []) as TaskChecklistRow[];
  const checklistIds = checklistRows.map((c) => c.id);

  let itemsByChecklist = new Map<string, TaskChecklistItemRow[]>();
  if (checklistIds.length > 0) {
    const { data: itemsData, error: itemsError } = await supabase
      .from('task_checklist_items')
      .select(CHECKLIST_ITEMS_COLUMNS)
      .eq('organization_id', organizationId)
      .in('checklist_id', checklistIds)
      .order('sort_order', { ascending: true });

    if (itemsError) throw normalizeSupabaseError(itemsError);

    itemsByChecklist = new Map<string, TaskChecklistItemRow[]>();
    for (const item of (itemsData ?? []) as TaskChecklistItemRow[]) {
      const list = itemsByChecklist.get(item.checklist_id) ?? [];
      list.push(item);
      itemsByChecklist.set(item.checklist_id, list);
    }
  }

  const activityRows = (activityRes.data ?? []) as TaskActivityRow[];
  const overrides = await fetchOverridesWithFallback(organizationId, taskId, activityRows);

  return {
    subtasks: (subtasksRes.data ?? []) as TaskRow[],
    checklists: checklistRows.map((c) => ({
      ...c,
      items: itemsByChecklist.get(c.id) ?? [],
    })),
    comments: (commentsRes.data ?? []) as TaskCommentRow[],
    dependencies: (depsRes.data ?? []) as TaskDependencyRow[],
    activity: activityRows,
    overrides,
  };
}

/* ========================================================================== */
/* Task Mutations                                                             */
/* ========================================================================== */

export async function createTask(params: {
  organizationId: string;
  userId: string;
  input: QuickAddTaskInput;
  clientStatus?: ClientStatus | null;
}): Promise<TaskRow> {
  const values = parseTaskInput(quickAddTaskSchema, params.input);
  const timestamp = nowIso();

  const initialEvaluation = evaluateTaskPriority({
    title: values.title,
    description: values.description,
    status: values.status,
    currentPriority: values.priority,
    taskType: values.task_type,
    dueAt: values.due_at,
    createdAt: timestamp,
    lastActedAt: timestamp,
    estimatedMinutes: values.estimated_minutes,
    hasClient: Boolean(values.client_id),
    clientStatus: params.clientStatus ?? null,
    isPromisedCommitment: values.is_promised_commitment,
  });

  const basePayload: Database['public']['Tables']['tasks']['Insert'] = {
    organization_id: params.organizationId,
    title: values.title,
    description: values.description,
    status: values.status,
    priority: values.priority,
    task_type: values.task_type,
    due_at: values.due_at,
    estimated_minutes: values.estimated_minutes,
    sort_order: 0,
    created_by: params.userId,
    updated_by: params.userId,
    created_at: timestamp,
    updated_at: timestamp,
  };

  let createdTask: TaskRow | null = null;

  if (supports0005Schema !== false) {
    const extendedPayload: Database['public']['Tables']['tasks']['Insert'] = {
      ...basePayload,
      client_id: values.client_id,
      project_id: values.project_id,
      ai_priority_level: initialEvaluation.level,
      ai_priority_score: initialEvaluation.score,
      ai_reasoning: initialEvaluation.summary,
      ai_confidence: initialEvaluation.confidence.toFixed(3),
      escalation_state: initialEvaluation.escalationState,
      last_acted_at: timestamp,
    };

    const { data, error } = await supabase
      .from('tasks')
      .insert(extendedPayload)
      .select(TASKS_EXTENDED_COLUMNS)
      .single();

    if (!error && data) {
      supports0005Schema = true;
      createdTask = data as unknown as TaskRow;
    } else if (error && !isMissingSchemaError(error)) {
      throw normalizeSupabaseError(error);
    } else {
      supports0005Schema = false;
    }
  }

  if (!createdTask) {
    const { data, error } = await supabase
      .from('tasks')
      .insert(basePayload)
      .select(TASKS_BASE_COLUMNS)
      .single();

    if (error) throw normalizeSupabaseError(error);
    createdTask = data as TaskRow;
  }

  // Persist initial assignees if provided
  const uniqueAssignees = [...new Set(values.assignee_ids)];
  if (uniqueAssignees.length > 0) {
    const { error: assigneeError } = await supabase.from('task_assignees').insert(
      uniqueAssignees.map((uid) => ({
        organization_id: params.organizationId,
        task_id: createdTask!.id,
        user_id: uid,
        assigned_by: params.userId,
        assigned_at: timestamp,
        removed_at: null,
      })),
    );
    if (assigneeError) {
      console.error('[tasks.service] initial assignees insert failed:', assigneeError.message);
    }

    // Auto-notify assigned co-founder
    try {
      for (const uid of uniqueAssignees) {
        if (uid !== params.userId) {
          await supabase.from('notifications').insert({
            organization_id: params.organizationId,
            recipient_user_id: uid,
            type: 'task_assigned',
            title: `Task assigned: ${createdTask!.title}`,
            body: `You were assigned to "${createdTask!.title}" (${createdTask!.priority.toUpperCase()}).`,
            entity_type: 'task',
            entity_id: createdTask!.id,
            priority: createdTask!.priority === 'urgent' ? 'urgent' : 'high',
          });
        }
      }
    } catch (notifErr) {
      console.warn('[tasks.service] assignment notification dispatch warning:', notifErr);
    }
  }

  await appendTaskActivity({
    organizationId: params.organizationId,
    taskId: createdTask.id,
    actorId: params.userId,
    eventType: 'created',
    newValue: {
      title: createdTask.title,
      status: createdTask.status,
      priority: createdTask.priority,
      ai_priority_level: initialEvaluation.level,
      ai_priority_score: initialEvaluation.score,
      is_promised_commitment: values.is_promised_commitment,
    },
  });

  return createdTask;
}

export async function updateTask(params: {
  organizationId: string;
  userId: string;
  taskId: string;
  previous?: Pick<TaskRow, 'status' | 'priority' | 'title'>;
  input: UpdateTaskInput;
}): Promise<TaskRow> {
  const values = parseTaskInput(updateTaskSchema, params.input);
  const timestamp = nowIso();

  const baseUpdate: Database['public']['Tables']['tasks']['Update'] = {
    updated_at: timestamp,
    updated_by: params.userId,
  };

  if (values.title !== undefined) baseUpdate.title = values.title;
  if (values.description !== undefined) baseUpdate.description = values.description;
  if (values.status !== undefined) {
    baseUpdate.status = values.status;
    baseUpdate.completed_at = values.status === 'completed' ? timestamp : null;
  }
  if (values.priority !== undefined) baseUpdate.priority = values.priority;
  if (values.task_type !== undefined) baseUpdate.task_type = values.task_type;
  if (values.start_at !== undefined) baseUpdate.start_at = values.start_at;
  if (values.due_at !== undefined) baseUpdate.due_at = values.due_at;
  if (values.estimated_minutes !== undefined) {
    baseUpdate.estimated_minutes = values.estimated_minutes;
  }
  if (values.sort_order !== undefined) baseUpdate.sort_order = values.sort_order;

  let updatedTask: TaskRow | null = null;

  if (supports0005Schema !== false) {
    const extendedUpdate: Database['public']['Tables']['tasks']['Update'] = {
      ...baseUpdate,
      last_acted_at: timestamp,
    };
    if (values.client_id !== undefined) extendedUpdate.client_id = values.client_id;
    if (values.project_id !== undefined) extendedUpdate.project_id = values.project_id;

    const { data, error } = await supabase
      .from('tasks')
      .update(extendedUpdate)
      .eq('organization_id', params.organizationId)
      .eq('id', params.taskId)
      .is('deleted_at', null)
      .select(TASKS_EXTENDED_COLUMNS)
      .single();

    if (!error && data) {
      supports0005Schema = true;
      updatedTask = data as unknown as TaskRow;
    } else if (error && !isMissingSchemaError(error)) {
      throw normalizeSupabaseError(error);
    } else {
      supports0005Schema = false;
    }
  }

  if (!updatedTask) {
    const { data, error } = await supabase
      .from('tasks')
      .update(baseUpdate)
      .eq('organization_id', params.organizationId)
      .eq('id', params.taskId)
      .is('deleted_at', null)
      .select(TASKS_BASE_COLUMNS)
      .single();

    if (error) throw normalizeSupabaseError(error);
    updatedTask = data as TaskRow;
  }

  // Record audit events for status and priority changes
  if (
    values.status !== undefined &&
    params.previous &&
    params.previous.status !== values.status
  ) {
    await appendTaskActivity({
      organizationId: params.organizationId,
      taskId: params.taskId,
      actorId: params.userId,
      eventType: 'status_changed',
      oldValue: { status: params.previous.status },
      newValue: { status: values.status },
    });
  }

  if (
    values.priority !== undefined &&
    params.previous &&
    params.previous.priority !== values.priority
  ) {
    await appendTaskActivity({
      organizationId: params.organizationId,
      taskId: params.taskId,
      actorId: params.userId,
      eventType: 'priority_changed',
      oldValue: { priority: params.previous.priority },
      newValue: { priority: values.priority },
    });
  }

  return updatedTask;
}

export async function toggleTaskCompletion(params: {
  organizationId: string;
  userId: string;
  taskId: string;
  previousStatus: TaskStatus;
  completed: boolean;
}): Promise<TaskRow> {
  const nextStatus: TaskStatus = params.completed ? 'completed' : 'todo';
  return updateTask({
    organizationId: params.organizationId,
    userId: params.userId,
    taskId: params.taskId,
    previous: {
      status: params.previousStatus,
      priority: 'medium',
      title: '',
    },
    input: { status: nextStatus },
  });
}

export async function softDeleteTask(params: {
  organizationId: string;
  userId: string;
  taskId: string;
  title?: string;
}): Promise<void> {
  const timestamp = nowIso();
  const { error } = await supabase
    .from('tasks')
    .update({
      deleted_at: timestamp,
      updated_at: timestamp,
      updated_by: params.userId,
    })
    .eq('organization_id', params.organizationId)
    .eq('id', params.taskId)
    .is('deleted_at', null);

  if (error) throw normalizeSupabaseError(error);

  await appendTaskActivity({
    organizationId: params.organizationId,
    taskId: params.taskId,
    actorId: params.userId,
    eventType: 'soft_deleted',
    oldValue: params.title ? { title: params.title } : null,
    newValue: { deleted_at: timestamp },
  });
}

/* ========================================================================== */
/* Assignees (Soft Remove via removed_at)                                     */
/* ========================================================================== */

export async function syncTaskAssignees(params: {
  organizationId: string;
  userId: string;
  taskId: string;
  currentAssigneeUserIds: readonly string[];
  nextAssigneeUserIds: readonly string[];
}): Promise<void> {
  const currentSet = new Set(params.currentAssigneeUserIds);
  const nextSet = new Set(params.nextAssigneeUserIds);

  const toAdd = [...nextSet].filter((uid) => !currentSet.has(uid));
  const toRemove = [...currentSet].filter((uid) => !nextSet.has(uid));

  if (toAdd.length === 0 && toRemove.length === 0) return;

  const timestamp = nowIso();

  if (toRemove.length > 0) {
    const { error } = await supabase
      .from('task_assignees')
      .update({ removed_at: timestamp })
      .eq('organization_id', params.organizationId)
      .eq('task_id', params.taskId)
      .in('user_id', toRemove)
      .is('removed_at', null);

    if (error) throw normalizeSupabaseError(error);
  }

  if (toAdd.length > 0) {
    const { error } = await supabase.from('task_assignees').insert(
      toAdd.map((uid) => ({
        organization_id: params.organizationId,
        task_id: params.taskId,
        user_id: uid,
        assigned_by: params.userId,
        assigned_at: timestamp,
        removed_at: null,
      })),
    );

    if (error) throw normalizeSupabaseError(error);
  }

  // Touch parent task updated_at
  const { error: touchError } = await supabase
    .from('tasks')
    .update({ updated_at: timestamp, updated_by: params.userId })
    .eq('organization_id', params.organizationId)
    .eq('id', params.taskId);

  if (touchError) {
    console.error('[tasks.service] failed to touch task after assignee sync:', touchError.message);
  }

  await appendTaskActivity({
    organizationId: params.organizationId,
    taskId: params.taskId,
    actorId: params.userId,
    eventType: 'assignees_updated',
    oldValue: { assignee_ids: [...currentSet] },
    newValue: { assignee_ids: [...nextSet] },
  });
}

/* ========================================================================== */
/* Subtasks                                                                   */
/* ========================================================================== */

export async function createSubtask(params: {
  organizationId: string;
  userId: string;
  input: CreateSubtaskInput;
}): Promise<TaskRow> {
  const values = parseTaskInput(createSubtaskSchema, params.input);
  const timestamp = nowIso();

  const { data, error } = await supabase
    .from('tasks')
    .insert({
      organization_id: params.organizationId,
      parent_task_id: values.parent_task_id,
      title: values.title,
      status: 'todo',
      priority: values.priority,
      task_type: 'general',
      due_at: values.due_at,
      sort_order: 0,
      created_by: params.userId,
      updated_by: params.userId,
      created_at: timestamp,
      updated_at: timestamp,
    })
    .select(TASKS_BASE_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);

  await appendTaskActivity({
    organizationId: params.organizationId,
    taskId: values.parent_task_id,
    actorId: params.userId,
    eventType: 'subtask_added',
    newValue: { subtask_id: data.id, title: data.title },
  });

  return data as TaskRow;
}

/* ========================================================================== */
/* Checklists & Checklist Items                                               */
/* ========================================================================== */

export async function createChecklist(params: {
  organizationId: string;
  input: CreateChecklistInput;
}): Promise<TaskChecklistRow> {
  const values = parseTaskInput(createChecklistSchema, params.input);

  const { data, error } = await supabase
    .from('task_checklists')
    .insert({
      organization_id: params.organizationId,
      task_id: values.task_id,
      title: values.title,
      sort_order: 0,
    })
    .select(CHECKLISTS_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);
  return data as TaskChecklistRow;
}

export async function deleteChecklist(params: {
  organizationId: string;
  checklistId: string;
}): Promise<void> {
  const { error } = await supabase
    .from('task_checklists')
    .delete()
    .eq('organization_id', params.organizationId)
    .eq('id', params.checklistId);

  if (error) throw normalizeSupabaseError(error);
}

export async function createChecklistItem(params: {
  organizationId: string;
  input: CreateChecklistItemInput;
}): Promise<TaskChecklistItemRow> {
  const values = parseTaskInput(createChecklistItemSchema, params.input);

  const { data, error } = await supabase
    .from('task_checklist_items')
    .insert({
      organization_id: params.organizationId,
      checklist_id: values.checklist_id,
      title: values.title,
      is_completed: false,
      sort_order: 0,
    })
    .select(CHECKLIST_ITEMS_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);
  return data as TaskChecklistItemRow;
}

export async function toggleChecklistItem(params: {
  organizationId: string;
  userId: string;
  itemId: string;
  isCompleted: boolean;
}): Promise<TaskChecklistItemRow> {
  const values = parseTaskInput(toggleChecklistItemSchema, {
    item_id: params.itemId,
    is_completed: params.isCompleted,
  });
  const timestamp = nowIso();

  const { data, error } = await supabase
    .from('task_checklist_items')
    .update({
      is_completed: values.is_completed,
      completed_by: values.is_completed ? params.userId : null,
      completed_at: values.is_completed ? timestamp : null,
    })
    .eq('organization_id', params.organizationId)
    .eq('id', values.item_id)
    .select(CHECKLIST_ITEMS_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);
  return data as TaskChecklistItemRow;
}

export async function deleteChecklistItem(params: {
  organizationId: string;
  itemId: string;
}): Promise<void> {
  const { error } = await supabase
    .from('task_checklist_items')
    .delete()
    .eq('organization_id', params.organizationId)
    .eq('id', params.itemId);

  if (error) throw normalizeSupabaseError(error);
}

/* ========================================================================== */
/* Comments                                                                   */
/* ========================================================================== */

export async function createTaskComment(params: {
  organizationId: string;
  userId: string;
  input: CreateTaskCommentInput;
}): Promise<TaskCommentRow> {
  const values = parseTaskInput(createTaskCommentSchema, params.input);

  const { data, error } = await supabase
    .from('task_comments')
    .insert({
      organization_id: params.organizationId,
      task_id: values.task_id,
      user_id: params.userId,
      content: values.content,
      created_at: nowIso(),
    })
    .select(COMMENTS_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);
  return data as TaskCommentRow;
}

export async function deleteTaskComment(params: {
  organizationId: string;
  commentId: string;
}): Promise<void> {
  const { error } = await supabase
    .from('task_comments')
    .delete()
    .eq('organization_id', params.organizationId)
    .eq('id', params.commentId);

  if (error) throw normalizeSupabaseError(error);
}

/* ========================================================================== */
/* Dependencies                                                               */
/* ========================================================================== */

export async function addTaskDependency(params: {
  organizationId: string;
  userId: string;
  input: CreateTaskDependencyInput;
}): Promise<TaskDependencyRow> {
  const values = parseTaskInput(createTaskDependencySchema, params.input);

  const { data, error } = await supabase
    .from('task_dependencies')
    .insert({
      organization_id: params.organizationId,
      task_id: values.task_id,
      depends_on_task_id: values.depends_on_task_id,
      created_at: nowIso(),
    })
    .select(DEPENDENCIES_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);

  await appendTaskActivity({
    organizationId: params.organizationId,
    taskId: values.task_id,
    actorId: params.userId,
    eventType: 'dependency_added',
    newValue: { depends_on_task_id: values.depends_on_task_id },
  });

  return data as TaskDependencyRow;
}

export async function removeTaskDependency(params: {
  organizationId: string;
  userId: string;
  taskId: string;
  dependencyId: string;
}): Promise<void> {
  const { error } = await supabase
    .from('task_dependencies')
    .delete()
    .eq('organization_id', params.organizationId)
    .eq('id', params.dependencyId);

  if (error) throw normalizeSupabaseError(error);

  await appendTaskActivity({
    organizationId: params.organizationId,
    taskId: params.taskId,
    actorId: params.userId,
    eventType: 'dependency_removed',
    oldValue: { dependency_id: params.dependencyId },
  });
}

/* ========================================================================== */
/* AI Priority Accept / Override (BUILD-BRIEF.md §5 + 0005 Graceful Fallback) */
/* ========================================================================== */

export async function applyAiPriorityDecision(params: {
  organizationId: string;
  userId: string;
  previousPriority: TaskPriority;
  input: AiPriorityOverrideInput;
}): Promise<{ task: TaskRow; storedInOverrideTable: boolean }> {
  const values = parseTaskInput(aiPriorityOverrideSchema, params.input);
  const timestamp = nowIso();

  let updatedTask: TaskRow | null = null;

  // 1) Update tasks.priority (founder's final decision) and preserve AI fields separately when 0005 exists
  if (supports0005Schema !== false) {
    const { data, error } = await supabase
      .from('tasks')
      .update({
        priority: values.founder_priority,
        ai_priority_level: values.ai_priority_level,
        ai_priority_score: values.ai_priority_score,
        ai_reasoning: values.ai_reasoning || null,
        ai_confidence: values.ai_confidence.toFixed(3),
        escalation_state: values.escalation_state,
        last_acted_at: timestamp,
        updated_at: timestamp,
        updated_by: params.userId,
      })
      .eq('organization_id', params.organizationId)
      .eq('id', values.task_id)
      .is('deleted_at', null)
      .select(TASKS_EXTENDED_COLUMNS)
      .single();

    if (!error && data) {
      supports0005Schema = true;
      updatedTask = data as unknown as TaskRow;
    } else if (error && !isMissingSchemaError(error)) {
      throw normalizeSupabaseError(error);
    } else {
      supports0005Schema = false;
    }
  }

  if (!updatedTask) {
    const { data, error } = await supabase
      .from('tasks')
      .update({
        priority: values.founder_priority,
        updated_at: timestamp,
        updated_by: params.userId,
      })
      .eq('organization_id', params.organizationId)
      .eq('id', values.task_id)
      .is('deleted_at', null)
      .select(TASKS_BASE_COLUMNS)
      .single();

    if (error) throw normalizeSupabaseError(error);
    updatedTask = data as TaskRow;
  }

  // 2) Record separate audit trail (0005 table with automatic task_activity fallback)
  let storedInOverrideTable = false;

  if (values.decision === 'overridden') {
    if (supports0005Schema !== false) {
      const { error: overrideErr } = await supabase.from('task_priority_overrides').insert({
        organization_id: params.organizationId,
        task_id: values.task_id,
        ai_priority_level: values.ai_priority_level,
        ai_priority_score: values.ai_priority_score,
        ai_suggested_priority: values.ai_suggested_priority,
        founder_priority: values.founder_priority,
        reason: values.reason,
        overridden_by: params.userId,
        created_at: timestamp,
      });

      if (!overrideErr) {
        storedInOverrideTable = true;
      } else if (isMissingSchemaError(overrideErr)) {
        supports0005Schema = false;
      } else {
        throw normalizeSupabaseError(overrideErr);
      }
    }

    await appendTaskActivity({
      organizationId: params.organizationId,
      taskId: values.task_id,
      actorId: params.userId,
      eventType: 'ai_priority_override',
      oldValue: {
        previous_priority: params.previousPriority,
        ai_priority_level: values.ai_priority_level,
        ai_priority_score: values.ai_priority_score,
        ai_suggested_priority: values.ai_suggested_priority,
      },
      newValue: {
        decision: 'overridden',
        founder_priority: values.founder_priority,
        reason: values.reason,
      },
      strict: !storedInOverrideTable,
    });
  } else {
    await appendTaskActivity({
      organizationId: params.organizationId,
      taskId: values.task_id,
      actorId: params.userId,
      eventType: 'ai_priority_accepted',
      oldValue: {
        previous_priority: params.previousPriority,
      },
      newValue: {
        decision: 'accepted',
        ai_priority_level: values.ai_priority_level,
        ai_priority_score: values.ai_priority_score,
        founder_priority: values.founder_priority,
      },
    });
  }

  return { task: updatedTask, storedInOverrideTable };
}

/**
 * Helper to build the PriorityEvaluation input for a live TaskRow using
 * workspace context (client status, downstream dependencies, availability).
 */
export function evaluateWorkspaceTask(params: {
  task: TaskRow;
  clientStatus?: ClientStatus | null;
  downstreamDependencyCount: number;
  assigneeUnavailableHours: number;
  isPromisedCommitment?: boolean;
  blockingType?: 'none' | 'sale' | 'payment' | 'delivery' | 'project' | 'founder';
  now?: Date;
}): PriorityEvaluation {
  const { task } = params;
  return evaluateTaskPriority({
    title: task.title,
    description: task.description,
    status: task.status as TaskStatus,
    currentPriority: task.priority as TaskPriority,
    taskType: task.task_type as TaskType,
    dueAt: task.due_at,
    createdAt: task.created_at,
    lastActedAt: task.last_acted_at ?? task.updated_at ?? task.created_at,
    estimatedMinutes: task.estimated_minutes,
    hasClient: Boolean(task.client_id),
    clientStatus: params.clientStatus ?? null,
    isPromisedCommitment: params.isPromisedCommitment,
    blockingType: params.blockingType,
    downstreamDependencyCount: params.downstreamDependencyCount,
    assigneeUnavailableHours: params.assigneeUnavailableHours,
    now: params.now,
  });
}
