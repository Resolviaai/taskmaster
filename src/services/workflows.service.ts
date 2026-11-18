import { AppError, normalizeSupabaseError, nowIso, validateInput } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  canPublishTemplateVersion,
  calculateRunProgress,
  createTemplateVersionSchema,
  createWorkflowStageSchema,
  createWorkflowStageTaskSchema,
  createWorkflowTemplateSchema,
  deriveStageStatusFromTasks,
  startWorkflowRunSchema,
  updateWorkflowRunStageStatusSchema,
  updateWorkflowRunStatusSchema,
  updateWorkflowRunTaskSchema,
  updateWorkflowStageSchema,
  updateWorkflowStageTaskSchema,
  updateWorkflowTemplateSchema,
  type CreateTemplateVersionInput,
  type CreateWorkflowStageInput,
  type CreateWorkflowStageTaskInput,
  type CreateWorkflowTemplateInput,
  type StartWorkflowRunInput,
  type UpdateWorkflowRunTaskInput,
  type UpdateWorkflowStageInput,
  type UpdateWorkflowStageTaskInput,
  type UpdateWorkflowTemplateInput,
  type WorkflowRunProgress,
  type WorkflowRunStatus,
  type WorkflowStepStatus,
} from '@/schemas/workflows.schema';
import type { Database, Json } from '@/types/database.types';

/* ========================================================================== */
/* Table Row & Domain View Types                                              */
/* ========================================================================== */

export type WorkflowTemplateRow = Database['public']['Tables']['workflow_templates']['Row'];
export type WorkflowTemplateVersionRow =
  Database['public']['Tables']['workflow_template_versions']['Row'];
export type WorkflowStageRow = Database['public']['Tables']['workflow_stages']['Row'];
export type WorkflowStageTaskRow = Database['public']['Tables']['workflow_stage_tasks']['Row'];

export type WorkflowRunRow = Database['public']['Tables']['workflow_runs']['Row'];
export type WorkflowRunStageRow = Database['public']['Tables']['workflow_run_stages']['Row'];
export type WorkflowRunTaskRow = Database['public']['Tables']['workflow_run_tasks']['Row'];
export type WorkflowRunEventRow = Database['public']['Tables']['workflow_run_events']['Row'];

export interface WorkflowStageWithTasks extends WorkflowStageRow {
  tasks: WorkflowStageTaskRow[];
}

export interface WorkflowVersionWithStructure extends WorkflowTemplateVersionRow {
  stages: WorkflowStageWithTasks[];
  stageCount: number;
  taskCount: number;
}

export interface WorkflowTemplateSummary extends WorkflowTemplateRow {
  versions: WorkflowTemplateVersionRow[];
  latestVersion: WorkflowTemplateVersionRow | null;
  latestPublishedVersion: WorkflowTemplateVersionRow | null;
  stageCount: number;
  taskCount: number;
  runCount: number;
}

export interface WorkflowTemplateDetail {
  template: WorkflowTemplateRow;
  versions: WorkflowVersionWithStructure[];
}

export interface PublishedTemplateVersionOption {
  templateId: string;
  templateName: string;
  templateCategory: string | null;
  versionId: string;
  versionNumber: number;
  versionDescription: string | null;
  publishedAt: string | null;
  stageCount: number;
  taskCount: number;
}

export interface WorkflowRunSummary extends WorkflowRunRow {
  templateName: string;
  versionNumber: number | null;
  stageCount: number;
  completedStageCount: number;
  progress: WorkflowRunProgress;
}

export interface WorkflowRunStageWithTasks extends WorkflowRunStageRow {
  tasks: WorkflowRunTaskRow[];
}

export interface WorkflowRunDetail {
  run: WorkflowRunRow;
  templateName: string;
  versionNumber: number | null;
  stages: WorkflowRunStageWithTasks[];
  events: WorkflowRunEventRow[];
  progress: WorkflowRunProgress;
}

/* ========================================================================== */
/* Explicit Column Lists (Zero SELECT *)                                      */
/* ========================================================================== */

const TEMPLATE_COLS =
  'id, organization_id, name, description, category, status, created_by, created_at, updated_at' as const;

const VERSION_COLS =
  'id, organization_id, template_id, version_number, description, is_published, published_at, created_by, created_at' as const;

const STAGE_COLS =
  'id, organization_id, template_version_id, name, description, sort_order, created_at' as const;

const STAGE_TASK_COLS =
  'id, organization_id, stage_id, title, description, default_priority, sort_order, created_at' as const;

const RUN_COLS =
  'id, organization_id, template_id, template_version_id, name, description, status, started_at, completed_at, created_by, created_at, updated_at' as const;

const RUN_STAGE_COLS =
  'id, organization_id, workflow_run_id, source_stage_id, name, description, sort_order, status, started_at, completed_at, created_at, updated_at' as const;

const RUN_TASK_COLS =
  'id, organization_id, workflow_run_id, workflow_run_stage_id, source_task_id, title, description, priority, status, sort_order, assigned_to, due_date, started_at, completed_at, created_at, updated_at' as const;

const RUN_EVENT_COLS =
  'id, organization_id, workflow_run_id, event_type, description, payload, created_by, created_at' as const;

/* ========================================================================== */
/* Internal Helpers                                                           */
/* ========================================================================== */

async function assertVersionEditable(
  organizationId: string,
  versionId: string,
): Promise<WorkflowTemplateVersionRow> {
  const { data, error } = await supabase
    .from('workflow_template_versions')
    .select(VERSION_COLS)
    .eq('organization_id', organizationId)
    .eq('id', versionId)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Template version not found.'));
  }

  if (data.is_published) {
    throw new AppError({
      code: 'CONFLICT',
      message:
        'Published template versions cannot be edited. Create a new draft version instead.',
      status: 409,
    });
  }

  return data;
}

async function appendRunEvent(params: {
  organizationId: string;
  runId: string;
  eventType: string;
  description: string;
  payload?: Json;
  userId: string;
}): Promise<void> {
  const { error } = await supabase.from('workflow_run_events').insert({
    organization_id: params.organizationId,
    workflow_run_id: params.runId,
    event_type: params.eventType,
    description: params.description,
    payload: params.payload ?? {},
    created_by: params.userId,
    created_at: nowIso(),
  });

  if (error) {
    throw normalizeSupabaseError(error);
  }
}

/* ========================================================================== */
/* TEMPLATE QUERIES (Blueprints)                                              */
/* ========================================================================== */

/**
 * Lists all workflow templates with batched version, stage, task, and run
 * counts (zero N+1 queries).
 */
export async function listWorkflowTemplates(
  organizationId: string,
): Promise<WorkflowTemplateSummary[]> {
  const { data: templates, error } = await supabase
    .from('workflow_templates')
    .select(TEMPLATE_COLS)
    .eq('organization_id', organizationId)
    .order('updated_at', { ascending: false })
    .limit(100);

  if (error) throw normalizeSupabaseError(error);
  const rows = templates ?? [];
  if (rows.length === 0) return [];

  const templateIds = rows.map((t) => t.id);

  const [versionsRes, runsRes] = await Promise.all([
    supabase
      .from('workflow_template_versions')
      .select(VERSION_COLS)
      .eq('organization_id', organizationId)
      .in('template_id', templateIds)
      .order('version_number', { ascending: false }),
    supabase
      .from('workflow_runs')
      .select('id, template_id')
      .eq('organization_id', organizationId)
      .in('template_id', templateIds),
  ]);

  if (versionsRes.error) throw normalizeSupabaseError(versionsRes.error);
  if (runsRes.error) throw normalizeSupabaseError(runsRes.error);

  const versions = versionsRes.data ?? [];
  const versionIds = versions.map((v) => v.id);

  const stagesRes =
    versionIds.length > 0
      ? await supabase
          .from('workflow_stages')
          .select('id, template_version_id')
          .eq('organization_id', organizationId)
          .in('template_version_id', versionIds)
      : { data: [] as Array<{ id: string; template_version_id: string }>, error: null };

  if (stagesRes.error) throw normalizeSupabaseError(stagesRes.error);
  const stages = stagesRes.data ?? [];
  const stageIds = stages.map((s) => s.id);

  const tasksRes =
    stageIds.length > 0
      ? await supabase
          .from('workflow_stage_tasks')
          .select('id, stage_id')
          .eq('organization_id', organizationId)
          .in('stage_id', stageIds)
      : { data: [] as Array<{ id: string; stage_id: string }>, error: null };

  if (tasksRes.error) throw normalizeSupabaseError(tasksRes.error);

  const versionsByTemplate = new Map<string, WorkflowTemplateVersionRow[]>();
  for (const v of versions) {
    const list = versionsByTemplate.get(v.template_id) ?? [];
    list.push(v);
    versionsByTemplate.set(v.template_id, list);
  }

  const stageIdsByVersion = new Map<string, string[]>();
  for (const s of stages) {
    const list = stageIdsByVersion.get(s.template_version_id) ?? [];
    list.push(s.id);
    stageIdsByVersion.set(s.template_version_id, list);
  }

  const taskCountByStage = new Map<string, number>();
  for (const t of tasksRes.data ?? []) {
    taskCountByStage.set(t.stage_id, (taskCountByStage.get(t.stage_id) ?? 0) + 1);
  }

  const runCountByTemplate = new Map<string, number>();
  for (const r of runsRes.data ?? []) {
    runCountByTemplate.set(r.template_id, (runCountByTemplate.get(r.template_id) ?? 0) + 1);
  }

  return rows.map((template) => {
    const tplVersions = versionsByTemplate.get(template.id) ?? [];
    const latestVersion = tplVersions[0] ?? null;
    const latestPublishedVersion = tplVersions.find((v) => v.is_published) ?? null;
    const primaryVersion = latestPublishedVersion ?? latestVersion;
    const primaryStageIds = primaryVersion
      ? (stageIdsByVersion.get(primaryVersion.id) ?? [])
      : [];
    const taskCount = primaryStageIds.reduce(
      (sum, sid) => sum + (taskCountByStage.get(sid) ?? 0),
      0,
    );

    return {
      ...template,
      versions: tplVersions,
      latestVersion,
      latestPublishedVersion,
      stageCount: primaryStageIds.length,
      taskCount,
      runCount: runCountByTemplate.get(template.id) ?? 0,
    };
  });
}

/**
 * Fetches all published template versions with stage/task counts for the
 * Start Run selector (batched, zero N+1).
 */
export async function listPublishedTemplateVersions(
  organizationId: string,
): Promise<PublishedTemplateVersionOption[]> {
  const { data: versions, error } = await supabase
    .from('workflow_template_versions')
    .select(VERSION_COLS)
    .eq('organization_id', organizationId)
    .eq('is_published', true)
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(200);

  if (error) throw normalizeSupabaseError(error);
  const pubVersions = versions ?? [];
  if (pubVersions.length === 0) return [];

  const templateIds = Array.from(new Set(pubVersions.map((v) => v.template_id)));
  const versionIds = pubVersions.map((v) => v.id);

  const [templatesRes, stagesRes] = await Promise.all([
    supabase
      .from('workflow_templates')
      .select('id, name, category, status')
      .eq('organization_id', organizationId)
      .in('id', templateIds),
    supabase
      .from('workflow_stages')
      .select('id, template_version_id')
      .eq('organization_id', organizationId)
      .in('template_version_id', versionIds),
  ]);

  if (templatesRes.error) throw normalizeSupabaseError(templatesRes.error);
  if (stagesRes.error) throw normalizeSupabaseError(stagesRes.error);

  const templateMap = new Map<string, { name: string; category: string | null; status: string }>();
  for (const t of templatesRes.data ?? []) {
    templateMap.set(t.id, { name: t.name, category: t.category, status: t.status });
  }

  const stages = stagesRes.data ?? [];
  const stageIds = stages.map((s) => s.id);
  const tasksRes =
    stageIds.length > 0
      ? await supabase
          .from('workflow_stage_tasks')
          .select('id, stage_id')
          .eq('organization_id', organizationId)
          .in('stage_id', stageIds)
      : { data: [] as Array<{ id: string; stage_id: string }>, error: null };

  if (tasksRes.error) throw normalizeSupabaseError(tasksRes.error);

  const stagesByVersion = new Map<string, string[]>();
  for (const s of stages) {
    const list = stagesByVersion.get(s.template_version_id) ?? [];
    list.push(s.id);
    stagesByVersion.set(s.template_version_id, list);
  }

  const tasksByStage = new Map<string, number>();
  for (const t of tasksRes.data ?? []) {
    tasksByStage.set(t.stage_id, (tasksByStage.get(t.stage_id) ?? 0) + 1);
  }

  const options: PublishedTemplateVersionOption[] = [];
  for (const v of pubVersions) {
    const tpl = templateMap.get(v.template_id);
    if (!tpl || tpl.status === 'archived') continue;
    const verStageIds = stagesByVersion.get(v.id) ?? [];
    const taskCount = verStageIds.reduce((sum, sid) => sum + (tasksByStage.get(sid) ?? 0), 0);

    options.push({
      templateId: v.template_id,
      templateName: tpl.name,
      templateCategory: tpl.category,
      versionId: v.id,
      versionNumber: v.version_number,
      versionDescription: v.description,
      publishedAt: v.published_at,
      stageCount: verStageIds.length,
      taskCount,
    });
  }

  return options.sort((a, b) => {
    const byName = a.templateName.localeCompare(b.templateName);
    if (byName !== 0) return byName;
    return b.versionNumber - a.versionNumber;
  });
}

/**
 * Fetches full template detail including all versions, stages, and stage tasks
 * in 3 flat batched queries (zero N+1).
 */
export async function getWorkflowTemplateDetail(
  organizationId: string,
  templateId: string,
): Promise<WorkflowTemplateDetail> {
  const [templateRes, versionsRes] = await Promise.all([
    supabase
      .from('workflow_templates')
      .select(TEMPLATE_COLS)
      .eq('organization_id', organizationId)
      .eq('id', templateId)
      .single(),
    supabase
      .from('workflow_template_versions')
      .select(VERSION_COLS)
      .eq('organization_id', organizationId)
      .eq('template_id', templateId)
      .order('version_number', { ascending: false }),
  ]);

  if (templateRes.error || !templateRes.data) {
    throw normalizeSupabaseError(templateRes.error ?? new Error('Workflow template not found.'));
  }
  if (versionsRes.error) throw normalizeSupabaseError(versionsRes.error);

  const versions = versionsRes.data ?? [];
  const versionIds = versions.map((v) => v.id);

  const stagesRes =
    versionIds.length > 0
      ? await supabase
          .from('workflow_stages')
          .select(STAGE_COLS)
          .eq('organization_id', organizationId)
          .in('template_version_id', versionIds)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true })
      : { data: [] as WorkflowStageRow[], error: null };

  if (stagesRes.error) throw normalizeSupabaseError(stagesRes.error);
  const stages = stagesRes.data ?? [];
  const stageIds = stages.map((s) => s.id);

  const tasksRes =
    stageIds.length > 0
      ? await supabase
          .from('workflow_stage_tasks')
          .select(STAGE_TASK_COLS)
          .eq('organization_id', organizationId)
          .in('stage_id', stageIds)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true })
      : { data: [] as WorkflowStageTaskRow[], error: null };

  if (tasksRes.error) throw normalizeSupabaseError(tasksRes.error);

  const tasksByStage = new Map<string, WorkflowStageTaskRow[]>();
  for (const task of tasksRes.data ?? []) {
    const list = tasksByStage.get(task.stage_id) ?? [];
    list.push(task);
    tasksByStage.set(task.stage_id, list);
  }

  const stagesByVersion = new Map<string, WorkflowStageWithTasks[]>();
  for (const stage of stages) {
    const list = stagesByVersion.get(stage.template_version_id) ?? [];
    list.push({
      ...stage,
      tasks: tasksByStage.get(stage.id) ?? [],
    });
    stagesByVersion.set(stage.template_version_id, list);
  }

  const structuredVersions: WorkflowVersionWithStructure[] = versions.map((version) => {
    const verStages = stagesByVersion.get(version.id) ?? [];
    const taskCount = verStages.reduce((sum, st) => sum + st.tasks.length, 0);
    return {
      ...version,
      stages: verStages,
      stageCount: verStages.length,
      taskCount,
    };
  });

  return {
    template: templateRes.data,
    versions: structuredVersions,
  };
}

/* ========================================================================== */
/* TEMPLATE MUTATIONS                                                         */
/* ========================================================================== */

/** Creates a workflow template plus its initial draft v1 version. */
export async function createWorkflowTemplate(
  organizationId: string,
  userId: string,
  rawInput: CreateWorkflowTemplateInput,
): Promise<{ template: WorkflowTemplateRow; version: WorkflowTemplateVersionRow }> {
  const input = validateInput(createWorkflowTemplateSchema, rawInput);
  const now = nowIso();

  const { data: template, error } = await supabase
    .from('workflow_templates')
    .insert({
      organization_id: organizationId,
      name: input.name,
      description: input.description ?? null,
      category: input.category ?? null,
      status: input.status,
      created_by: userId,
      created_at: now,
      updated_at: now,
    })
    .select(TEMPLATE_COLS)
    .single();

  if (error || !template) {
    throw normalizeSupabaseError(error ?? new Error('Unable to create workflow template.'));
  }

  const { data: version, error: versionError } = await supabase
    .from('workflow_template_versions')
    .insert({
      organization_id: organizationId,
      template_id: template.id,
      version_number: 1,
      description: 'Initial draft version',
      is_published: false,
      published_at: null,
      created_by: userId,
      created_at: now,
    })
    .select(VERSION_COLS)
    .single();

  if (versionError || !version) {
    throw normalizeSupabaseError(versionError ?? new Error('Unable to create template version v1.'));
  }

  return { template, version };
}

export async function updateWorkflowTemplate(
  organizationId: string,
  templateId: string,
  rawInput: UpdateWorkflowTemplateInput,
): Promise<WorkflowTemplateRow> {
  const input = validateInput(updateWorkflowTemplateSchema, rawInput);
  const patch: Database['public']['Tables']['workflow_templates']['Update'] = {
    updated_at: nowIso(),
  };

  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.category !== undefined) patch.category = input.category;
  if (input.status !== undefined) patch.status = input.status;

  const { data, error } = await supabase
    .from('workflow_templates')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', templateId)
    .select(TEMPLATE_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update workflow template.'));
  }

  return data;
}

/**
 * Creates version `N+1` as a draft. If `clone_from_version_id` is supplied,
 * deep-copies stages and stage tasks cleanly without modifying prior versions.
 */
export async function createTemplateVersion(
  organizationId: string,
  templateId: string,
  userId: string,
  rawInput: CreateTemplateVersionInput,
): Promise<WorkflowTemplateVersionRow> {
  const input = validateInput(createTemplateVersionSchema, rawInput);
  const now = nowIso();

  const { data: existingVersions, error: verErr } = await supabase
    .from('workflow_template_versions')
    .select('id, version_number')
    .eq('organization_id', organizationId)
    .eq('template_id', templateId)
    .order('version_number', { ascending: false });

  if (verErr) throw normalizeSupabaseError(verErr);

  const nextVersionNumber = ((existingVersions ?? [])[0]?.version_number ?? 0) + 1;

  const { data: newVersion, error: createErr } = await supabase
    .from('workflow_template_versions')
    .insert({
      organization_id: organizationId,
      template_id: templateId,
      version_number: nextVersionNumber,
      description: input.description ?? null,
      is_published: false,
      published_at: null,
      created_by: userId,
      created_at: now,
    })
    .select(VERSION_COLS)
    .single();

  if (createErr || !newVersion) {
    throw normalizeSupabaseError(createErr ?? new Error('Unable to create new draft version.'));
  }

  if (input.clone_from_version_id) {
    const { data: sourceStages, error: stagesErr } = await supabase
      .from('workflow_stages')
      .select(STAGE_COLS)
      .eq('organization_id', organizationId)
      .eq('template_version_id', input.clone_from_version_id)
      .order('sort_order', { ascending: true });

    if (stagesErr) throw normalizeSupabaseError(stagesErr);

    const stagesToClone = sourceStages ?? [];
    if (stagesToClone.length > 0) {
      const sourceStageIds = stagesToClone.map((s) => s.id);
      const { data: sourceTasks, error: tasksErr } = await supabase
        .from('workflow_stage_tasks')
        .select(STAGE_TASK_COLS)
        .eq('organization_id', organizationId)
        .in('stage_id', sourceStageIds)
        .order('sort_order', { ascending: true });

      if (tasksErr) throw normalizeSupabaseError(tasksErr);

      const { data: clonedStages, error: insertStagesErr } = await supabase
        .from('workflow_stages')
        .insert(
          stagesToClone.map((stage, idx) => ({
            organization_id: organizationId,
            template_version_id: newVersion.id,
            name: stage.name,
            description: stage.description,
            sort_order: idx,
            created_at: now,
          })),
        )
        .select(STAGE_COLS);

      if (insertStagesErr || !clonedStages) {
        throw normalizeSupabaseError(insertStagesErr ?? new Error('Unable to clone stages.'));
      }

      // Map source stage IDs to cloned stage IDs by positional sort_order.
      const sortedCloned = [...clonedStages].sort((a, b) => a.sort_order - b.sort_order);
      const stageIdMap = new Map<string, string>();
      stagesToClone.forEach((orig, idx) => {
        const target = sortedCloned[idx];
        if (target) stageIdMap.set(orig.id, target.id);
      });

      const taskInserts = (sourceTasks ?? [])
        .map((task) => {
          const newStageId = stageIdMap.get(task.stage_id);
          if (!newStageId) return null;
          return {
            organization_id: organizationId,
            stage_id: newStageId,
            title: task.title,
            description: task.description,
            default_priority: task.default_priority,
            sort_order: task.sort_order,
            created_at: now,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);

      if (taskInserts.length > 0) {
        const { error: insertTasksErr } = await supabase
          .from('workflow_stage_tasks')
          .insert(taskInserts);
        if (insertTasksErr) throw normalizeSupabaseError(insertTasksErr);
      }
    }
  }

  // Touch parent template updated_at
  await supabase
    .from('workflow_templates')
    .update({ updated_at: now })
    .eq('organization_id', organizationId)
    .eq('id', templateId);

  return newVersion;
}

/**
 * Publishes a draft template version (`is_published = true`, `published_at = now`)
 * and transitions the parent template's status to `'active'`.
 */
export async function publishTemplateVersion(
  organizationId: string,
  templateId: string,
  versionId: string,
): Promise<WorkflowTemplateVersionRow> {
  await assertVersionEditable(organizationId, versionId);

  const { data: stages, error: stagesErr } = await supabase
    .from('workflow_stages')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('template_version_id', versionId);

  if (stagesErr) throw normalizeSupabaseError(stagesErr);

  const stageIds = (stages ?? []).map((s) => s.id);
  const { data: tasks, error: tasksErr } =
    stageIds.length > 0
      ? await supabase
          .from('workflow_stage_tasks')
          .select('id')
          .eq('organization_id', organizationId)
          .in('stage_id', stageIds)
      : { data: [] as Array<{ id: string }>, error: null };

  if (tasksErr) throw normalizeSupabaseError(tasksErr);

  const readiness = canPublishTemplateVersion(stageIds.length, (tasks ?? []).length);
  if (!readiness.ok) {
    throw new AppError({
      code: 'VALIDATION',
      message: readiness.reason ?? 'Template version is not ready to publish.',
      status: 400,
    });
  }

  const now = nowIso();

  const [versionRes, templateRes] = await Promise.all([
    supabase
      .from('workflow_template_versions')
      .update({
        is_published: true,
        published_at: now,
      })
      .eq('organization_id', organizationId)
      .eq('id', versionId)
      .select(VERSION_COLS)
      .single(),
    supabase
      .from('workflow_templates')
      .update({
        status: 'active',
        updated_at: now,
      })
      .eq('organization_id', organizationId)
      .eq('id', templateId),
  ]);

  if (versionRes.error || !versionRes.data) {
    throw normalizeSupabaseError(versionRes.error ?? new Error('Unable to publish version.'));
  }
  if (templateRes.error) {
    throw normalizeSupabaseError(templateRes.error);
  }

  return versionRes.data;
}

export async function createWorkflowStage(
  organizationId: string,
  templateVersionId: string,
  rawInput: CreateWorkflowStageInput,
): Promise<WorkflowStageRow> {
  await assertVersionEditable(organizationId, templateVersionId);
  const input = validateInput(createWorkflowStageSchema, rawInput);

  const { data, error } = await supabase
    .from('workflow_stages')
    .insert({
      organization_id: organizationId,
      template_version_id: templateVersionId,
      name: input.name,
      description: input.description ?? null,
      sort_order: input.sort_order,
      created_at: nowIso(),
    })
    .select(STAGE_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to add workflow stage.'));
  }

  return data;
}

export async function updateWorkflowStage(
  organizationId: string,
  templateVersionId: string,
  stageId: string,
  rawInput: UpdateWorkflowStageInput,
): Promise<WorkflowStageRow> {
  await assertVersionEditable(organizationId, templateVersionId);
  const input = validateInput(updateWorkflowStageSchema, rawInput);

  const patch: Database['public']['Tables']['workflow_stages']['Update'] = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.sort_order !== undefined) patch.sort_order = input.sort_order;

  const { data, error } = await supabase
    .from('workflow_stages')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', stageId)
    .select(STAGE_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update workflow stage.'));
  }

  return data;
}

export async function deleteWorkflowStage(
  organizationId: string,
  templateVersionId: string,
  stageId: string,
): Promise<void> {
  await assertVersionEditable(organizationId, templateVersionId);

  // Delete child stage tasks first to satisfy composite FK cleanly.
  const { error: tasksErr } = await supabase
    .from('workflow_stage_tasks')
    .delete()
    .eq('organization_id', organizationId)
    .eq('stage_id', stageId);

  if (tasksErr) throw normalizeSupabaseError(tasksErr);

  const { error } = await supabase
    .from('workflow_stages')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', stageId);

  if (error) throw normalizeSupabaseError(error);
}

export async function swapWorkflowStageOrder(
  organizationId: string,
  templateVersionId: string,
  stageA: { id: string; sort_order: number },
  stageB: { id: string; sort_order: number },
): Promise<void> {
  await assertVersionEditable(organizationId, templateVersionId);

  const [resA, resB] = await Promise.all([
    supabase
      .from('workflow_stages')
      .update({ sort_order: stageB.sort_order })
      .eq('organization_id', organizationId)
      .eq('id', stageA.id),
    supabase
      .from('workflow_stages')
      .update({ sort_order: stageA.sort_order })
      .eq('organization_id', organizationId)
      .eq('id', stageB.id),
  ]);

  if (resA.error) throw normalizeSupabaseError(resA.error);
  if (resB.error) throw normalizeSupabaseError(resB.error);
}

export async function createWorkflowStageTask(
  organizationId: string,
  templateVersionId: string,
  stageId: string,
  rawInput: CreateWorkflowStageTaskInput,
): Promise<WorkflowStageTaskRow> {
  await assertVersionEditable(organizationId, templateVersionId);
  const input = validateInput(createWorkflowStageTaskSchema, rawInput);

  const { data, error } = await supabase
    .from('workflow_stage_tasks')
    .insert({
      organization_id: organizationId,
      stage_id: stageId,
      title: input.title,
      description: input.description ?? null,
      default_priority: input.default_priority,
      sort_order: input.sort_order,
      created_at: nowIso(),
    })
    .select(STAGE_TASK_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to add stage task.'));
  }

  return data;
}

export async function updateWorkflowStageTask(
  organizationId: string,
  templateVersionId: string,
  taskId: string,
  rawInput: UpdateWorkflowStageTaskInput,
): Promise<WorkflowStageTaskRow> {
  await assertVersionEditable(organizationId, templateVersionId);
  const input = validateInput(updateWorkflowStageTaskSchema, rawInput);

  const patch: Database['public']['Tables']['workflow_stage_tasks']['Update'] = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.default_priority !== undefined) patch.default_priority = input.default_priority;
  if (input.sort_order !== undefined) patch.sort_order = input.sort_order;

  const { data, error } = await supabase
    .from('workflow_stage_tasks')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', taskId)
    .select(STAGE_TASK_COLS)
    .single();

  if (error || !data) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update stage task.'));
  }

  return data;
}

export async function deleteWorkflowStageTask(
  organizationId: string,
  templateVersionId: string,
  taskId: string,
): Promise<void> {
  await assertVersionEditable(organizationId, templateVersionId);

  const { error } = await supabase
    .from('workflow_stage_tasks')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', taskId);

  if (error) throw normalizeSupabaseError(error);
}

/* ========================================================================== */
/* RUN QUERIES (Live Executions — Strictly Separate from Templates & Tasks)   */
/* ========================================================================== */

/**
 * Lists workflow runs with batched template names, version numbers, stage
 * counts, and task progress (zero N+1 queries).
 */
export async function listWorkflowRuns(organizationId: string): Promise<WorkflowRunSummary[]> {
  const { data: runs, error } = await supabase
    .from('workflow_runs')
    .select(RUN_COLS)
    .eq('organization_id', organizationId)
    .order('updated_at', { ascending: false })
    .limit(100);

  if (error) throw normalizeSupabaseError(error);
  const rows = runs ?? [];
  if (rows.length === 0) return [];

  const runIds = rows.map((r) => r.id);
  const templateIds = Array.from(new Set(rows.map((r) => r.template_id)));
  const versionIds = Array.from(new Set(rows.map((r) => r.template_version_id)));

  const [templatesRes, versionsRes, stagesRes, tasksRes] = await Promise.all([
    supabase
      .from('workflow_templates')
      .select('id, name')
      .eq('organization_id', organizationId)
      .in('id', templateIds),
    supabase
      .from('workflow_template_versions')
      .select('id, version_number')
      .eq('organization_id', organizationId)
      .in('id', versionIds),
    supabase
      .from('workflow_run_stages')
      .select('id, workflow_run_id, status')
      .eq('organization_id', organizationId)
      .in('workflow_run_id', runIds),
    supabase
      .from('workflow_run_tasks')
      .select('id, workflow_run_id, status')
      .eq('organization_id', organizationId)
      .in('workflow_run_id', runIds),
  ]);

  if (templatesRes.error) throw normalizeSupabaseError(templatesRes.error);
  if (versionsRes.error) throw normalizeSupabaseError(versionsRes.error);
  if (stagesRes.error) throw normalizeSupabaseError(stagesRes.error);
  if (tasksRes.error) throw normalizeSupabaseError(tasksRes.error);

  const templateNameById = new Map<string, string>();
  for (const t of templatesRes.data ?? []) {
    templateNameById.set(t.id, t.name);
  }

  const versionNumById = new Map<string, number>();
  for (const v of versionsRes.data ?? []) {
    versionNumById.set(v.id, v.version_number);
  }

  const stageStatsByRun = new Map<string, { total: number; completed: number }>();
  for (const s of stagesRes.data ?? []) {
    const entry = stageStatsByRun.get(s.workflow_run_id) ?? { total: 0, completed: 0 };
    entry.total += 1;
    if (s.status === 'completed' || s.status === 'skipped') entry.completed += 1;
    stageStatsByRun.set(s.workflow_run_id, entry);
  }

  const tasksByRun = new Map<string, Array<{ status: string }>>();
  for (const t of tasksRes.data ?? []) {
    const list = tasksByRun.get(t.workflow_run_id) ?? [];
    list.push({ status: t.status });
    tasksByRun.set(t.workflow_run_id, list);
  }

  return rows.map((run) => {
    const stageStats = stageStatsByRun.get(run.id) ?? { total: 0, completed: 0 };
    return {
      ...run,
      templateName: templateNameById.get(run.template_id) ?? 'Workflow template',
      versionNumber: versionNumById.get(run.template_version_id) ?? null,
      stageCount: stageStats.total,
      completedStageCount: stageStats.completed,
      progress: calculateRunProgress(tasksByRun.get(run.id) ?? []),
    };
  });
}

/**
 * Fetches full execution detail for a single workflow run: run row, source
 * template/version labels, ordered stages + tasks, and chronological events.
 */
export async function getWorkflowRunDetail(
  organizationId: string,
  runId: string,
): Promise<WorkflowRunDetail> {
  const { data: run, error } = await supabase
    .from('workflow_runs')
    .select(RUN_COLS)
    .eq('organization_id', organizationId)
    .eq('id', runId)
    .single();

  if (error || !run) {
    throw normalizeSupabaseError(error ?? new Error('Workflow run not found.'));
  }

  const [templateRes, versionRes, stagesRes, tasksRes, eventsRes] = await Promise.all([
    supabase
      .from('workflow_templates')
      .select('id, name')
      .eq('organization_id', organizationId)
      .eq('id', run.template_id)
      .maybeSingle(),
    supabase
      .from('workflow_template_versions')
      .select('id, version_number')
      .eq('organization_id', organizationId)
      .eq('id', run.template_version_id)
      .maybeSingle(),
    supabase
      .from('workflow_run_stages')
      .select(RUN_STAGE_COLS)
      .eq('organization_id', organizationId)
      .eq('workflow_run_id', runId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('workflow_run_tasks')
      .select(RUN_TASK_COLS)
      .eq('organization_id', organizationId)
      .eq('workflow_run_id', runId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('workflow_run_events')
      .select(RUN_EVENT_COLS)
      .eq('organization_id', organizationId)
      .eq('workflow_run_id', runId)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (templateRes.error) throw normalizeSupabaseError(templateRes.error);
  if (versionRes.error) throw normalizeSupabaseError(versionRes.error);
  if (stagesRes.error) throw normalizeSupabaseError(stagesRes.error);
  if (tasksRes.error) throw normalizeSupabaseError(tasksRes.error);
  if (eventsRes.error) throw normalizeSupabaseError(eventsRes.error);

  const allTasks = tasksRes.data ?? [];
  const tasksByStageId = new Map<string, WorkflowRunTaskRow[]>();
  for (const t of allTasks) {
    const list = tasksByStageId.get(t.workflow_run_stage_id) ?? [];
    list.push(t);
    tasksByStageId.set(t.workflow_run_stage_id, list);
  }

  const stagesWithTasks: WorkflowRunStageWithTasks[] = (stagesRes.data ?? []).map((stage) => ({
    ...stage,
    tasks: tasksByStageId.get(stage.id) ?? [],
  }));

  return {
    run,
    templateName: templateRes.data?.name ?? 'Workflow template',
    versionNumber: versionRes.data?.version_number ?? null,
    stages: stagesWithTasks,
    events: eventsRes.data ?? [],
    progress: calculateRunProgress(allTasks),
  };
}

/* ========================================================================== */
/* RUN MUTATIONS (Snapshots + Immutable Events — Never Mutates Templates)     */
/* ========================================================================== */

/**
 * Starts a new workflow run from a PUBLISHED template version.
 * Snapshots `workflow_stages` -> `workflow_run_stages` and
 * `workflow_stage_tasks` -> `workflow_run_tasks` (never `public.tasks`),
 * and appends a `run_started` event to `workflow_run_events`.
 */
export async function startWorkflowRun(
  organizationId: string,
  userId: string,
  rawInput: StartWorkflowRunInput,
): Promise<WorkflowRunRow> {
  const input = validateInput(startWorkflowRunSchema, rawInput);
  const now = nowIso();

  // 1. Verify template version is published & belongs to template/org.
  const { data: version, error: versionErr } = await supabase
    .from('workflow_template_versions')
    .select(VERSION_COLS)
    .eq('organization_id', organizationId)
    .eq('id', input.template_version_id)
    .eq('template_id', input.template_id)
    .single();

  if (versionErr || !version) {
    throw normalizeSupabaseError(versionErr ?? new Error('Selected template version not found.'));
  }

  if (!version.is_published) {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Only published template versions can launch a workflow run.',
      status: 400,
    });
  }

  // 2. Read immutable snapshot blueprint (stages + stage tasks).
  const { data: sourceStages, error: stagesErr } = await supabase
    .from('workflow_stages')
    .select(STAGE_COLS)
    .eq('organization_id', organizationId)
    .eq('template_version_id', version.id)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (stagesErr) throw normalizeSupabaseError(stagesErr);
  const blueprintStages = sourceStages ?? [];

  const sourceStageIds = blueprintStages.map((s) => s.id);
  const { data: sourceTasks, error: tasksErr } =
    sourceStageIds.length > 0
      ? await supabase
          .from('workflow_stage_tasks')
          .select(STAGE_TASK_COLS)
          .eq('organization_id', organizationId)
          .in('stage_id', sourceStageIds)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true })
      : { data: [] as WorkflowStageTaskRow[], error: null };

  if (tasksErr) throw normalizeSupabaseError(tasksErr);
  const blueprintTasks = sourceTasks ?? [];

  // 3. Insert workflow_runs record.
  const { data: run, error: runErr } = await supabase
    .from('workflow_runs')
    .insert({
      organization_id: organizationId,
      template_id: input.template_id,
      template_version_id: input.template_version_id,
      name: input.name,
      description: input.description ?? null,
      status: 'active',
      started_at: now,
      completed_at: null,
      created_by: userId,
      created_at: now,
      updated_at: now,
    })
    .select(RUN_COLS)
    .single();

  if (runErr || !run) {
    throw normalizeSupabaseError(runErr ?? new Error('Unable to start workflow run.'));
  }

  // 4. Snapshot stages into workflow_run_stages.
  if (blueprintStages.length > 0) {
    const { data: runStages, error: runStagesErr } = await supabase
      .from('workflow_run_stages')
      .insert(
        blueprintStages.map((stage, idx) => ({
          organization_id: organizationId,
          workflow_run_id: run.id,
          source_stage_id: stage.id,
          name: stage.name,
          description: stage.description,
          sort_order: idx,
          status: idx === 0 ? 'in_progress' : 'pending',
          started_at: idx === 0 ? now : null,
          completed_at: null,
          created_at: now,
          updated_at: now,
        })),
      )
      .select(RUN_STAGE_COLS);

    if (runStagesErr || !runStages) {
      throw normalizeSupabaseError(runStagesErr ?? new Error('Unable to snapshot workflow stages.'));
    }

    const runStageIdBySource = new Map<string, string>();
    for (const rs of runStages) {
      if (rs.source_stage_id) {
        runStageIdBySource.set(rs.source_stage_id, rs.id);
      }
    }

    // 5. Snapshot tasks into workflow_run_tasks (strictly workflow-local, NEVER public.tasks).
    const runTaskInserts = blueprintTasks
      .map((task) => {
        const runStageId = runStageIdBySource.get(task.stage_id);
        if (!runStageId) return null;
        return {
          organization_id: organizationId,
          workflow_run_id: run.id,
          workflow_run_stage_id: runStageId,
          source_task_id: task.id,
          title: task.title,
          description: task.description,
          priority: task.default_priority,
          status: 'pending',
          sort_order: task.sort_order,
          assigned_to: null,
          due_date: null,
          started_at: null,
          completed_at: null,
          created_at: now,
          updated_at: now,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    if (runTaskInserts.length > 0) {
      const { error: runTasksErr } = await supabase
        .from('workflow_run_tasks')
        .insert(runTaskInserts);
      if (runTasksErr) throw normalizeSupabaseError(runTasksErr);
    }
  }

  // 6. Log run_started event.
  await appendRunEvent({
    organizationId,
    runId: run.id,
    eventType: 'run_started',
    description: `Started run "${run.name}" from template v${version.version_number} (${blueprintStages.length} stages, ${blueprintTasks.length} tasks).`,
    payload: {
      template_id: input.template_id,
      template_version_id: version.id,
      version_number: version.version_number,
      stage_count: blueprintStages.length,
      task_count: blueprintTasks.length,
    },
    userId,
  });

  return run;
}

/** Updates a run's lifecycle status and appends an immutable `workflow_run_events` entry. */
export async function updateWorkflowRunStatus(
  organizationId: string,
  runId: string,
  userId: string,
  oldStatus: WorkflowRunStatus,
  rawStatus: WorkflowRunStatus,
): Promise<WorkflowRunRow> {
  const { status } = validateInput(updateWorkflowRunStatusSchema, { status: rawStatus });
  const now = nowIso();

  const patch: Database['public']['Tables']['workflow_runs']['Update'] = {
    status,
    updated_at: now,
    completed_at: status === 'completed' ? now : null,
  };
  if (status === 'active' && oldStatus === 'draft') {
    patch.started_at = now;
  }

  const { data: updated, error } = await supabase
    .from('workflow_runs')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', runId)
    .select(RUN_COLS)
    .single();

  if (error || !updated) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update run status.'));
  }

  if (oldStatus !== status) {
    const eventType =
      status === 'paused'
        ? 'run_paused'
        : status === 'active' && oldStatus === 'paused'
          ? 'run_resumed'
          : status === 'completed'
            ? 'run_completed'
            : status === 'cancelled'
              ? 'run_cancelled'
              : 'run_status_changed';

    await appendRunEvent({
      organizationId,
      runId,
      eventType,
      description: `Run status changed from ${oldStatus.replace('_', ' ')} to ${status.replace('_', ' ')}.`,
      payload: { old_status: oldStatus, new_status: status },
      userId,
    });
  }

  return updated;
}

/** Manually updates a run stage status and appends a `workflow_run_events` entry. */
export async function updateWorkflowRunStageStatus(
  organizationId: string,
  runId: string,
  stageId: string,
  userId: string,
  stageName: string,
  oldStatus: WorkflowStepStatus,
  rawStatus: WorkflowStepStatus,
): Promise<WorkflowRunStageRow> {
  const { status } = validateInput(updateWorkflowRunStageStatusSchema, { status: rawStatus });
  const now = nowIso();

  const patch: Database['public']['Tables']['workflow_run_stages']['Update'] = {
    status,
    updated_at: now,
  };
  if (status === 'in_progress') patch.started_at = now;
  if (status === 'completed' || status === 'skipped') {
    patch.completed_at = now;
  } else {
    patch.completed_at = null;
  }

  const { data: updated, error } = await supabase
    .from('workflow_run_stages')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', stageId)
    .select(RUN_STAGE_COLS)
    .single();

  if (error || !updated) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update stage status.'));
  }

  await supabase
    .from('workflow_runs')
    .update({ updated_at: now })
    .eq('organization_id', organizationId)
    .eq('id', runId);

  if (oldStatus !== status) {
    await appendRunEvent({
      organizationId,
      runId,
      eventType: status === 'completed' ? 'stage_completed' : 'stage_status_changed',
      description: `Stage "${stageName}" moved to ${status.replace('_', ' ')}.`,
      payload: { stage_id: stageId, stage_name: stageName, old_status: oldStatus, new_status: status },
      userId,
    });
  }

  return updated;
}

/**
 * Updates a workflow run task (status, assignee, due date, or priority),
 * appends an audit event to `workflow_run_events`, and reconciles parent stage
 * status automatically when task status changes.
 */
export async function updateWorkflowRunTask(
  organizationId: string,
  runId: string,
  taskId: string,
  userId: string,
  currentTask: WorkflowRunTaskRow,
  rawInput: UpdateWorkflowRunTaskInput,
  stageContext?: { id: string; name: string; status: string },
): Promise<WorkflowRunTaskRow> {
  const input = validateInput(updateWorkflowRunTaskSchema, rawInput);
  const now = nowIso();

  const patch: Database['public']['Tables']['workflow_run_tasks']['Update'] = {
    updated_at: now,
  };

  if (input.priority !== undefined) patch.priority = input.priority;
  if (input.assigned_to !== undefined) patch.assigned_to = input.assigned_to;
  if (input.due_date !== undefined) patch.due_date = input.due_date;

  const statusChanged = input.status !== undefined && input.status !== currentTask.status;
  if (input.status !== undefined) {
    patch.status = input.status;
    if (input.status === 'in_progress' && !currentTask.started_at) {
      patch.started_at = now;
    }
    if (input.status === 'completed' || input.status === 'skipped') {
      patch.completed_at = now;
    } else {
      patch.completed_at = null;
    }
  }

  const { data: updated, error } = await supabase
    .from('workflow_run_tasks')
    .update(patch)
    .eq('organization_id', organizationId)
    .eq('id', taskId)
    .select(RUN_TASK_COLS)
    .single();

  if (error || !updated) {
    throw normalizeSupabaseError(error ?? new Error('Unable to update run task.'));
  }

  // Touch parent run's updated_at
  await supabase
    .from('workflow_runs')
    .update({ updated_at: now })
    .eq('organization_id', organizationId)
    .eq('id', runId);

  // Append event(s) for audit trail
  if (statusChanged && input.status) {
    await appendRunEvent({
      organizationId,
      runId,
      eventType: input.status === 'completed' ? 'task_completed' : 'task_status_changed',
      description: `Task "${currentTask.title}" marked ${input.status.replace('_', ' ')}.`,
      payload: {
        task_id: taskId,
        task_title: currentTask.title,
        old_status: currentTask.status,
        new_status: input.status,
      },
      userId,
    });

    // Recompute parent stage status from sibling tasks so stage status stays accurate.
    if (stageContext) {
      const { data: stageTasks, error: siblingsErr } = await supabase
        .from('workflow_run_tasks')
        .select('status')
        .eq('organization_id', organizationId)
        .eq('workflow_run_stage_id', stageContext.id);

      if (!siblingsErr && stageTasks) {
        const derived = deriveStageStatusFromTasks(stageTasks);
        if (derived !== stageContext.status) {
          await supabase
            .from('workflow_run_stages')
            .update({
              status: derived,
              started_at: derived === 'in_progress' ? now : undefined,
              completed_at: derived === 'completed' || derived === 'skipped' ? now : null,
              updated_at: now,
            })
            .eq('organization_id', organizationId)
            .eq('id', stageContext.id);

          await appendRunEvent({
            organizationId,
            runId,
            eventType: derived === 'completed' ? 'stage_completed' : 'stage_status_changed',
            description: `Stage "${stageContext.name}" automatically moved to ${derived.replace('_', ' ')}.`,
            payload: {
              stage_id: stageContext.id,
              stage_name: stageContext.name,
              old_status: stageContext.status,
              new_status: derived,
            },
            userId,
          });
        }
      }
    }
  } else if (input.assigned_to !== undefined && input.assigned_to !== currentTask.assigned_to) {
    await appendRunEvent({
      organizationId,
      runId,
      eventType: 'task_assigned',
      description: input.assigned_to
        ? `Reassigned task "${currentTask.title}".`
        : `Cleared assignee on task "${currentTask.title}".`,
      payload: {
        task_id: taskId,
        task_title: currentTask.title,
        assigned_to: input.assigned_to,
      },
      userId,
    });
  } else if (input.due_date !== undefined && input.due_date !== currentTask.due_date) {
    await appendRunEvent({
      organizationId,
      runId,
      eventType: 'task_due_date_updated',
      description: input.due_date
        ? `Updated due date on "${currentTask.title}".`
        : `Cleared due date on "${currentTask.title}".`,
      payload: {
        task_id: taskId,
        task_title: currentTask.title,
        due_date: input.due_date,
      },
      userId,
    });
  }

  return updated;
}
