import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import {
  captureTasksCaches,
  insertTaskActivity,
  logTaskError,
  orgWallToIso,
  patchTaskInCaches,
  prependTaskToOpenCache,
  readCachedTaskStatus,
  removeTaskFromCaches,
  restoreTasksCaches,
  tempRowId,
  taskKeys,
  type TaskActivityDraft,
  type TaskRow,
} from './use-tasks-shared';

/**
 * Task-detail data layer (docs/design/pages/tasks.md §4 TaskDetail):
 * - Task row + subtasks + dependencies (read-only in v1) queries.
 * - Mutations: explicit Save (dirty-state pattern — PATTERN DECISION),
 *   checkbox/status completion toggles (immediate + optimistic), soft delete,
 *   quick add and subtask creation.
 *
 * Every mutation is optimistic across ALL task caches (open list, completed
 * list, detail, subtasks) with rollback on error, appends the matching
 * `task_activity` event best-effort, and invalidates the tasks + dashboard
 * prefixes on settle so counts re-evaluate from fresh server truth.
 */

/* ------------------------------------------------------------------ */
/* Queries                                                              */
/* ------------------------------------------------------------------ */

/**
 * The selected task row. `null` data (with success) means the task is gone
 * (soft-deleted elsewhere) — the UI renders a "not found" state, never an
 * error. The list row passed as fallback keeps the panel instant while this
 * fresh read resolves.
 */
export function useTaskDetail(organizationId: string | undefined, taskId: string | undefined) {
  return useQuery<TaskRow | null, Error>({
    queryKey: taskKeys.detail(organizationId ?? 'unknown', taskId ?? 'unknown'),
    enabled: organizationId !== undefined && taskId !== undefined,
    queryFn: async () => {
      if (!organizationId || !taskId) throw new Error('Task is not selected yet.');
      try {
        const { data, error } = await supabase
          .from('tasks')
          .select('*')
          .eq('id', taskId)
          .eq('organization_id', organizationId)
          .is('deleted_at', null)
          .maybeSingle();
        if (error) throw error;
        return (data as TaskRow | null) ?? null;
      } catch (cause) {
        throw logTaskError('task-detail', cause);
      }
    },
  });
}

/** Subtasks = tasks whose parent_task_id points at the detail task. */
export function useTaskSubtasks(organizationId: string | undefined, taskId: string | undefined) {
  return useQuery<TaskRow[], Error>({
    queryKey: taskKeys.subtasks(organizationId ?? 'unknown', taskId ?? 'unknown'),
    enabled: organizationId !== undefined && taskId !== undefined,
    queryFn: async () => {
      if (!organizationId || !taskId) throw new Error('Task is not selected yet.');
      try {
        const { data, error } = await supabase
          .from('tasks')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('parent_task_id', taskId)
          .is('deleted_at', null)
          .order('sort_order', { ascending: true })
          .order('due_at', { ascending: true, nullsFirst: false });
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logTaskError('task-subtasks', cause);
      }
    },
  });
}

export interface TaskDependencyView {
  id: string;
  title: string;
  status: string;
}

export interface TaskDependenciesState {
  /** Dependencies still blocking this task (not completed/cancelled). */
  blockedBy: TaskDependencyView[];
  /** Total dependency count (complete ones included). */
  total: number;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/**
 * Read-only dependency lookup (spec §9.4 — no editing UI in v1): fetch the
 * dependency links, then the depended tasks' current statuses, and surface
 * the ones that still block this task.
 */
export function useTaskDependencies(
  organizationId: string | undefined,
  taskId: string | undefined,
): TaskDependenciesState {
  const query = useQuery<{ blockedBy: TaskDependencyView[]; total: number }, Error>({
    queryKey: taskKeys.dependencies(organizationId ?? 'unknown', taskId ?? 'unknown'),
    enabled: organizationId !== undefined && taskId !== undefined,
    queryFn: async () => {
      if (!organizationId || !taskId) throw new Error('Task is not selected yet.');
      try {
        const { data: links, error: linksError } = await supabase
          .from('task_dependencies')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('task_id', taskId);
        if (linksError) throw linksError;
        const dependsIds = [...new Set((links ?? []).map((row) => row.depends_on_task_id))];
        if (dependsIds.length === 0) return { blockedBy: [], total: 0 };

        const { data: tasks, error: tasksError } = await supabase
          .from('tasks')
          .select('*')
          .eq('organization_id', organizationId)
          .in('id', dependsIds)
          .is('deleted_at', null);
        if (tasksError) throw tasksError;
        const blockedBy = (tasks ?? [])
          .filter((task) => task.status !== 'completed' && task.status !== 'cancelled')
          .map((task) => ({ id: task.id, title: task.title, status: task.status }));
        return { blockedBy, total: dependsIds.length };
      } catch (cause) {
        throw logTaskError('task-dependencies', cause);
      }
    },
  });

  return {
    blockedBy: query.data?.blockedBy ?? [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: () => void query.refetch(),
  };
}

/* ------------------------------------------------------------------ */
/* Save (explicit, dirty-state driven)                                  */
/* ------------------------------------------------------------------ */

/** Editable detail fields — the panel builds this from its dirty diff. */
export interface TaskSavePatch {
  title?: string;
  description?: string | null;
  status?: string;
  priority?: string;
  start_at?: string | null;
  due_at?: string | null;
  estimated_minutes?: number | null;
}

export interface TaskSaveInput {
  taskId: string;
  patch: TaskSavePatch;
  activity: TaskActivityDraft[];
}

export interface TaskSaveState {
  save: (input: TaskSaveInput) => void;
  saving: boolean;
  /** Set after a failed save — rendered inline above the footer. */
  saveError: string | null;
  dismissSaveError: () => void;
}

/**
 * Explicit Save for the detail editor: updates the row (app-managed
 * updated_at/updated_by), appends status/priority activity events when those
 * changed, and keeps every cached copy of the task in sync optimistically.
 */
export function useSaveTask(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}): TaskSaveState {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();
  const [saveError, setSaveError] = useState<string | null>(null);

  const mutation = useMutation<void, Error, TaskSaveInput, ReturnType<typeof captureTasksCaches>>({
    mutationFn: async ({ taskId, patch, activity }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready yet.');
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('tasks')
        .update({ ...patch, updated_by: userId, updated_at: nowIso })
        .eq('id', taskId)
        .eq('organization_id', organizationId)
        .is('deleted_at', null);
      if (error) throw error;
      await insertTaskActivity(organizationId, taskId, userId, activity);
    },
    onMutate: async ({ taskId, patch }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.all });
      const snapshot = captureTasksCaches(queryClient);
      patchTaskInCaches(queryClient, taskId, patch);
      setSaveError(null);
      return snapshot;
    },
    onError: (error: Error, _input: TaskSaveInput, snapshot) => {
      if (snapshot) restoreTasksCaches(queryClient, snapshot);
      logTaskError('task-save', error);
      setSaveError("Couldn't save your changes — the task still looks the same. Try again.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    save: (input) => mutation.mutate(input),
    saving: mutation.isPending,
    saveError,
    dismissSaveError: () => setSaveError(null),
  };
}

/* ------------------------------------------------------------------ */
/* Status changes (checkbox toggles + kanban moves)                     */
/* ------------------------------------------------------------------ */

export interface TaskStatusChangeInput {
  taskId: string;
  status: string;
  previousStatus: string | null;
}

export interface TaskStatusChangeState {
  change: (taskId: string, status: string) => void;
  changing: boolean;
  /** Inline copy shown near the list after a failed toggle/move. */
  inlineError: string | null;
  dismissInlineError: () => void;
}

/**
 * Shared status mutation for both completion checkboxes and board moves:
 * completes (status 'completed' + completed_at), reopens (any other status +
 * completed_at null), or moves between open statuses. The activity event is
 * derived from the previous cached status:
 *   → completed: 'task_completed' · completed → open: 'task_reopened'
 *   · otherwise: 'status_changed' (old/new status as Json).
 */
export function useChangeTaskStatus(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}): TaskStatusChangeState {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();
  const [inlineError, setInlineError] = useState<string | null>(null);

  const mutation = useMutation<void, Error, TaskStatusChangeInput, ReturnType<typeof captureTasksCaches>>({
    mutationFn: async ({ taskId, status, previousStatus }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready yet.');
      const nowIso = new Date().toISOString();
      const patch: Partial<TaskRow> = {
        status,
        completed_at: status === 'completed' ? nowIso : null,
        updated_by: userId,
        updated_at: nowIso,
      };
      const { error } = await supabase
        .from('tasks')
        .update(patch)
        .eq('id', taskId)
        .eq('organization_id', organizationId)
        .is('deleted_at', null);
      if (error) throw error;

      const eventType =
        status === 'completed' && previousStatus !== 'completed'
          ? 'task_completed'
          : previousStatus === 'completed' && status !== 'completed'
            ? 'task_reopened'
            : 'status_changed';
      await insertTaskActivity(organizationId, taskId, userId, [
        {
          eventType,
          oldValue: previousStatus === null ? null : { status: previousStatus },
          newValue: { status },
        },
      ]);
    },
    onMutate: async ({ taskId, status }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.all });
      const snapshot = captureTasksCaches(queryClient);
      const nowIso = new Date().toISOString();
      patchTaskInCaches(queryClient, taskId, {
        status,
        completed_at: status === 'completed' ? nowIso : null,
        updated_by: userId ?? null,
        updated_at: nowIso,
      });
      setInlineError(null);
      return snapshot;
    },
    onError: (error: Error, _input: TaskStatusChangeInput, snapshot) => {
      if (snapshot) restoreTasksCaches(queryClient, snapshot);
      logTaskError('task-status', error);
      setInlineError("Couldn't update the task status — nothing changed. Try again.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    change: (taskId, status) => {
      const previousStatus = readCachedTaskStatus(queryClient, taskId);
      mutation.mutate({ taskId, status, previousStatus });
    },
    changing: mutation.isPending,
    inlineError,
    dismissInlineError: () => setInlineError(null),
  };
}

/* ------------------------------------------------------------------ */
/* Soft delete                                                          */
/* ------------------------------------------------------------------ */

export interface TaskDeleteState {
  remove: (taskId: string) => void;
  removing: boolean;
  /** Set after a failed delete — rendered inline near the footer. */
  deleteError: string | null;
  dismissDeleteError: () => void;
}

/**
 * Soft delete only (spec §5): sets deleted_at + app-managed stamps, drops the
 * task from every cached list optimistically and never hard-deletes.
 */
export function useSoftDeleteTask(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}): TaskDeleteState {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const mutation = useMutation<void, Error, string, ReturnType<typeof captureTasksCaches>>({
    mutationFn: async (taskId) => {
      if (!organizationId || !userId) throw new Error('Session is not ready yet.');
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('tasks')
        .update({ deleted_at: nowIso, updated_by: userId, updated_at: nowIso })
        .eq('id', taskId)
        .eq('organization_id', organizationId);
      if (error) throw error;
    },
    onMutate: async (taskId) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.all });
      const snapshot = captureTasksCaches(queryClient);
      removeTaskFromCaches(queryClient, taskId);
      setDeleteError(null);
      return snapshot;
    },
    onError: (error: Error, _taskId: string, snapshot) => {
      if (snapshot) restoreTasksCaches(queryClient, snapshot);
      logTaskError('task-delete', error);
      setDeleteError("Couldn't delete the task — it's still on your lists. Try again.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    remove: (taskId) => mutation.mutate(taskId),
    removing: mutation.isPending,
    deleteError,
    dismissDeleteError: () => setDeleteError(null),
  };
}

/* ------------------------------------------------------------------ */
/* Quick add (capture sheet)                                            */
/* ------------------------------------------------------------------ */

export interface QuickTaskInput {
  title: string;
  priority: string;
  /** Optional datetime-local wall value ("YYYY-MM-DDTHH:mm") or null. */
  dueWall: string | null;
  /** Assign the creating founder when true. */
  assignSelf: boolean;
}

export interface QuickTaskState {
  create: (input: QuickTaskInput) => void;
  creating: boolean;
  error: string | null;
  dismissError: () => void;
}

/**
 * Minimal capture (spec §4 QuickAddSheet): creates with status 'todo',
 * task_type 'general', sort_order 0, created_by/updated_by = current user,
 * and — best-effort — an assignee row for the creating founder. The task
 * appears in the open list optimistically right after a successful insert.
 */
export function useCreateQuickTask(options: {
  organizationId: string | undefined;
  userId: string | undefined;
  timeZone: string;
}): QuickTaskState {
  const { organizationId, userId, timeZone } = options;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation<void, Error, QuickTaskInput>({
    mutationFn: async (input) => {
      if (!organizationId || !userId) throw new Error('Session is not ready yet.');
      const nowIso = new Date().toISOString();
      const dueAt = input.dueWall === null ? null : orgWallToIso(timeZone, input.dueWall);
      const { data, error: insertError } = await supabase
        .from('tasks')
        .insert({
          organization_id: organizationId,
          title: input.title,
          status: 'todo',
          task_type: 'general',
          priority: input.priority,
          due_at: dueAt,
          sort_order: 0,
          created_by: userId,
          updated_by: userId,
          updated_at: nowIso,
        })
        .select('id')
        .single();
      if (insertError) throw insertError;
      if (input.assignSelf && data) {
        const { error: assigneeError } = await supabase.from('task_assignees').insert({
          organization_id: organizationId,
          task_id: data.id,
          user_id: userId,
          assigned_by: userId,
        });
        if (assigneeError) {
          // Non-fatal: the task itself was created; log for diagnostics.
          logTaskError('task-assignees (non-fatal)', assigneeError);
        }
      }
    },
    onMutate: async () => {
      setError(null);
      return undefined;
    },
    onError: (cause: Error) => {
      logTaskError('task-quick-add', cause);
      setError("Couldn't create the task — nothing was added. Try again.");
    },
    onSuccess: (_void, input) => {
      if (!organizationId || !userId) return;
      const nowIso = new Date().toISOString();
      const optimistic: TaskRow = {
        id: tempRowId(),
        organization_id: organizationId,
        title: input.title,
        description: null,
        status: 'todo',
        priority: input.priority,
        task_type: 'general',
        start_at: null,
        due_at: input.dueWall === null ? null : orgWallToIso(timeZone, input.dueWall),
        completed_at: null,
        estimated_minutes: null,
        sort_order: 0,
        parent_task_id: null,
        created_by: userId,
        updated_by: userId,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      };
      prependTaskToOpenCache(queryClient, organizationId, optimistic);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    create: (input) => mutation.mutate(input),
    creating: mutation.isPending,
    error,
    dismissError: () => setError(null),
  };
}

/* ------------------------------------------------------------------ */
/* Subtask creation (detail panel)                                      */
/* ------------------------------------------------------------------ */

export interface SubtaskCreateState {
  add: (parentTaskId: string, title: string) => void;
  adding: boolean;
  error: string | null;
  dismissError: () => void;
}

/** Creates a subtask under the detail task (status 'todo', medium priority). */
export function useCreateSubtask(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}): SubtaskCreateState {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation<void, Error, { parentTaskId: string; title: string }>({
    mutationFn: async ({ parentTaskId, title }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready yet.');
      const nowIso = new Date().toISOString();
      const { error: insertError } = await supabase.from('tasks').insert({
        organization_id: organizationId,
        title,
        status: 'todo',
        priority: 'medium',
        task_type: 'general',
        parent_task_id: parentTaskId,
        sort_order: 0,
        created_by: userId,
        updated_by: userId,
        updated_at: nowIso,
      });
      if (insertError) throw insertError;
    },
    onMutate: async () => {
      setError(null);
      return undefined;
    },
    onError: (cause: Error) => {
      logTaskError('task-subtasks-add', cause);
      setError("Couldn't add the subtask — nothing was created. Try again.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    add: (parentTaskId, title) => mutation.mutate({ parentTaskId, title }),
    adding: mutation.isPending,
    error,
    dismissError: () => setError(null),
  };
}
