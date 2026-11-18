import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import type {
  ClientStatusChangeInput,
  CreateClientContactInput,
  CreateClientInput,
  CreateClientNoteInput,
  CreateClientRateInput,
  UpdateClientInput,
} from '@/schemas/clients.schema';
import type { ClientStatus } from '@/schemas/enums';
import {
  changeClientStatus,
  createClient,
  createClientContact,
  createClientNote,
  createClientRate,
  deleteClientContact,
  getClientById,
  getClientHubData,
  listClientsWithProjects,
  setPrimaryClientContact,
  softDeleteClient,
  updateClient,
  type ClientHubData,
  type ClientListItem,
  type ClientLookupResult,
} from '@/services/clients.service';

/**
 * TanStack Query hooks for Clients CRM.
 * All mutations invalidate `queryKeys.clients.all` and (when client counts/names
 * change) `queryKeys.dashboard.all` so Dashboard tiles stay synchronized.
 */

export function useClientsList(organizationId: string | undefined) {
  return useQuery<ClientListItem[], Error>({
    queryKey: queryKeys.clients.list(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => listClientsWithProjects(organizationId!),
  });
}

export function useClientDetail(
  organizationId: string | undefined,
  clientId: string | undefined,
) {
  return useQuery<ClientLookupResult, Error>({
    queryKey: queryKeys.clients.detail(organizationId ?? 'unknown', clientId ?? 'unknown'),
    enabled: Boolean(organizationId && clientId),
    queryFn: () => getClientById(organizationId!, clientId!),
  });
}

export function useClientHubData(
  organizationId: string | undefined,
  clientId: string | undefined,
  enabled = true,
) {
  return useQuery<ClientHubData, Error>({
    queryKey: [...queryKeys.clients.detail(organizationId ?? 'unknown', clientId ?? 'unknown'), 'hub'] as const,
    enabled: Boolean(organizationId && clientId && enabled),
    queryFn: () => getClientHubData(organizationId!, clientId!),
  });
}

export function useCreateClient(organizationId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateClientInput) => {
      if (!organizationId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return createClient(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useUpdateClient(
  organizationId: string | undefined,
  clientId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      input,
      previousStatus,
    }: {
      input: UpdateClientInput;
      previousStatus?: ClientStatus;
    }) => {
      if (!organizationId || !clientId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return updateClient(organizationId, clientId, userId, input, previousStatus);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useChangeClientStatus(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      clientId,
      input,
    }: {
      clientId: string;
      input: ClientStatusChangeInput;
    }) => {
      if (!organizationId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return changeClientStatus(organizationId, clientId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useSoftDeleteClient(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (clientId: string) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return softDeleteClient(organizationId, clientId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useCreateClientContact(
  organizationId: string | undefined,
  clientId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateClientContactInput) => {
      if (!organizationId || !clientId) {
        throw new Error('Your workspace session is still loading.');
      }
      return createClientContact(organizationId, clientId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useSetPrimaryClientContact(
  organizationId: string | undefined,
  clientId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (contactId: string) => {
      if (!organizationId || !clientId) {
        throw new Error('Your workspace session is still loading.');
      }
      return setPrimaryClientContact(organizationId, clientId, contactId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useDeleteClientContact(
  organizationId: string | undefined,
  clientId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (contactId: string) => {
      if (!organizationId || !clientId) {
        throw new Error('Your workspace session is still loading.');
      }
      return deleteClientContact(organizationId, clientId, contactId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useCreateClientNote(
  organizationId: string | undefined,
  clientId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateClientNoteInput) => {
      if (!organizationId || !clientId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return createClientNote(organizationId, clientId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}

export function useCreateClientRate(
  organizationId: string | undefined,
  clientId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateClientRateInput) => {
      if (!organizationId || !clientId) {
        throw new Error('Your workspace session is still loading.');
      }
      return createClientRate(organizationId, clientId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.clients.all });
    },
  });
}
