import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import {
  calculateRunProgress,
  deriveStageStatusFromTasks,
  type CreateTemplateVersionInput,
  type CreateWorkflowStageInput,
  type CreateWorkflowStageTaskInput,
  type CreateWorkflowTemplateInput,
  type StartWorkflowRunInput,
  type UpdateWorkflowRunTaskInput,
  type UpdateWorkflowStageInput,
  type UpdateWorkflowStageTaskInput,
  type UpdateWorkflowTemplateInput,
  type WorkflowRunStatus,
  type WorkflowStepStatus,
} from '@/schemas/workflows.schema';
import {
  createTemplateVersion,
  createWorkflowStage,
  createWorkflowStageTask,
  createWorkflowTemplate,
  deleteWorkflowStage,
  deleteWorkflowStageTask,
  getWorkflowRunDetail,
  getWorkflowTemplateDetail,
  listPublishedTemplateVersions,
  listWorkflowRuns,
  listWorkflowTemplates,
  publishTemplateVersion,
  startWorkflowRun,
  swapWorkflowStageOrder,
  updateWorkflowRunStageStatus,
  updateWorkflowRunStatus,
  updateWorkflowRunTask,
  updateWorkflowStage,
  updateWorkflowStageTask,
  updateWorkflowTemplate,
  type PublishedTemplateVersionOption,
  type WorkflowRunDetail,
  type WorkflowRunSummary,
  type WorkflowRunTaskRow,
  type WorkflowTemplateDetail,
  type WorkflowTemplateSummary,
} from '@/services/workflows.service';

/* ========================================================================== */
/* Queries                                                                    */
/* ========================================================================== */

export function useWorkflowTemplates(organizationId: string | undefined) {
  return useQuery<WorkflowTemplateSummary[], Error>({
    queryKey: queryKeys.workflows.templates(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listWorkflowTemplates(organizationId);
    },
  });
}

export function usePublishedTemplateVersions(organizationId: string | undefined) {
  return useQuery<PublishedTemplateVersionOption[], Error>({
    queryKey: queryKeys.workflows.templates(organizationId ?? 'unknown', { publishedOnly: true }),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listPublishedTemplateVersions(organizationId);
    },
  });
}

export function useWorkflowTemplateDetail(
  organizationId: string | undefined,
  templateId: string | undefined,
) {
  return useQuery<WorkflowTemplateDetail, Error>({
    queryKey: queryKeys.workflows.templateDetail(
      organizationId ?? 'unknown',
      templateId ?? 'unknown',
    ),
    enabled: Boolean(organizationId && templateId),
    queryFn: () => {
      if (!organizationId || !templateId) throw new Error('Template identifier missing.');
      return getWorkflowTemplateDetail(organizationId, templateId);
    },
  });
}

export function useWorkflowRuns(organizationId: string | undefined) {
  return useQuery<WorkflowRunSummary[], Error>({
    queryKey: queryKeys.workflows.runs(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listWorkflowRuns(organizationId);
    },
  });
}

export function useWorkflowRunDetail(
  organizationId: string | undefined,
  runId: string | undefined,
) {
  return useQuery<WorkflowRunDetail, Error>({
    queryKey: queryKeys.workflows.runDetail(organizationId ?? 'unknown', runId ?? 'unknown'),
    enabled: Boolean(organizationId && runId),
    queryFn: () => {
      if (!organizationId || !runId) throw new Error('Workflow run identifier missing.');
      return getWorkflowRunDetail(organizationId, runId);
    },
  });
}

/* ========================================================================== */
/* Template Mutations                                                         */
/* ========================================================================== */

export function useCreateWorkflowTemplate(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateWorkflowTemplateInput) => {
      if (!organizationId || !userId) throw new Error('Sign in required.');
      return createWorkflowTemplate(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useUpdateWorkflowTemplate(
  organizationId: string | undefined,
  templateId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateWorkflowTemplateInput) => {
      if (!organizationId || !templateId) throw new Error('Workspace not loaded.');
      return updateWorkflowTemplate(organizationId, templateId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useCreateTemplateVersion(
  organizationId: string | undefined,
  templateId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateTemplateVersionInput) => {
      if (!organizationId || !templateId || !userId) throw new Error('Sign in required.');
      return createTemplateVersion(organizationId, templateId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function usePublishTemplateVersion(
  organizationId: string | undefined,
  templateId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (versionId: string) => {
      if (!organizationId || !templateId) throw new Error('Workspace not loaded.');
      return publishTemplateVersion(organizationId, templateId, versionId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useCreateWorkflowStage(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      templateVersionId,
      input,
    }: {
      templateVersionId: string;
      input: CreateWorkflowStageInput;
    }) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return createWorkflowStage(organizationId, templateVersionId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useUpdateWorkflowStage(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      templateVersionId,
      stageId,
      input,
    }: {
      templateVersionId: string;
      stageId: string;
      input: UpdateWorkflowStageInput;
    }) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return updateWorkflowStage(organizationId, templateVersionId, stageId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useDeleteWorkflowStage(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      templateVersionId,
      stageId,
    }: {
      templateVersionId: string;
      stageId: string;
    }) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return deleteWorkflowStage(organizationId, templateVersionId, stageId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useSwapWorkflowStageOrder(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      templateVersionId,
      stageA,
      stageB,
    }: {
      templateVersionId: string;
      stageA: { id: string; sort_order: number };
      stageB: { id: string; sort_order: number };
    }) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return swapWorkflowStageOrder(organizationId, templateVersionId, stageA, stageB);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useCreateWorkflowStageTask(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      templateVersionId,
      stageId,
      input,
    }: {
      templateVersionId: string;
      stageId: string;
      input: CreateWorkflowStageTaskInput;
    }) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return createWorkflowStageTask(organizationId, templateVersionId, stageId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useUpdateWorkflowStageTask(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      templateVersionId,
      taskId,
      input,
    }: {
      templateVersionId: string;
      taskId: string;
      input: UpdateWorkflowStageTaskInput;
    }) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return updateWorkflowStageTask(organizationId, templateVersionId, taskId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useDeleteWorkflowStageTask(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      templateVersionId,
      taskId,
    }: {
      templateVersionId: string;
      taskId: string;
    }) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return deleteWorkflowStageTask(organizationId, templateVersionId, taskId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

/* ========================================================================== */
/* Run Mutations                                                              */
/* ========================================================================== */

export function useStartWorkflowRun(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: StartWorkflowRunInput) => {
      if (!organizationId || !userId) throw new Error('Sign in required.');
      return startWorkflowRun(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useUpdateWorkflowRunStatus(
  organizationId: string | undefined,
  runId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      oldStatus,
      nextStatus,
    }: {
      oldStatus: WorkflowRunStatus;
      nextStatus: WorkflowRunStatus;
    }) => {
      if (!organizationId || !runId || !userId) throw new Error('Sign in required.');
      return updateWorkflowRunStatus(organizationId, runId, userId, oldStatus, nextStatus);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useUpdateWorkflowRunStageStatus(
  organizationId: string | undefined,
  runId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      stageId,
      stageName,
      oldStatus,
      nextStatus,
    }: {
      stageId: string;
      stageName: string;
      oldStatus: WorkflowStepStatus;
      nextStatus: WorkflowStepStatus;
    }) => {
      if (!organizationId || !runId || !userId) throw new Error('Sign in required.');
      return updateWorkflowRunStageStatus(
        organizationId,
        runId,
        stageId,
        userId,
        stageName,
        oldStatus,
        nextStatus,
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useUpdateWorkflowRunTask(
  organizationId: string | undefined,
  runId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      task,
      input,
      stageContext,
    }: {
      task: WorkflowRunTaskRow;
      input: UpdateWorkflowRunTaskInput;
      stageContext?: { id: string; name: string; status: string };
    }) => {
      if (!organizationId || !runId || !userId) throw new Error('Sign in required.');
      return updateWorkflowRunTask(
        organizationId,
        runId,
        task.id,
        userId,
        task,
        input,
        stageContext,
      );
    },
    onMutate: async ({ task, input }) => {
      if (!organizationId || !runId) return { previous: undefined };
      const detailKey = queryKeys.workflows.runDetail(organizationId, runId);
      await queryClient.cancelQueries({ queryKey: detailKey });
      const previous = queryClient.getQueryData<WorkflowRunDetail>(detailKey);

      if (previous) {
        const nextStages = previous.stages.map((stage) => {
          if (stage.id !== task.workflow_run_stage_id) return stage;
          const nextTasks = stage.tasks.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  status: input.status ?? t.status,
                  assigned_to: input.assigned_to !== undefined ? input.assigned_to : t.assigned_to,
                  due_date: input.due_date !== undefined ? input.due_date : t.due_date,
                  priority: input.priority ?? t.priority,
                }
              : t,
          );
          return {
            ...stage,
            status: input.status ? deriveStageStatusFromTasks(nextTasks) : stage.status,
            tasks: nextTasks,
          };
        });
        const allNextTasks = nextStages.flatMap((s) => s.tasks);
        queryClient.setQueryData<WorkflowRunDetail>(detailKey, {
          ...previous,
          stages: nextStages,
          progress: calculateRunProgress(allNextTasks),
        });
      }

      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous && organizationId && runId) {
        queryClient.setQueryData(
          queryKeys.workflows.runDetail(organizationId, runId),
          ctx.previous,
        );
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}
