import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import type {
  CreateResourceCategoryInput,
  CreateResourceCollectionInput,
  CreateResourceInput,
  UpdateResourceInput,
} from '@/schemas/resources.schema';
import {
  createResource,
  createResourceCategory,
  createResourceCollection,
  deleteResource,
  deleteResourceCategory,
  deleteResourceCollection,
  listResourcesWorkspace,
  setResourceArchived,
  toggleResourceFavorite,
  updateResource,
  type ResourcesWorkspaceData,
} from '@/services/resources.service';

/**
 * TanStack Query hooks for Saved Links & Resources.
 * Includes optimistic `is_favorite` star toggle with rollback on failure.
 */

export function useResourcesWorkspace(organizationId: string | undefined) {
  return useQuery<ResourcesWorkspaceData, Error>({
    queryKey: queryKeys.resources.list(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => listResourcesWorkspace(organizationId!),
  });
}

export function useCreateResource(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateResourceInput) => {
      if (!organizationId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return createResource(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
    },
  });
}

export function useUpdateResource(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ resourceId, input }: { resourceId: string; input: UpdateResourceInput }) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return updateResource(organizationId, resourceId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
    },
  });
}

/**
 * Optimistic `is_favorite` star toggle:
 * Snapshots cache → patches immediately → rolls back on error → invalidates on settle.
 */
export function useToggleResourceFavorite(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ resourceId, isFavorite }: { resourceId: string; isFavorite: boolean }) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return toggleResourceFavorite(organizationId, resourceId, isFavorite);
    },
    onMutate: async ({ resourceId, isFavorite }) => {
      if (!organizationId) return { previous: undefined };
      const key = queryKeys.resources.list(organizationId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ResourcesWorkspaceData>(key);

      if (previous) {
        queryClient.setQueryData<ResourcesWorkspaceData>(key, {
          ...previous,
          resources: previous.resources.map((res) =>
            res.id === resourceId ? { ...res, is_favorite: isFavorite } : res,
          ),
        });
      }

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (organizationId && context?.previous) {
        queryClient.setQueryData(queryKeys.resources.list(organizationId), context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
    },
  });
}

export function useArchiveResource(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ resourceId, archived }: { resourceId: string; archived: boolean }) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return setResourceArchived(organizationId, resourceId, archived);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
    },
  });
}

export function useDeleteResource(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (resourceId: string) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return deleteResource(organizationId, resourceId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
    },
  });
}

export function useCreateResourceCategory(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateResourceCategoryInput) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return createResourceCategory(organizationId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
    },
  });
}

export function useDeleteResourceCategory(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (categoryId: string) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return deleteResourceCategory(organizationId, categoryId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
    },
  });
}

export function useCreateResourceCollection(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateResourceCollectionInput) => {
      if (!organizationId || !userId) {
        throw new Error('Your workspace session is still loading.');
      }
      return createResourceCollection(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
    },
  });
}

export function useDeleteResourceCollection(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (collectionId: string) => {
      if (!organizationId) {
        throw new Error('Your workspace session is still loading.');
      }
      return deleteResourceCollection(organizationId, collectionId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.resources.all });
    },
  });
}
