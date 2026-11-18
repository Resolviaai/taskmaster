import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import {
  calculateDeliverableProgress,
  type CreateDeliverableInput,
  type CreateMilestoneInput,
  type CreateProjectInput,
  type CreateProjectUpdateInput,
  type ProjectDeliverableStatus,
  type ProjectStatus,
  type UpdateDeliverableInput,
  type UpdateMilestoneInput,
  type UpdateProjectInput,
} from '@/schemas/projects.schema';
import {
  advanceDeliverableStatus,
  changeProjectStatus,
  createDeliverable,
  createMilestone,
  createProject,
  createProjectUpdate,
  deleteDeliverable,
  deleteMilestone,
  deleteProjectUpdate,
  getProjectDetail,
  listOrgClientsForProjects,
  listOrgFounders,
  listProjects,
  syncProjectMembers,
  updateDeliverable,
  updateMilestone,
  updateProject,
  uploadDeliverableAttachment,
  type FounderProfile,
  type ListProjectsFilters,
  type ProjectClientSummary,
  type ProjectDetailData,
  type ProjectWithMeta,
} from '@/services/projects.service';

/* ========================================================================== */
/* Queries                                                                    */
/* ========================================================================== */

export function useProjectsList(
  organizationId: string | undefined,
  filters?: ListProjectsFilters,
) {
  return useQuery<ProjectWithMeta[], Error>({
    queryKey: queryKeys.projects.list(
      organizationId ?? 'unknown',
      (filters ?? {}) as Record<string, unknown>,
    ),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listProjects(organizationId, filters);
    },
  });
}

export function useProjectDetail(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  return useQuery<ProjectDetailData, Error>({
    queryKey: queryKeys.projects.detail(organizationId ?? 'unknown', projectId ?? 'unknown'),
    enabled: Boolean(organizationId && projectId),
    queryFn: () => {
      if (!organizationId || !projectId) throw new Error('Project identifier missing.');
      return getProjectDetail(organizationId, projectId);
    },
  });
}

export function useProjectClients(organizationId: string | undefined) {
  return useQuery<ProjectClientSummary[], Error>({
    queryKey: queryKeys.clients.list(organizationId ?? 'unknown', { scope: 'project-selector' }),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listOrgClientsForProjects(organizationId);
    },
  });
}

export function useProjectFounders(organizationId: string | undefined) {
  return useQuery<FounderProfile[], Error>({
    queryKey: queryKeys.team.founders(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listOrgFounders(organizationId);
    },
  });
}

/* ========================================================================== */
/* Project Mutations                                                          */
/* ========================================================================== */

export function useCreateProject(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateProjectInput) => {
      if (!organizationId || !userId) throw new Error('Sign in required to create a project.');
      return createProject(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useUpdateProject(
  organizationId: string | undefined,
  projectId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      input,
      previousStatus,
    }: {
      input: UpdateProjectInput;
      previousStatus?: string;
    }) => {
      if (!organizationId || !projectId || !userId) {
        throw new Error('Sign in required to update a project.');
      }
      return updateProject(organizationId, projectId, userId, input, previousStatus);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useChangeProjectStatus(
  organizationId: string | undefined,
  projectId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      oldStatus,
      nextStatus,
    }: {
      oldStatus: ProjectStatus;
      nextStatus: ProjectStatus;
    }) => {
      if (!organizationId || !projectId || !userId) {
        throw new Error('Sign in required to change project status.');
      }
      return changeProjectStatus(organizationId, projectId, userId, oldStatus, nextStatus);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useSyncProjectMembers(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userIds: string[]) => {
      if (!organizationId || !projectId) {
        throw new Error('Workspace not loaded yet.');
      }
      return syncProjectMembers(organizationId, projectId, userIds);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
    },
  });
}

/* ========================================================================== */
/* Deliverable Mutations (Live Progress & Dashboard Invalidation)             */
/* ========================================================================== */

export function useCreateDeliverable(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ input, file }: { input: CreateDeliverableInput; file?: File | null }) => {
      if (!organizationId || !projectId) throw new Error('Workspace not loaded yet.');
      return createDeliverable(organizationId, projectId, input, file);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useUpdateDeliverable(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      deliverableId,
      input,
    }: {
      deliverableId: string;
      input: UpdateDeliverableInput;
    }) => {
      if (!organizationId || !projectId) throw new Error('Workspace not loaded yet.');
      return updateDeliverable(organizationId, deliverableId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useAdvanceDeliverableStatus(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      deliverableId,
      nextStatus,
    }: {
      deliverableId: string;
      nextStatus: ProjectDeliverableStatus;
    }) => {
      if (!organizationId || !projectId) throw new Error('Workspace not loaded yet.');
      return advanceDeliverableStatus(organizationId, deliverableId, nextStatus);
    },
    onMutate: async ({ deliverableId, nextStatus }) => {
      if (!organizationId || !projectId) return { previous: undefined };
      const detailKey = queryKeys.projects.detail(organizationId, projectId);
      await queryClient.cancelQueries({ queryKey: detailKey });
      const previous = queryClient.getQueryData<ProjectDetailData>(detailKey);

      if (previous) {
        const nextDeliverables = previous.deliverables.map((item) =>
          item.id === deliverableId
            ? {
                ...item,
                status: nextStatus,
                delivered_at: nextStatus === 'delivered' ? new Date().toISOString() : null,
              }
            : item,
        );
        queryClient.setQueryData<ProjectDetailData>(detailKey, {
          ...previous,
          deliverables: nextDeliverables,
          progress: calculateDeliverableProgress(nextDeliverables),
        });
      }

      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous && organizationId && projectId) {
        queryClient.setQueryData(
          queryKeys.projects.detail(organizationId, projectId),
          ctx.previous,
        );
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useUploadDeliverableAttachment(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      deliverableId,
      file,
      previousPath,
    }: {
      deliverableId: string;
      file: File;
      previousPath?: string | null;
    }) => {
      if (!organizationId || !projectId) throw new Error('Workspace not loaded yet.');
      return uploadDeliverableAttachment(
        organizationId,
        projectId,
        deliverableId,
        file,
        previousPath,
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
    },
  });
}

export function useDeleteDeliverable(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      deliverableId,
      storagePath,
    }: {
      deliverableId: string;
      storagePath?: string | null;
    }) => {
      if (!organizationId || !projectId) throw new Error('Workspace not loaded yet.');
      return deleteDeliverable(organizationId, deliverableId, storagePath);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

/* ========================================================================== */
/* Milestone Mutations                                                        */
/* ========================================================================== */

export function useCreateMilestone(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateMilestoneInput) => {
      if (!organizationId || !projectId) throw new Error('Workspace not loaded yet.');
      return createMilestone(organizationId, projectId, input);
    },
    onSuccess: () => {
      if (organizationId && projectId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.projects.detail(organizationId, projectId),
        });
      }
    },
  });
}

export function useUpdateMilestone(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      milestoneId,
      input,
    }: {
      milestoneId: string;
      input: UpdateMilestoneInput;
    }) => {
      if (!organizationId || !projectId) throw new Error('Workspace not loaded yet.');
      return updateMilestone(organizationId, milestoneId, input);
    },
    onMutate: async ({ milestoneId, input }) => {
      if (!organizationId || !projectId) return { previous: undefined };
      const detailKey = queryKeys.projects.detail(organizationId, projectId);
      await queryClient.cancelQueries({ queryKey: detailKey });
      const previous = queryClient.getQueryData<ProjectDetailData>(detailKey);

      if (previous && input.status) {
        queryClient.setQueryData<ProjectDetailData>(detailKey, {
          ...previous,
          milestones: previous.milestones.map((m) =>
            m.id === milestoneId
              ? {
                  ...m,
                  title: input.title ?? m.title,
                  description: input.description !== undefined ? input.description : m.description,
                  due_date: input.due_date !== undefined ? input.due_date : m.due_date,
                  status: input.status ?? m.status,
                  completed_at:
                    input.status === 'completed' ? new Date().toISOString() : null,
                }
              : m,
          ),
        });
      }

      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous && organizationId && projectId) {
        queryClient.setQueryData(
          queryKeys.projects.detail(organizationId, projectId),
          ctx.previous,
        );
      }
    },
    onSettled: () => {
      if (organizationId && projectId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.projects.detail(organizationId, projectId),
        });
      }
    },
  });
}

export function useDeleteMilestone(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (milestoneId: string) => {
      if (!organizationId || !projectId) throw new Error('Workspace not loaded yet.');
      return deleteMilestone(organizationId, milestoneId);
    },
    onSuccess: () => {
      if (organizationId && projectId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.projects.detail(organizationId, projectId),
        });
      }
    },
  });
}

/* ========================================================================== */
/* Project Update Mutations                                                   */
/* ========================================================================== */

export function useCreateProjectUpdate(
  organizationId: string | undefined,
  projectId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateProjectUpdateInput) => {
      if (!organizationId || !projectId || !userId) {
        throw new Error('Sign in required to post an update.');
      }
      return createProjectUpdate(organizationId, projectId, userId, input);
    },
    onSuccess: () => {
      if (organizationId && projectId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.projects.detail(organizationId, projectId),
        });
      }
    },
  });
}

export function useDeleteProjectUpdate(
  organizationId: string | undefined,
  projectId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (updateId: string) => {
      if (!organizationId || !projectId) throw new Error('Workspace not loaded yet.');
      return deleteProjectUpdate(organizationId, updateId);
    },
    onSuccess: () => {
      if (organizationId && projectId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.projects.detail(organizationId, projectId),
        });
      }
    },
  });
}
