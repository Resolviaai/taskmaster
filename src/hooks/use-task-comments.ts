import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import {
  TASK_COMMENTS_LIMIT,
  logTaskError,
  tempRowId,
  taskKeys,
  type TaskAssigneeView,
  type TaskCommentRow,
  type TaskCommentView,
} from './use-tasks-shared';

/**
 * Task comments (docs/design/pages/tasks.md §4): newest first, author names
 * merged client-side from profiles (comment.user_id FKs to auth.users —
 * PostgREST cannot embed profiles through it). Adding a comment is optimistic
 * with rollback; failures render inline and never lose the typed content.
 */

export interface TaskCommentsState {
  comments: TaskCommentView[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

export function useTaskComments(
  organizationId: string | undefined,
  taskId: string | undefined,
): TaskCommentsState {
  const query = useQuery<TaskCommentRow[], Error>({
    queryKey: taskKeys.comments(organizationId ?? 'unknown', taskId ?? 'unknown'),
    enabled: organizationId !== undefined && taskId !== undefined,
    queryFn: async () => {
      if (!organizationId || !taskId) throw new Error('Task is not selected yet.');
      try {
        const { data, error } = await supabase
          .from('task_comments')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('task_id', taskId)
          .order('created_at', { ascending: false, nullsFirst: false })
          .limit(TASK_COMMENTS_LIMIT);
        if (error) throw error;
        return data ?? [];
      } catch (cause) {
        throw logTaskError('task-comments', cause);
      }
    },
  });

  const authorIds = useMemo(
    () => [...new Set((query.data ?? []).flatMap((row) => (row.user_id ? [row.user_id] : [])))],
    [query.data],
  );

  const profiles = useQuery<Record<string, TaskAssigneeView>, Error>({
    queryKey: taskKeys.profiles(organizationId ?? 'unknown', authorIds.sort().join(',')),
    enabled: organizationId !== undefined && authorIds.length > 0,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.from('profiles').select('*').in('id', authorIds);
        if (error) throw error;
        const byId: Record<string, TaskAssigneeView> = {};
        for (const row of data ?? []) {
          byId[row.id] = {
            userId: row.id,
            fullName: row.full_name,
            email: row.email,
            avatarUrl: row.avatar_url,
          };
        }
        return byId;
      } catch (cause) {
        throw logTaskError('task-comment-authors (non-fatal)', cause);
      }
    },
  });

  const comments = useMemo<TaskCommentView[]>(() => {
    const profileById = profiles.data ?? {};
    return (query.data ?? []).map((comment) => ({
      comment,
      author: comment.user_id === null ? null : (profileById[comment.user_id] ?? null),
    }));
  }, [query.data, profiles.data]);

  return {
    comments,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: () => {
      void query.refetch();
      void profiles.refetch();
    },
  };
}

/* ------------------------------------------------------------------ */
/* Add comment                                                          */
/* ------------------------------------------------------------------ */

export interface AddCommentState {
  add: (taskId: string, content: string) => void;
  adding: boolean;
  error: string | null;
  dismissError: () => void;
}

/**
 * Optimistic append (newest first) with rollback. The optimistic row carries
 * a temp id; the invalidate replaces it with the persisted row (and the
 * author view resolves to the signed-in founder via the profiles refetch).
 */
export function useAddTaskComment(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}): AddCommentState {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation<
    void,
    Error,
    { taskId: string; content: string },
    { taskId: string; previous: TaskCommentRow[] | undefined; key: readonly unknown[] }
  >({
    mutationFn: async ({ taskId, content }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready yet.');
      const { error: insertError } = await supabase.from('task_comments').insert({
        organization_id: organizationId,
        task_id: taskId,
        user_id: userId,
        content,
      });
      if (insertError) throw insertError;
    },
    onMutate: async ({ taskId, content }) => {
      if (!organizationId) {
        return { taskId, previous: undefined, key: taskKeys.comments('unknown', taskId) };
      }
      const key = taskKeys.comments(organizationId, taskId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TaskCommentRow[]>(key);
      const optimistic: TaskCommentRow = {
        id: tempRowId(),
        organization_id: organizationId,
        task_id: taskId,
        user_id: userId,
        content,
        created_at: new Date().toISOString(),
      };
      queryClient.setQueryData<TaskCommentRow[]>(key, [optimistic, ...(previous ?? [])]);
      setError(null);
      return { taskId, previous, key };
    },
    onError: (cause: Error, _input, context) => {
      if (context && organizationId) {
        queryClient.setQueryData<TaskCommentRow[]>(context.key, context.previous ?? []);
      }
      logTaskError('task-comment-add', cause);
      setError("Couldn't post the comment — it wasn't saved. Try again.");
    },
    onSettled: (_void, _error, variables) => {
      if (organizationId && variables) {
        void queryClient.invalidateQueries({
          queryKey: taskKeys.comments(organizationId, variables.taskId),
        });
      }
    },
  });

  return {
    add: (taskId, content) => mutation.mutate({ taskId, content }),
    adding: mutation.isPending,
    error,
    dismissError: () => setError(null),
  };
}
