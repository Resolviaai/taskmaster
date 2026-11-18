import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/components/common';
import { normalizeSupabaseError, nowIso, queryKeys } from '@/lib/api';
import type {
  ConvertInboxToResourceInput,
  ConvertInboxToTaskInput,
  CreateInboxItemInput,
  UpdateInboxItemInput,
} from '@/schemas/inbox.schema';
import {
  convertInboxItemToResource,
  convertInboxItemToTask,
  createInboxItem,
  deleteInboxItem,
  fetchInboxWorkspace,
  updateInboxItem,
  type InboxWorkspaceData,
} from '@/services/inbox.service';

export function inboxWorkspaceQueryKey(organizationId: string) {
  return queryKeys.inbox.list(organizationId, { scope: 'workspace' });
}

export function useInboxWorkspace(organizationId: string | undefined) {
  return useQuery<InboxWorkspaceData, Error>({
    queryKey: inboxWorkspaceQueryKey(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      return fetchInboxWorkspace(organizationId);
    },
  });
}

export function useCreateInboxItem(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (input: CreateInboxItemInput) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return createInboxItem({ organizationId, userId, input });
    },
    onSuccess: (created) => {
      toast.success({
        title: 'Captured in Shared Inbox',
        description: created.title,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not capture item',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useUpdateInboxItem(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: {
      itemId: string;
      input: UpdateInboxItemInput;
      silentSuccess?: boolean;
    }) => {
      if (!organizationId) throw new Error('Session is not ready.');
      return updateInboxItem({
        organizationId,
        itemId: params.itemId,
        input: params.input,
      });
    },
    onMutate: async (params) => {
      if (!organizationId) return {};
      const key = inboxWorkspaceQueryKey(organizationId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<InboxWorkspaceData>(key);

      if (previous && params.input.status) {
        queryClient.setQueryData<InboxWorkspaceData>(key, {
          ...previous,
          items: previous.items.map((row) =>
            row.id === params.itemId
              ? { ...row, status: params.input.status!, updated_at: nowIso() }
              : row,
          ),
        });
      }

      return { previous };
    },
    onSuccess: (_row, params) => {
      if (!params.silentSuccess) {
        toast.success('Inbox item updated');
      }
    },
    onError: (err, _params, context) => {
      if (organizationId && context?.previous) {
        queryClient.setQueryData(inboxWorkspaceQueryKey(organizationId), context.previous);
      }
      toast.error({
        title: 'Could not update inbox item',
        description: normalizeSupabaseError(err).message,
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useDeleteInboxItem(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (itemId: string) => {
      if (!organizationId) throw new Error('Session is not ready.');
      await deleteInboxItem({ organizationId, itemId });
    },
    onSuccess: () => {
      toast.success('Inbox item deleted');
      void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not delete item',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useConvertInboxToTask(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (input: ConvertInboxToTaskInput) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return convertInboxItemToTask({ organizationId, userId, input });
    },
    onSuccess: ({ task }) => {
      toast.success({
        title: 'Converted to Task',
        description: task.title,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not convert to task',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useConvertInboxToResource(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (input: ConvertInboxToResourceInput) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return convertInboxItemToResource({ organizationId, userId, input });
    },
    onSuccess: ({ resource }) => {
      toast.success({
        title: 'Saved to Resources',
        description: resource.title,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not save resource',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}
