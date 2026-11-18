import {
  createSignedFileUrl,
  deleteOrgFile,
  normalizeSupabaseError,
  nowIso,
  uploadOrgFile,
  validateInput,
} from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  advanceDeliverableStatusSchema,
  assignProjectMembersSchema,
  calculateDeliverableProgress,
  changeProjectStatusSchema,
  createDeliverableSchema,
  createMilestoneSchema,
  createProjectSchema,
  createProjectUpdateSchema,
  updateDeliverableSchema,
  updateMilestoneSchema,
  updateProjectSchema,
  type CreateDeliverableInput,
  type CreateMilestoneInput,
  type CreateProjectInput,
  type CreateProjectUpdateInput,
  type DeliverableProgress,
  type ProjectDeliverableStatus,
  type ProjectStatus,
  type UpdateDeliverableInput,
  type UpdateMilestoneInput,
  type UpdateProjectInput,
} from '@/schemas/projects.schema';
import type { Database } from '@/types/database.types';

/* ========================================================================== */
/* Row & Enriched Types                                                       */
/* ========================================================================== */

export type ProjectRow = Database['public']['Tables']['projects']['Row'];
export type ProjectMemberRow = Database['public']['Tables']['project_members']['Row'];
export type ProjectMilestoneRow = Database['public']['Tables']['project_milestones']['Row'];
export type ProjectDeliverableRow = Database['public']['Tables']['project_deliverables']['Row'];
export type ProjectUpdateRow = Database['public']['Tables']['project_updates']['Row'];
export type ProjectStatusHistoryRow = Database['public']['Tables']['project_status_history']['Row'];

export interface ProjectClientSummary {
  id: string;
  name: string;
  company_name: string | null;
}

export interface FounderProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
}

export interface ProjectWithMeta extends ProjectRow {
  client: ProjectClientSummary | null;
  progress: DeliverableProgress;
  member_user_ids: string[];
}

export interface ProjectMemberWithProfile extends ProjectMemberRow {
  profile: FounderProfile | null;
}

export interface ProjectUpdateWithAuthor extends ProjectUpdateRow {
  author: FounderProfile | null;
}

export interface ProjectStatusHistoryWithActor extends ProjectStatusHistoryRow {
  actor: FounderProfile | null;
}

export interface ProjectDetailData {
  project: ProjectRow;
  client: ProjectClientSummary | null;
  members: ProjectMemberWithProfile[];
  deliverables: ProjectDeliverableRow[];
  milestones: ProjectMilestoneRow[];
  updates: ProjectUpdateWithAuthor[];
  statusHistory: ProjectStatusHistoryWithActor[];
  progress: DeliverableProgress;
}

/* ========================================================================== */
/* Explicit Column Lists (Zero SELECT *)                                      */
/* ========================================================================== */

const PROJECT_COLS =
  'id, organization_id, client_id, name, description, status, priority, start_date, due_date, completed_at, created_by, created_at, updated_at' as const;

const PROJECT_MEMBER_COLS = 'id, organization_id, project_id, user_id, assigned_at' as const;

const PROJECT_MILESTONE_COLS =
  'id, organization_id, project_id, title, description, due_date, status, completed_at' as const;

const PROJECT_DELIVERABLE_COLS =
  'id, organization_id, project_id, title, description, status, due_at, delivered_at, storage_path, created_at' as const;

const PROJECT_UPDATE_COLS =
  'id, organization_id, project_id, content, created_by, created_at' as const;

const PROJECT_STATUS_HISTORY_COLS =
  'id, organization_id, project_id, old_status, new_status, changed_by, created_at' as const;

const CLIENT_SUMMARY_COLS = 'id, name, company_name' as const;
const PROFILE_SUMMARY_COLS = 'id, full_name, email, avatar_url' as const;

/* ========================================================================== */
/* Internal Batched Lookup Helpers                                            */
/* ========================================================================== */

async function fetchProfilesByIds(userIds: readonly string[]): Promise<Map<string, FounderProfile>> {
  const uniqueIds = Array.from(new Set(userIds.filter((id) => id.length > 0)));
  const map = new Map<string, FounderProfile>();
  if (uniqueIds.length === 0) return map;

  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_SUMMARY_COLS)
    .in('id', uniqueIds);

  if (error) {
    throw normalizeSupabaseError(error);
  }

  for (const row of data ?? []) {
    map.set(row.id, row);
  }
  return map;
}

/* ========================================================================== */
/* Organization Lookups (Clients & Founders)                                  */
/* ========================================================================== */

/** Lists non-deleted org clients for filters and project forms. */
export async function listOrgClientsForProjects(
  organizationId: string,
): Promise<ProjectClientSummary[]> {
  const { data, error } = await supabase
    .from('clients')
    .select(CLIENT_SUMMARY_COLS)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .order('name', { ascending: true })
    .limit(200);

  if (error) {
    throw normalizeSupabaseError(error);
  }
  return data ?? [];
}

/** Lists active org founders via batched organization_members + profiles lookup. */
export async function listOrgFounders(organizationId: string): Promise<FounderProfile[]> {
  const { data: memberships, error } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .limit(20);

  if (error) {
    throw normalizeSupabaseError(error);
  }

  const userIds = (memberships ?? []).map((m) => m.user_id);
  if (userIds.length === 0) return [];

  const profileMap = await fetchProfilesByIds(userIds);
  return userIds
    .map((id) => profileMap.get(id))
    .filter((profile): profile is FounderProfile => profile !== undefined)
    .sort((a, b) => (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''));
}

/* ========================================================================== */
/* Projects Directory (Batched — Zero N+1 Queries)                            */
/* ========================================================================== */

export interface ListProjectsFilters {
  status?: ProjectStatus | 'all';
  clientId?: string | 'all';
}

/**
 * Fetches projects for the organization and enriches them with client names,
 * deliverable completion counts, and assigned founder IDs in parallel batched
 * queries (no N+1 loops).
 */
export async function listProjects(
  organizationId: string,
  filters?: ListProjectsFilters,
): Promise<ProjectWithMeta[]> {
  let query = supabase
    .from('projects')
    .select(PROJECT_COLS)
    .eq('organization_id', organizationId)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false, nullsFirst: false })
    .limit(100);

  if (filters?.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }
  if (filters?.clientId && filters.clientId !== 'all') {
    query = query.eq('client_id', filters.clientId);
  }

  const { data: projects, error } = await query;
  if (error) {
    throw normalizeSupabaseError(error);
  }

  const rows = projects ?? [];
  if (rows.length === 0) return [];

  const projectIds = rows.map((p) => p.id);
  const clientIds = Array.from(
    new Set(rows.map((p) => p.client_id).filter((id): id is string => typeof id === 'string')),
  );

  // Batch-fetch clients, deliverables, and members in parallel — zero N+1.
  const [clientsRes, deliverablesRes, membersRes] = await Promise.all([
    clientIds.length > 0
      ? supabase
          .from('clients')
          .select(CLIENT_SUMMARY_COLS)
          .eq('organization_id', organizationId)
          .in('id', clientIds)
      : Promise.resolve({ data: [] as ProjectClientSummary[], error: null }),
    supabase
      .from('project_deliverables')
      .select('project_id, status')
      .eq('organization_id', organizationId)
      .in('project_id', projectIds),
    supabase
      .from('project_members')
      .select('project_id, user_id')
      .eq('organization_id', organizationId)
      .in('project_id', projectIds),
  ]);

  if (clientsRes.error) throw normalizeSupabaseError(clientsRes.error);
  if (deliverablesRes.error) throw normalizeSupabaseError(deliverablesRes.error);
  if (membersRes.error) throw normalizeSupabaseError(membersRes.error);

  const clientMap = new Map<string, ProjectClientSummary>();
  for (const client of clientsRes.data ?? []) {
    clientMap.set(client.id, client);
  }

  const deliverablesByProject = new Map<string, Array<{ status: string | null }>>();
  for (const deliv of deliverablesRes.data ?? []) {
    const existing = deliverablesByProject.get(deliv.project_id) ?? [];
    existing.push({ status: deliv.status });
    deliverablesByProject.set(deliv.project_id, existing);
  }

  const membersByProject = new Map<string, string[]>();
  for (const member of membersRes.data ?? []) {
    const existing = membersByProject.get(member.project_id) ?? [];
    existing.push(member.user_id);
    membersByProject.set(member.project_id, existing);
  }

  return rows.map((project) => ({
    ...project,
    client: project.client_id ? (clientMap.get(project.client_id) ?? null) : null,
    progress: calculateDeliverableProgress(deliverablesByProject.get(project.id) ?? []),
    member_user_ids: membersByProject.get(project.id) ?? [],
  }));
}

/* ========================================================================== */
/* Project Detail                                                             */
/* ========================================================================== */

/**
 * Fetches full project detail: project row, optional client, members,
 * deliverables, milestones, updates, and append-only status history with
 * batched profile resolution (zero N+1).
 */
export async function getProjectDetail(
  organizationId: string,
  projectId: string,
): Promise<ProjectDetailData> {
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select(PROJECT_COLS)
    .eq('organization_id', organizationId)
    .eq('id', projectId)
    .single();

  if (projectError || !project) {
    throw normalizeSupabaseError(projectError ?? new Error('Project not found.'));
  }

  const [clientRes, membersRes, deliverablesRes, milestonesRes, updatesRes, historyRes] =
    await Promise.all([
      project.client_id
        ? supabase
            .from('clients')
            .select(CLIENT_SUMMARY_COLS)
            .eq('organization_id', organizationId)
            .eq('id', project.client_id)
            .maybeSingle()
        : Promise.resolve({ data: null as ProjectClientSummary | null, error: null }),
      supabase
        .from('project_members')
        .select(PROJECT_MEMBER_COLS)
        .eq('organization_id', organizationId)
        .eq('project_id', projectId)
        .order('assigned_at', { ascending: true, nullsFirst: false }),
      supabase
        .from('project_deliverables')
        .select(PROJECT_DELIVERABLE_COLS)
        .eq('organization_id', organizationId)
        .eq('project_id', projectId)
        .order('created_at', { ascending: true, nullsFirst: false }),
      supabase
        .from('project_milestones')
        .select(PROJECT_MILESTONE_COLS)
        .eq('organization_id', organizationId)
        .eq('project_id', projectId)
        .order('due_date', { ascending: true, nullsFirst: false }),
      supabase
        .from('project_updates')
        .select(PROJECT_UPDATE_COLS)
        .eq('organization_id', organizationId)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false, nullsFirst: false })
        .limit(100),
      supabase
        .from('project_status_history')
        .select(PROJECT_STATUS_HISTORY_COLS)
        .eq('organization_id', organizationId)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false, nullsFirst: false })
        .limit(100),
    ]);

  if (clientRes.error) throw normalizeSupabaseError(clientRes.error);
  if (membersRes.error) throw normalizeSupabaseError(membersRes.error);
  if (deliverablesRes.error) throw normalizeSupabaseError(deliverablesRes.error);
  if (milestonesRes.error) throw normalizeSupabaseError(milestonesRes.error);
  if (updatesRes.error) throw normalizeSupabaseError(updatesRes.error);
  if (historyRes.error) throw normalizeSupabaseError(historyRes.error);

  const memberRows = membersRes.data ?? [];
  const deliverableRows = deliverablesRes.data ?? [];
  const milestoneRows = milestonesRes.data ?? [];
  const updateRows = updatesRes.data ?? [];
  const historyRows = historyRes.data ?? [];

  // Single batched lookup for all user profiles referenced across members, updates, and history.
  const userIds: string[] = [];
  for (const m of memberRows) userIds.push(m.user_id);
  for (const u of updateRows) {
    if (u.created_by) userIds.push(u.created_by);
  }
  for (const h of historyRows) {
    if (h.changed_by) userIds.push(h.changed_by);
  }

  const profileMap = await fetchProfilesByIds(userIds);

  return {
    project,
    client: clientRes.data ?? null,
    members: memberRows.map((m) => ({
      ...m,
      profile: profileMap.get(m.user_id) ?? null,
    })),
    deliverables: deliverableRows,
    milestones: milestoneRows,
    updates: updateRows.map((u) => ({
      ...u,
      author: u.created_by ? (profileMap.get(u.created_by) ?? null) : null,
    })),
    statusHistory: historyRows.map((h) => ({
      ...h,
      actor: h.changed_by ? (profileMap.get(h.changed_by) ?? null) : null,
    })),
    progress: calculateDeliverableProgress(deliverableRows),
  };
}

/* ========================================================================== */
/* Project Mutations                                                          */
/* ========================================================================== */

/**
 * Creates a project, optional `project_members` assignments, and the initial
 * append-only `project_status_history` audit entry.
 */
export async function createProject(
  organizationId: string,
  userId: string,
  rawInput: CreateProjectInput,
): Promise<ProjectRow> {
  const input = validateInput(createProjectSchema, rawInput);
  const now = nowIso();

  const { data: project, error } = await supabase
    .from('projects')
    .insert({
      organization_id: organizationId,
      name: input.name,
      description: input.description ?? null,
      client_id: input.client_id ?? null,
      status: input.status,
      priority: input.priority,
      start_date: input.start_date ?? null,
      due_date: input.due_date ?? null,
      completed_at: input.status === 'completed' ? now : null,
      created_by: userId,
      created_at: now,
      updated_at: now,
    })
    .select(PROJECT_COLS)
    .single();

  if (error || !project) {
    throw normalizeSupabaseError(error ?? new Error('Unable to create project.'));
  }

  const sideWrites: Array<PromiseLike<{ error: unknown }>> = [
    supabase.from('project_status_history').insert({
      organization_id: organizationId,
      project_id: project.id,
      old_status: null,
      new_status: project.status,
      changed_by: userId,
      created_at: now,
    }),
  ];

  const memberUserIds = input.member_user_ids ?? [];
  if (memberUserIds.length > 0) {
    sideWrites.push(
      supabase.from('project_members').insert(
        memberUserIds.map((memberId) => ({
          organization_id: organizationId,
          project_id: project.id,
          user_id: memberId,
          assigned_at: now,
        })),
      ),
    );
  }

  const sideResults = await Promise.all(sideWrites);
  for (const res of sideResults) {
    if (res.error) {
      throw normalizeSupabaseError(res.error);
    }
  }

  return project;
}

/**
 * Updates project metadata, writes an append-only `project_status_history` row
 * whenever status changes, and optionally syncs `project_members`.
 */
export async function updateProject(
  organizationId: string,
  projectId: string,
  userId: string,
  rawInput: UpdateProjectInput,
  previousStatus?: string,
): Promise<ProjectRow> {
  const input = validateInput(updateProjectSchema, rawInput);
  const now = nowIso();

  const patch: Database['public']['Tables']['projects']['Update'] = {
    updated_at: now,
  };

  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.client_id !== undefined) patch.client_id = input.client_id;
  if (input.priority !== undefined) patch.priority = input.priority;
  if (input.start_date !== undefined) patch.start_date = input.start_date;
  if (input.due_date !== undefined) patch.due_date = input.due_date;

  const statusChanged =
    input.status !== undefined && previousStatus !== undefined && input.status !== previousStatus;

  if (input.status !== undefined) {
    patch.status = input.status;
    if (statusChanged) {
      patch.completed_at = input.status === 'completed' ? now : null;
    }
  }

  const { data: updated, error } = await supabase
    .from('projects')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', projectId)
    .select(PROJECT_COLS)
    .single();

  if (error || !updated) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update project.'));
  }

  if (statusChanged && input.status) {
    const { error: historyError } = await supabase.from('project_status_history').insert({
      organization_id: organizationId,
      project_id: projectId,
      old_status: previousStatus,
      new_status: input.status,
      changed_by: userId,
      created_at: now,
    });
    if (historyError) {
      throw normalizeSupabaseError(historyError);
    }
  }

  if (input.member_user_ids !== undefined) {
    await syncProjectMembers(organizationId, projectId, input.member_user_ids);
  }

  return updated;
}

/**
 * Transitions a project's status, sets `completed_at` when `'completed'`,
 * updates `updated_at`, and appends a `project_status_history` audit row.
 */
export async function changeProjectStatus(
  organizationId: string,
  projectId: string,
  userId: string,
  oldStatus: ProjectStatus,
  nextStatus: ProjectStatus,
): Promise<ProjectRow> {
  const { status } = validateInput(changeProjectStatusSchema, { status: nextStatus });
  const now = nowIso();

  const { data: updated, error } = await supabase
    .from('projects')
    .update({
      status,
      completed_at: status === 'completed' ? now : null,
      updated_at: now,
    })
    .eq('organization_id', organizationId)
    .eq('id', projectId)
    .select(PROJECT_COLS)
    .single();

  if (error || !updated) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update project status.'));
  }

  if (oldStatus !== status) {
    const { error: historyError } = await supabase.from('project_status_history').insert({
      organization_id: organizationId,
      project_id: projectId,
      old_status: oldStatus,
      new_status: status,
      changed_by: userId,
      created_at: now,
    });
    if (historyError) {
      throw normalizeSupabaseError(historyError);
    }
  }

  return updated;
}

/** Synchronizes assigned founders in `project_members` for a project. */
export async function syncProjectMembers(
  organizationId: string,
  projectId: string,
  rawUserIds: string[],
): Promise<void> {
  const { user_ids: desiredIds } = validateInput(assignProjectMembersSchema, {
    user_ids: rawUserIds,
  });

  const { data: existingRows, error: fetchError } = await supabase
    .from('project_members')
    .select('id, user_id')
    .eq('organization_id', organizationId)
    .eq('project_id', projectId);

  if (fetchError) {
    throw normalizeSupabaseError(fetchError);
  }

  const existingByUser = new Map<string, string>();
  for (const row of existingRows ?? []) {
    existingByUser.set(row.user_id, row.id);
  }

  const desiredSet = new Set(desiredIds);
  const toDeleteIds = (existingRows ?? [])
    .filter((row) => !desiredSet.has(row.user_id))
    .map((row) => row.id);
  const toInsertUserIds = desiredIds.filter((uid) => !existingByUser.has(uid));

  const now = nowIso();
  const tasks: Array<PromiseLike<{ error: unknown }>> = [];

  if (toDeleteIds.length > 0) {
    tasks.push(
      supabase
        .from('project_members')
        .delete()
        .eq('organization_id', organizationId)
        .in('id', toDeleteIds),
    );
  }

  if (toInsertUserIds.length > 0) {
    tasks.push(
      supabase.from('project_members').insert(
        toInsertUserIds.map((uid) => ({
          organization_id: organizationId,
          project_id: projectId,
          user_id: uid,
          assigned_at: now,
        })),
      ),
    );
  }

  const results = await Promise.all(tasks);
  for (const res of results) {
    if (res.error) throw normalizeSupabaseError(res.error);
  }
}

/* ========================================================================== */
/* Deliverable Mutations & Private Attachments                                */
/* ========================================================================== */

export async function createDeliverable(
  organizationId: string,
  projectId: string,
  rawInput: CreateDeliverableInput,
  file?: File | null,
): Promise<ProjectDeliverableRow> {
  const input = validateInput(createDeliverableSchema, rawInput);
  const now = nowIso();

  let storagePath: string | null = null;
  if (file) {
    const uploaded = await uploadOrgFile({
      bucket: 'attachments',
      organizationId,
      folder: `deliverables/${projectId}`,
      file,
    });
    storagePath = uploaded.path;
  }

  const { data, error } = await supabase
    .from('project_deliverables')
    .insert({
      organization_id: organizationId,
      project_id: projectId,
      title: input.title,
      description: input.description ?? null,
      status: input.status,
      due_at: input.due_at ?? null,
      delivered_at: input.status === 'delivered' ? now : null,
      storage_path: storagePath,
      created_at: now,
    })
    .select(PROJECT_DELIVERABLE_COLS)
    .single();

  if (error || !data) {
    // Clean up orphaned storage object if DB insert failed.
    if (storagePath) {
      await deleteOrgFile('attachments', storagePath).catch(() => undefined);
    }
    throw normalizeSupabaseError(error ?? new Error('Unable to create deliverable.'));
  }

  return data;
}

export async function updateDeliverable(
  organizationId: string,
  deliverableId: string,
  rawInput: UpdateDeliverableInput,
): Promise<ProjectDeliverableRow> {
  const input = validateInput(updateDeliverableSchema, rawInput);
  const now = nowIso();

  const patch: Database['public']['Tables']['project_deliverables']['Update'] = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.due_at !== undefined) patch.due_at = input.due_at;
  if (input.status !== undefined) {
    patch.status = input.status;
    patch.delivered_at = input.status === 'delivered' ? now : null;
  }

  const { data, error } = await supabase
    .from('project_deliverables')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', deliverableId)
    .select(PROJECT_DELIVERABLE_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update deliverable.'));
  }

  return data;
}

export async function advanceDeliverableStatus(
  organizationId: string,
  deliverableId: string,
  nextStatus: ProjectDeliverableStatus,
): Promise<ProjectDeliverableRow> {
  const { status } = validateInput(advanceDeliverableStatusSchema, { status: nextStatus });
  const now = nowIso();

  const { data, error } = await supabase
    .from('project_deliverables')
    .update({
      status,
      delivered_at: status === 'delivered' ? now : null,
    })
    .eq('organization_id', organizationId)
    .eq('id', deliverableId)
    .select(PROJECT_DELIVERABLE_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update deliverable status.'));
  }

  return data;
}

export async function uploadDeliverableAttachment(
  organizationId: string,
  projectId: string,
  deliverableId: string,
  file: File,
  previousPath?: string | null,
): Promise<ProjectDeliverableRow> {
  const uploaded = await uploadOrgFile({
    bucket: 'attachments',
    organizationId,
    folder: `deliverables/${projectId}`,
    file,
  });

  const { data, error } = await supabase
    .from('project_deliverables')
    .update({ storage_path: uploaded.path })
    .eq('organization_id', organizationId)
    .eq('id', deliverableId)
    .select(PROJECT_DELIVERABLE_COLS)
    .single();

  if (error || !data) {
    await deleteOrgFile('attachments', uploaded.path).catch(() => undefined);
    throw normalizeSupabaseError(error ?? new Error('Unable to attach file to deliverable.'));
  }

  if (previousPath && previousPath !== uploaded.path) {
    await deleteOrgFile('attachments', previousPath).catch(() => undefined);
  }

  return data;
}

export async function getDeliverableDownloadUrl(storagePath: string): Promise<string> {
  return createSignedFileUrl('attachments', storagePath, 3600);
}

export async function deleteDeliverable(
  organizationId: string,
  deliverableId: string,
  storagePath?: string | null,
): Promise<void> {
  const { error } = await supabase
    .from('project_deliverables')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', deliverableId);

  if (error) {
    throw normalizeSupabaseError(error);
  }

  if (storagePath) {
    await deleteOrgFile('attachments', storagePath).catch(() => undefined);
  }
}

/* ========================================================================== */
/* Milestone Mutations                                                        */
/* ========================================================================== */

export async function createMilestone(
  organizationId: string,
  projectId: string,
  rawInput: CreateMilestoneInput,
): Promise<ProjectMilestoneRow> {
  const input = validateInput(createMilestoneSchema, rawInput);
  const now = nowIso();

  const { data, error } = await supabase
    .from('project_milestones')
    .insert({
      organization_id: organizationId,
      project_id: projectId,
      title: input.title,
      description: input.description ?? null,
      due_date: input.due_date ?? null,
      status: input.status,
      completed_at: input.status === 'completed' ? now : null,
    })
    .select(PROJECT_MILESTONE_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to create milestone.'));
  }

  return data;
}

export async function updateMilestone(
  organizationId: string,
  milestoneId: string,
  rawInput: UpdateMilestoneInput,
): Promise<ProjectMilestoneRow> {
  const input = validateInput(updateMilestoneSchema, rawInput);
  const now = nowIso();

  const patch: Database['public']['Tables']['project_milestones']['Update'] = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.due_date !== undefined) patch.due_date = input.due_date;
  if (input.status !== undefined) {
    patch.status = input.status;
    patch.completed_at = input.status === 'completed' ? now : null;
  }

  const { data, error } = await supabase
    .from('project_milestones')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', milestoneId)
    .select(PROJECT_MILESTONE_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update milestone.'));
  }

  return data;
}

export async function deleteMilestone(organizationId: string, milestoneId: string): Promise<void> {
  const { error } = await supabase
    .from('project_milestones')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', milestoneId);

  if (error) {
    throw normalizeSupabaseError(error);
  }
}

/* ========================================================================== */
/* Project Updates Mutations                                                  */
/* ========================================================================== */

export async function createProjectUpdate(
  organizationId: string,
  projectId: string,
  userId: string,
  rawInput: CreateProjectUpdateInput,
): Promise<ProjectUpdateRow> {
  const input = validateInput(createProjectUpdateSchema, rawInput);
  const now = nowIso();

  const { data, error } = await supabase
    .from('project_updates')
    .insert({
      organization_id: organizationId,
      project_id: projectId,
      content: input.content,
      created_by: userId,
      created_at: now,
    })
    .select(PROJECT_UPDATE_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to post project update.'));
  }

  return data;
}

export async function deleteProjectUpdate(organizationId: string, updateId: string): Promise<void> {
  const { error } = await supabase
    .from('project_updates')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', updateId);

  if (error) {
    throw normalizeSupabaseError(error);
  }
}
