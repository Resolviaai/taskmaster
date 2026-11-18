import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import type { AvailabilityEntryInput } from '@/schemas/availability.schema';
import {
  createAvailabilityEntry,
  deleteAvailabilityEntry,
  listAvailabilityEntries,
  updateAvailabilityEntry,
  type AvailabilityEntryRow,
} from '@/services/availability.service';

export function useAvailabilityEntries(organizationId: string | undefined) {
  return useQuery<AvailabilityEntryRow[], Error>({
    queryKey: queryKeys.availability.entries(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => listAvailabilityEntries(organizationId!),
  });
}

export function useCreateAvailabilityEntry(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AvailabilityEntryInput) => {
      if (!organizationId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return createAvailabilityEntry(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.availability.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.team.all });
    },
  });
}

export function useUpdateAvailabilityEntry(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ entryId, input }: { entryId: string; input: AvailabilityEntryInput }) => {
      if (!organizationId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return updateAvailabilityEntry(organizationId, userId, entryId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.availability.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.team.all });
    },
  });
}

export function useDeleteAvailabilityEntry(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entryId: string) => {
      if (!organizationId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return deleteAvailabilityEntry(organizationId, userId, entryId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.availability.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.team.all });
    },
  });
}
