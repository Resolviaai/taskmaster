import type { z } from 'zod';

import { AppError, normalizeSupabaseError, nowIso } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  convertInboxToResourceSchema,
  convertInboxToTaskSchema,
  createInboxItemSchema,
  updateInboxItemSchema,
  type ConvertInboxToResourceInput,
  type ConvertInboxToTaskInput,
  type CreateInboxItemInput,
  type UpdateInboxItemInput,
} from '@/schemas/inbox.schema';
import { createTask, type FounderMember, type TaskRow } from '@/services/tasks.service';
import type { Database } from '@/types/database.types';

/* ========================================================================== */
/* Domain Types                                                               */
/* ========================================================================== */

export type InboxItemRow = Database['public']['Tables']['inbox_items']['Row'];
export type InboxConversionRow = Database['public']['Tables']['inbox_conversions']['Row'];
export type ResourceRow = Database['public']['Tables']['resources']['Row'];
export type ResourceCategoryRow = Database['public']['Tables']['resource_categories']['Row'];

export interface InboxWorkspaceData {
  items: InboxItemRow[];
  conversions: InboxConversionRow[];
  founders: FounderMember[];
  resourceCategories: ResourceCategoryRow[];
}

/* ========================================================================== */
/* Explicit Column Selects (Zero SELECT *)                                    */
/* ========================================================================== */

const INBOX_ITEMS_COLUMNS =
  'id,organization_id,title,content,source_type,source_url,sender,status,priority,received_at,assigned_to,created_by,created_at,updated_at';

const INBOX_CONVERSIONS_COLUMNS =
  'id,organization_id,inbox_item_id,task_id,resource_id,converted_by,created_at';

const RESOURCES_COLUMNS =
  'id,organization_id,title,url,description,resource_type,notes,is_favorite,created_by,created_at,updated_at,archived_at';

const RESOURCE_CATEGORIES_COLUMNS = 'id,organization_id,name';

/* ========================================================================== */
/* Validation Helper                                                          */
/* ========================================================================== */

function parseInboxInput<Output, Input>(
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

/* ========================================================================== */
/* Workspace Query (Batched — Zero N+1)                                       */
/* ========================================================================== */

async function fetchOrgFounders(organizationId: string): Promise<FounderMember[]> {
  const { data: members, error: membersErr } = await supabase
    .from('organization_members')
    .select('user_id,role,status')
    .eq('organization_id', organizationId)
    .eq('status', 'active');

  if (membersErr) {
    console.error('[inbox.service] org members fetch failed:', membersErr.message);
    return [];
  }

  const userIds = (members ?? []).map((m) => m.user_id);
  if (userIds.length === 0) return [];

  const { data: profiles, error: profilesErr } = await supabase
    .from('profiles')
    .select('id,full_name,email,avatar_url')
    .in('id', userIds);

  if (profilesErr) {
    console.error('[inbox.service] profiles fetch failed:', profilesErr.message);
  }

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
  return (members ?? []).map((m) => {
    const p = profileMap.get(m.user_id);
    return {
      userId: m.user_id,
      fullName: p?.full_name ?? null,
      email: p?.email ?? null,
      avatarUrl: p?.avatar_url ?? null,
      role: m.role,
    };
  });
}

export async function fetchInboxWorkspace(
  organizationId: string,
): Promise<InboxWorkspaceData> {
  const [itemsRes, conversionsRes, founders, categoriesRes] = await Promise.all([
    supabase
      .from('inbox_items')
      .select(INBOX_ITEMS_COLUMNS)
      .eq('organization_id', organizationId)
      .order('received_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(250),
    supabase
      .from('inbox_conversions')
      .select(INBOX_CONVERSIONS_COLUMNS)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(300),
    fetchOrgFounders(organizationId),
    supabase
      .from('resource_categories')
      .select(RESOURCE_CATEGORIES_COLUMNS)
      .eq('organization_id', organizationId)
      .order('name', { ascending: true })
      .limit(100),
  ]);

  if (itemsRes.error) throw normalizeSupabaseError(itemsRes.error);
  if (conversionsRes.error) throw normalizeSupabaseError(conversionsRes.error);
  if (categoriesRes.error) {
    console.error('[inbox.service] resource categories fetch failed:', categoriesRes.error.message);
  }

  return {
    items: (itemsRes.data ?? []) as InboxItemRow[],
    conversions: (conversionsRes.data ?? []) as InboxConversionRow[],
    founders,
    resourceCategories: (categoriesRes.data ?? []) as ResourceCategoryRow[],
  };
}

/* ========================================================================== */
/* Inbox CRUD Mutations                                                       */
/* ========================================================================== */

export async function createInboxItem(params: {
  organizationId: string;
  userId: string;
  input: CreateInboxItemInput;
}): Promise<InboxItemRow> {
  const values = parseInboxInput(createInboxItemSchema, params.input);
  const timestamp = nowIso();

  const { data, error } = await supabase
    .from('inbox_items')
    .insert({
      organization_id: params.organizationId,
      title: values.title,
      content: values.content,
      source_type: values.source_type,
      source_url: values.source_url,
      sender: values.sender,
      status: 'unprocessed',
      priority: values.priority,
      assigned_to: values.assigned_to,
      received_at: values.received_at ?? timestamp,
      created_by: params.userId,
      created_at: timestamp,
      updated_at: timestamp,
    })
    .select(INBOX_ITEMS_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);
  return data as InboxItemRow;
}

export async function updateInboxItem(params: {
  organizationId: string;
  itemId: string;
  input: UpdateInboxItemInput;
}): Promise<InboxItemRow> {
  const values = parseInboxInput(updateInboxItemSchema, params.input);
  const timestamp = nowIso();

  const updatePayload: Database['public']['Tables']['inbox_items']['Update'] = {
    updated_at: timestamp,
  };

  if (values.title !== undefined) updatePayload.title = values.title;
  if (values.content !== undefined) updatePayload.content = values.content;
  if (values.source_type !== undefined) updatePayload.source_type = values.source_type;
  if (values.source_url !== undefined) updatePayload.source_url = values.source_url;
  if (values.sender !== undefined) updatePayload.sender = values.sender;
  if (values.status !== undefined) updatePayload.status = values.status;
  if (values.priority !== undefined) updatePayload.priority = values.priority;
  if (values.assigned_to !== undefined) updatePayload.assigned_to = values.assigned_to;

  const { data, error } = await supabase
    .from('inbox_items')
    .update(updatePayload)
    .eq('organization_id', params.organizationId)
    .eq('id', params.itemId)
    .select(INBOX_ITEMS_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);
  return data as InboxItemRow;
}

export async function deleteInboxItem(params: {
  organizationId: string;
  itemId: string;
}): Promise<void> {
  // Clean up any child conversion provenance rows first to avoid FK 23503
  const { error: convErr } = await supabase
    .from('inbox_conversions')
    .delete()
    .eq('organization_id', params.organizationId)
    .eq('inbox_item_id', params.itemId);

  if (convErr) throw normalizeSupabaseError(convErr);

  const { error } = await supabase
    .from('inbox_items')
    .delete()
    .eq('organization_id', params.organizationId)
    .eq('id', params.itemId);

  if (error) throw normalizeSupabaseError(error);
}

/* ========================================================================== */
/* Conversions with Full Provenance (IN-02)                                   */
/* ========================================================================== */

/**
 * Converts an inbox item into a tracked Task (using `tasks.service.ts`),
 * records provenance in `inbox_conversions`, and marks the inbox item `completed`.
 */
export async function convertInboxItemToTask(params: {
  organizationId: string;
  userId: string;
  input: ConvertInboxToTaskInput;
}): Promise<{ task: TaskRow; conversion: InboxConversionRow }> {
  const values = parseInboxInput(convertInboxToTaskSchema, params.input);

  // 1) Create the Task via canonical tasks.service (handles assignees, activity, AI scoring & 0005 fallback)
  const task = await createTask({
    organizationId: params.organizationId,
    userId: params.userId,
    input: {
      title: values.title,
      description: values.description ?? undefined,
      status: 'todo',
      priority: values.priority,
      task_type: values.task_type,
      due_at: values.due_at,
      estimated_minutes: values.estimated_minutes,
      assignee_ids: values.assignee_ids,
      is_promised_commitment: values.is_promised_commitment,
    },
  });

  const timestamp = nowIso();

  // 2) Insert conversion provenance row
  const { data: conversionData, error: conversionError } = await supabase
    .from('inbox_conversions')
    .insert({
      organization_id: params.organizationId,
      inbox_item_id: values.inbox_item_id,
      task_id: task.id,
      resource_id: null,
      converted_by: params.userId,
      created_at: timestamp,
    })
    .select(INBOX_CONVERSIONS_COLUMNS)
    .single();

  if (conversionError) throw normalizeSupabaseError(conversionError);

  // 3) Mark inbox item completed with explicit updated_at
  const { error: statusError } = await supabase
    .from('inbox_items')
    .update({
      status: 'completed',
      updated_at: timestamp,
    })
    .eq('organization_id', params.organizationId)
    .eq('id', values.inbox_item_id);

  if (statusError) throw normalizeSupabaseError(statusError);

  return {
    task,
    conversion: conversionData as InboxConversionRow,
  };
}

/**
 * Converts an inbox item into a Saved Resource, optionally assigns a category,
 * records provenance in `inbox_conversions`, and marks the inbox item `completed`.
 */
export async function convertInboxItemToResource(params: {
  organizationId: string;
  userId: string;
  input: ConvertInboxToResourceInput;
}): Promise<{ resource: ResourceRow; conversion: InboxConversionRow }> {
  const values = parseInboxInput(convertInboxToResourceSchema, params.input);
  const timestamp = nowIso();

  // 1) Insert Saved Resource
  const { data: resourceData, error: resourceError } = await supabase
    .from('resources')
    .insert({
      organization_id: params.organizationId,
      title: values.title,
      url: values.url,
      description: values.description,
      resource_type: values.resource_type,
      notes: values.notes,
      is_favorite: values.is_favorite,
      created_by: params.userId,
      created_at: timestamp,
      updated_at: timestamp,
    })
    .select(RESOURCES_COLUMNS)
    .single();

  if (resourceError) throw normalizeSupabaseError(resourceError);
  const resource = resourceData as ResourceRow;

  // 2) Optional category assignment
  if (values.category_id) {
    const { error: catErr } = await supabase.from('resource_category_assignments').insert({
      organization_id: params.organizationId,
      resource_id: resource.id,
      category_id: values.category_id,
    });
    if (catErr) {
      console.error('[inbox.service] resource category assignment failed:', catErr.message);
    }
  }

  // 3) Insert conversion provenance row
  const { data: conversionData, error: conversionError } = await supabase
    .from('inbox_conversions')
    .insert({
      organization_id: params.organizationId,
      inbox_item_id: values.inbox_item_id,
      task_id: null,
      resource_id: resource.id,
      converted_by: params.userId,
      created_at: timestamp,
    })
    .select(INBOX_CONVERSIONS_COLUMNS)
    .single();

  if (conversionError) throw normalizeSupabaseError(conversionError);

  // 4) Mark inbox item completed
  const { error: statusError } = await supabase
    .from('inbox_items')
    .update({
      status: 'completed',
      updated_at: timestamp,
    })
    .eq('organization_id', params.organizationId)
    .eq('id', values.inbox_item_id);

  if (statusError) throw normalizeSupabaseError(statusError);

  return {
    resource,
    conversion: conversionData as InboxConversionRow,
  };
}
