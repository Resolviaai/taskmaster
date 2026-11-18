import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { supabase } from '@/lib/supabase';
import {
  logTaskError,
  tempRowId,
  taskKeys,
  type TaskAssigneeRow,
} from './use-tasks-shared';
import { useTaskAssigneeList } from './use-tasks-list';

/**
 * Task assignees (docs/design/pages/tasks.md §5):
 * - Reads come from the shared org-wide merge (use-tasks-list) so the list,
 *   board and detail all see one cache.
 * - Add inserts a row (assigned_by = current user); remove soft-removes by
 *   setting `removed_at` on the exact task/user row — never a hard delete.
 * - Candidates in v1 are the current founder only (the members list may be
 *   empty); the UI degrades to "Assign to me" when that's the case.
 */

/* ------------------------------------------------------------------ */
/* Add                                                                  */
/* ------------------------------------------------------------------ */

export interface TaskAssigneeAddState {
  add: (taskId: string, assigneeUserId: string) => void;
  adding: boolean;
  error: string | null;
  dismissError: () => void;
}

export function useAddTaskAssignee(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}): TaskAssigneeAddState {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation<
    void,
    Error,
    { taskId: string; assigneeUserId: string },
    { previous: TaskAssigneeRow[] | undefined }
  >({
    mutationFn: async ({ taskId, assigneeUserId }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready yet.');
      const { error: insertError } = await supabase.from('task_assignees').insert({
        organization_id: organizationId,
        task_id: taskId,
        user_id: assigneeUserId,
        assigned_by: userId,
      });
      if (insertError) throw insertError;
    },
    onMutate: async ({ taskId, assigneeUserId }) => {
      if (!organizationId) return { previous: undefined };
      await queryClient.cancelQueries({ queryKey: taskKeys.assignees(organizationId) });
      const previous = queryClient.getQueryData<TaskAssigneeRow[]>(taskKeys.assignees(organizationId));
      const optimistic: TaskAssigneeRow = {
        id: tempRowId(),
        organization_id: organizationId,
        task_id: taskId,
        user_id: assigneeUserId,
        assigned_by: userId ?? null,
        assigned_at: new Date().toISOString(),
        removed_at: null,
      };
      queryClient.setQueryData<TaskAssigneeRow[]>(
        taskKeys.assignees(organizationId),
        [...(previous ?? []), optimistic],
      );
      setError(null);
      return { previous };
    },
    onError: (cause: Error, _input, context) => {
      if (context?.previous && organizationId) {
        queryClient.setQueryData<TaskAssigneeRow[]>(
          taskKeys.assignees(organizationId),
          context.previous,
        );
      }
      logTaskError('task-assignees-add', cause);
      setError("Couldn't add the assignee — nothing changed. Try again.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    add: (taskId, assigneeUserId) => mutation.mutate({ taskId, assigneeUserId }),
    adding: mutation.isPending,
    error,
    dismissError: () => setError(null),
  };
}

/* ------------------------------------------------------------------ */
/* Remove                                                               */
/* ------------------------------------------------------------------ */

export interface TaskAssigneeRemoveState {
  remove: (taskId: string, assigneeUserId: string) => void;
  removing: boolean;
  error: string | null;
  dismissError: () => void;
}

export function useRemoveTaskAssignee(options: {
  organizationId: string | undefined;
}): TaskAssigneeRemoveState {
  const { organizationId } = options;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation<
    void,
    Error,
    { taskId: string; assigneeUserId: string },
    { previous: TaskAssigneeRow[] | undefined }
  >({
    mutationFn: async ({ taskId, assigneeUserId }) => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      const nowIso = new Date().toISOString();
      const { error: updateError } = await supabase
        .from('task_assignees')
        .update({ removed_at: nowIso })
        .eq('organization_id', organizationId)
        .eq('task_id', taskId)
        .eq('user_id', assigneeUserId)
        .is('removed_at', null);
      if (updateError) throw updateError;
    },
    onMutate: async ({ taskId, assigneeUserId }) => {
      if (!organizationId) return { previous: undefined };
      await queryClient.cancelQueries({ queryKey: taskKeys.assignees(organizationId) });
      const previous = queryClient.getQueryData<TaskAssigneeRow[]>(taskKeys.assignees(organizationId));
      queryClient.setQueryData<TaskAssigneeRow[]>(
        taskKeys.assignees(organizationId),
        (previous ?? []).map((row) =>
          row.task_id === taskId && row.user_id === assigneeUserId
            ? { ...row, removed_at: new Date().toISOString() }
            : row,
        ),
      );
      setError(null);
      return { previous };
    },
    onError: (cause: Error, _input, context) => {
      if (context?.previous && organizationId) {
        queryClient.setQueryData<TaskAssigneeRow[]>(
          taskKeys.assignees(organizationId),
          context.previous,
        );
      }
      logTaskError('task-assignees-remove', cause);
      setError("Couldn't remove the assignee — nothing changed. Try again.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    remove: (taskId, assigneeUserId) => mutation.mutate({ taskId, assigneeUserId }),
    removing: mutation.isPending,
    error,
    dismissError: () => setError(null),
  };
}

/** Re-export for the detail panel (keeps one import site for assignees). */
export { useTaskAssigneeList };
