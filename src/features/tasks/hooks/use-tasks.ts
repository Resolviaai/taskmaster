import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/components/common';
import { dashboardKeys } from '@/hooks/use-dashboard-shared';
import { normalizeSupabaseError, nowIso, queryKeys } from '@/lib/api';
import type { ClientStatus, TaskPriority, TaskStatus } from '@/schemas/enums';
import type {
  AiPriorityOverrideInput,
  CreateSubtaskInput,
  QuickAddTaskInput,
  UpdateTaskInput,
} from '@/schemas/tasks.schema';
import {
  addTaskDependency,
  applyAiPriorityDecision,
  createChecklist,
  createChecklistItem,
  createSubtask,
  createTask,
  createTaskComment,
  deleteChecklist,
  deleteChecklistItem,
  deleteTaskComment,
  fetchTaskDetail,
  fetchTasksWorkspace,
  removeTaskDependency,
  softDeleteTask,
  syncTaskAssignees,
  toggleChecklistItem,
  toggleTaskCompletion,
  updateTask,
  type TaskDetailData,
  type TaskRow,
  type TasksWorkspaceData,
} from '@/services/tasks.service';

export function tasksWorkspaceQueryKey(organizationId: string) {
  return queryKeys.tasks.list(organizationId, { scope: 'workspace' });
}

/* ========================================================================== */
/* Queries                                                                    */
/* ========================================================================== */

export function useTasksWorkspace(organizationId: string | undefined) {
  return useQuery<TasksWorkspaceData, Error>({
    queryKey: tasksWorkspaceQueryKey(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      return fetchTasksWorkspace(organizationId);
    },
  });
}

export function useTaskDetail(
  organizationId: string | undefined,
  taskId: string | null | undefined,
) {
  return useQuery<TaskDetailData, Error>({
    queryKey: queryKeys.tasks.detail(organizationId ?? 'unknown', taskId ?? 'none'),
    enabled: Boolean(organizationId && taskId),
    queryFn: () => {
      if (!organizationId || !taskId) throw new Error('Task context is missing.');
      return fetchTaskDetail(organizationId, taskId);
    },
  });
}

/* ========================================================================== */
/* Task Core Mutations                                                        */
/* ========================================================================== */

export function useCreateTask(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: {
      input: QuickAddTaskInput;
      clientStatus?: ClientStatus | null;
    }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return createTask({
        organizationId,
        userId,
        input: params.input,
        clientStatus: params.clientStatus,
      });
    },
    onSuccess: (task) => {
      toast.success({
        title: 'Task created',
        description: task.title,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not create task',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useToggleTaskCompletion(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: {
      taskId: string;
      previousStatus: TaskStatus;
      completed: boolean;
      parentTaskId?: string | null;
    }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return toggleTaskCompletion({
        organizationId,
        userId,
        taskId: params.taskId,
        previousStatus: params.previousStatus,
        completed: params.completed,
      });
    },
    onMutate: async (params) => {
      if (!organizationId) return {};
      const workspaceKey = tasksWorkspaceQueryKey(organizationId);
      await queryClient.cancelQueries({ queryKey: workspaceKey });

      const previousWorkspace = queryClient.getQueryData<TasksWorkspaceData>(workspaceKey);
      const timestamp = nowIso();
      const nextStatus: TaskStatus = params.completed ? 'completed' : 'todo';

      if (previousWorkspace) {
        queryClient.setQueryData<TasksWorkspaceData>(workspaceKey, {
          ...previousWorkspace,
          tasks: previousWorkspace.tasks.map((t) =>
            t.id === params.taskId
              ? {
                  ...t,
                  status: nextStatus,
                  completed_at: params.completed ? timestamp : null,
                  updated_at: timestamp,
                  updated_by: userId ?? t.updated_by,
                }
              : t,
          ),
        });
      }

      let previousParentDetail: TaskDetailData | undefined;
      if (params.parentTaskId) {
        const detailKey = queryKeys.tasks.detail(organizationId, params.parentTaskId);
        await queryClient.cancelQueries({ queryKey: detailKey });
        previousParentDetail = queryClient.getQueryData<TaskDetailData>(detailKey);
        if (previousParentDetail) {
          queryClient.setQueryData<TaskDetailData>(detailKey, {
            ...previousParentDetail,
            subtasks: previousParentDetail.subtasks.map((st) =>
              st.id === params.taskId
                ? {
                    ...st,
                    status: nextStatus,
                    completed_at: params.completed ? timestamp : null,
                    updated_at: timestamp,
                  }
                : st,
            ),
          });
        }
      }

      return { previousWorkspace, previousParentDetail, parentTaskId: params.parentTaskId };
    },
    onError: (err, _params, context) => {
      if (organizationId && context?.previousWorkspace) {
        queryClient.setQueryData(
          tasksWorkspaceQueryKey(organizationId),
          context.previousWorkspace,
        );
      }
      if (organizationId && context?.parentTaskId && context?.previousParentDetail) {
        queryClient.setQueryData(
          queryKeys.tasks.detail(organizationId, context.parentTaskId),
          context.previousParentDetail,
        );
      }
      toast.error({
        title: 'Task update failed',
        description: normalizeSupabaseError(err).message,
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpdateTask(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: {
      taskId: string;
      previous?: Pick<TaskRow, 'status' | 'priority' | 'title'>;
      input: UpdateTaskInput;
      silentSuccess?: boolean;
    }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return updateTask({
        organizationId,
        userId,
        taskId: params.taskId,
        previous: params.previous,
        input: params.input,
      });
    },
    onMutate: async (params) => {
      if (!organizationId) return {};
      const workspaceKey = tasksWorkspaceQueryKey(organizationId);
      await queryClient.cancelQueries({ queryKey: workspaceKey });

      const previousWorkspace = queryClient.getQueryData<TasksWorkspaceData>(workspaceKey);
      if (previousWorkspace && params.input.status !== undefined) {
        const timestamp = nowIso();
        queryClient.setQueryData<TasksWorkspaceData>(workspaceKey, {
          ...previousWorkspace,
          tasks: previousWorkspace.tasks.map((t) =>
            t.id === params.taskId
              ? {
                  ...t,
                  status: params.input.status ?? t.status,
                  completed_at:
                    params.input.status === 'completed'
                      ? timestamp
                      : params.input.status !== undefined
                        ? null
                        : t.completed_at,
                  updated_at: timestamp,
                }
              : t,
          ),
        });
      }

      return { previousWorkspace };
    },
    onSuccess: (_task, params) => {
      if (!params.silentSuccess) {
        toast.success('Changes saved');
      }
    },
    onError: (err, _params, context) => {
      if (organizationId && context?.previousWorkspace) {
        queryClient.setQueryData(
          tasksWorkspaceQueryKey(organizationId),
          context.previousWorkspace,
        );
      }
      toast.error({
        title: 'Could not update task',
        description: normalizeSupabaseError(err).message,
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useSoftDeleteTask(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: { taskId: string; title?: string }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      await softDeleteTask({
        organizationId,
        userId,
        taskId: params.taskId,
        title: params.title,
      });
    },
    onSuccess: () => {
      toast.success('Task deleted');
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not delete task',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useSyncTaskAssignees(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: {
      taskId: string;
      currentAssigneeUserIds: readonly string[];
      nextAssigneeUserIds: readonly string[];
    }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      await syncTaskAssignees({
        organizationId,
        userId,
        ...params,
      });
    },
    onSuccess: () => {
      toast.success('Assignees updated');
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not update assignees',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

/* ========================================================================== */
/* Subtasks, Checklists, Comments, Dependencies                               */
/* ========================================================================== */

export function useCreateSubtask(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (input: CreateSubtaskInput) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return createSubtask({ organizationId, userId, input });
    },
    onSuccess: () => {
      toast.success('Subtask added');
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not add subtask',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useChecklistMutations(
  organizationId: string | undefined,
  userId: string | undefined,
  taskId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const invalidateDetail = () => {
    if (organizationId && taskId) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.detail(organizationId, taskId),
      });
    }
  };

  const addChecklist = useMutation({
    mutationFn: async (title: string) => {
      if (!organizationId || !taskId) throw new Error('Task context is missing.');
      return createChecklist({ organizationId, input: { task_id: taskId, title } });
    },
    onSuccess: () => {
      invalidateDetail();
    },
    onError: (err) => {
      toast.error({
        title: 'Could not add checklist',
        description: normalizeSupabaseError(err).message,
      });
    },
  });

  const removeChecklist = useMutation({
    mutationFn: async (checklistId: string) => {
      if (!organizationId) throw new Error('Session is not ready.');
      await deleteChecklist({ organizationId, checklistId });
    },
    onSuccess: () => {
      invalidateDetail();
    },
    onError: (err) => {
      toast.error({
        title: 'Could not remove checklist',
        description: normalizeSupabaseError(err).message,
      });
    },
  });

  const addItem = useMutation({
    mutationFn: async (params: { checklistId: string; title: string }) => {
      if (!organizationId) throw new Error('Session is not ready.');
      return createChecklistItem({
        organizationId,
        input: { checklist_id: params.checklistId, title: params.title },
      });
    },
    onSuccess: () => {
      invalidateDetail();
    },
    onError: (err) => {
      toast.error({
        title: 'Could not add checklist item',
        description: normalizeSupabaseError(err).message,
      });
    },
  });

  const toggleItem = useMutation({
    mutationFn: async (params: { itemId: string; isCompleted: boolean }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return toggleChecklistItem({
        organizationId,
        userId,
        itemId: params.itemId,
        isCompleted: params.isCompleted,
      });
    },
    onMutate: async (params) => {
      if (!organizationId || !taskId) return {};
      const detailKey = queryKeys.tasks.detail(organizationId, taskId);
      await queryClient.cancelQueries({ queryKey: detailKey });
      const previous = queryClient.getQueryData<TaskDetailData>(detailKey);

      if (previous) {
        const timestamp = nowIso();
        queryClient.setQueryData<TaskDetailData>(detailKey, {
          ...previous,
          checklists: previous.checklists.map((cl) => ({
            ...cl,
            items: cl.items.map((item) =>
              item.id === params.itemId
                ? {
                    ...item,
                    is_completed: params.isCompleted,
                    completed_by: params.isCompleted ? (userId ?? null) : null,
                    completed_at: params.isCompleted ? timestamp : null,
                  }
                : item,
            ),
          })),
        });
      }

      return { previous };
    },
    onError: (err, _params, context) => {
      if (organizationId && taskId && context?.previous) {
        queryClient.setQueryData(
          queryKeys.tasks.detail(organizationId, taskId),
          context.previous,
        );
      }
      toast.error({
        title: 'Could not update checklist item',
        description: normalizeSupabaseError(err).message,
      });
    },
    onSettled: () => {
      invalidateDetail();
    },
  });

  const removeItem = useMutation({
    mutationFn: async (itemId: string) => {
      if (!organizationId) throw new Error('Session is not ready.');
      await deleteChecklistItem({ organizationId, itemId });
    },
    onSuccess: () => {
      invalidateDetail();
    },
    onError: (err) => {
      toast.error({
        title: 'Could not remove item',
        description: normalizeSupabaseError(err).message,
      });
    },
  });

  return { addChecklist, removeChecklist, addItem, toggleItem, removeItem };
}

export function useTaskCommentMutations(
  organizationId: string | undefined,
  userId: string | undefined,
  taskId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const invalidateDetail = () => {
    if (organizationId && taskId) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.detail(organizationId, taskId),
      });
    }
  };

  const addComment = useMutation({
    mutationFn: async (content: string) => {
      if (!organizationId || !userId || !taskId) throw new Error('Task context is missing.');
      return createTaskComment({
        organizationId,
        userId,
        input: { task_id: taskId, content },
      });
    },
    onSuccess: () => {
      invalidateDetail();
    },
    onError: (err) => {
      toast.error({
        title: 'Could not post comment',
        description: normalizeSupabaseError(err).message,
      });
    },
  });

  const removeComment = useMutation({
    mutationFn: async (commentId: string) => {
      if (!organizationId) throw new Error('Session is not ready.');
      await deleteTaskComment({ organizationId, commentId });
    },
    onSuccess: () => {
      invalidateDetail();
    },
    onError: (err) => {
      toast.error({
        title: 'Could not delete comment',
        description: normalizeSupabaseError(err).message,
      });
    },
  });

  return { addComment, removeComment };
}

export function useTaskDependencyMutations(
  organizationId: string | undefined,
  userId: string | undefined,
  taskId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const addDependency = useMutation({
    mutationFn: async (dependsOnTaskId: string) => {
      if (!organizationId || !userId || !taskId) throw new Error('Task context is missing.');
      return addTaskDependency({
        organizationId,
        userId,
        input: { task_id: taskId, depends_on_task_id: dependsOnTaskId },
      });
    },
    onSuccess: () => {
      toast.success('Dependency linked');
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not add dependency',
        description: normalizeSupabaseError(err).message,
      });
    },
  });

  const removeDependency = useMutation({
    mutationFn: async (dependencyId: string) => {
      if (!organizationId || !userId || !taskId) throw new Error('Task context is missing.');
      await removeTaskDependency({
        organizationId,
        userId,
        taskId,
        dependencyId,
      });
    },
    onSuccess: () => {
      toast.success('Dependency removed');
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not remove dependency',
        description: normalizeSupabaseError(err).message,
      });
    },
  });

  return { addDependency, removeDependency };
}

/* ========================================================================== */
/* AI Priority Accept / Override Mutation                                     */
/* ========================================================================== */

export function useApplyAiPriorityDecision(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: {
      previousPriority: TaskPriority;
      input: AiPriorityOverrideInput;
    }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return applyAiPriorityDecision({
        organizationId,
        userId,
        previousPriority: params.previousPriority,
        input: params.input,
      });
    },
    onSuccess: (_res, params) => {
      if (params.input.decision === 'accepted') {
        toast.success('AI priority recommendation accepted');
      } else {
        toast.success('Priority overridden and logged');
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not save priority decision',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}
