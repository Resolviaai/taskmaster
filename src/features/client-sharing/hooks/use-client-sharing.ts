import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import type {
  CreateSharedItemInput,
  LogShareEventInput,
  UpdateSharedItemInput,
} from '@/schemas/client-sharing.schema';
import {
  createSharedItem,
  deleteSharedItem,
  listSharedItems,
  listSharingClients,
  logShareEvent,
  updateSharedItem,
  type SharedItemWithContext,
  type SharingClientOption,
} from '@/services/client-sharing.service';

/**
 * TanStack Query hooks for Client Info-Sharing Tracker.
 * Mutations invalidate both `queryKeys.clientSharing.all` and
 * `queryKeys.clients.all` so Client Detail's Sharing Tracker tab stays live.
 */

export function useSharedItems(organizationId: string | undefined) {
  return useQuery<SharedItemWithContext[], Error>({
    queryKey: queryKeys.clientSharing.items(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => listSharedItems(organizationId!),
  });
}

export function useSharingClients(organizationId: string | undefined) {
  return useQuery<SharingClientOption[], Error>({
    queryKey: [...queryKeys.clientSharing.all, 'clients', organizationId ?? 'unknown'] as const,
    enabled: Boolean(organizationId),
    queryFn: () => listSharingClients(organizationId!),
  });
}

export function useCreateSharedItem(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSharedItemInput) => {
      if (!organizationId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return createSharedItem(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clientSharing.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useUpdateSharedItem(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ itemId, input }: { itemId: string; input: UpdateSharedItemInput }) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return updateSharedItem(organizationId, itemId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clientSharing.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useDeleteSharedItem(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (itemId: string) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return deleteSharedItem(organizationId, itemId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clientSharing.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useLogShareEvent(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ itemId, input }: { itemId: string; input: LogShareEventInput }) => {
      if (!organizationId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return logShareEvent(organizationId, itemId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clientSharing.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}
