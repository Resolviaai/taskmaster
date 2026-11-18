import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import type {
  CreateVaultItemInput,
  UpdateVaultItemInput,
  VaultAccessAction,
} from '@/schemas/vault.schema';
import {
  createVaultItem,
  getVaultItemDetail,
  listVaultItems,
  logVaultAccess,
  updateVaultItem,
  type VaultItemDetail,
  type VaultItemListEntry,
} from '@/services/vault.service';

export function useVaultItems(organizationId: string | undefined) {
  return useQuery<VaultItemListEntry[], Error>({
    queryKey: queryKeys.vault.list(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listVaultItems(organizationId);
    },
  });
}

export function useVaultItemDetail(
  organizationId: string | undefined,
  itemId: string | undefined,
) {
  return useQuery<VaultItemDetail, Error>({
    queryKey: queryKeys.vault.detail(organizationId ?? 'unknown', itemId ?? 'unknown'),
    enabled: Boolean(organizationId && itemId),
    queryFn: () => {
      if (!organizationId || !itemId) throw new Error('Vault item identifier missing.');
      return getVaultItemDetail(organizationId, itemId);
    },
  });
}

export function useCreateVaultItem(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateVaultItemInput) => {
      if (!organizationId || !userId) throw new Error('Sign in required.');
      return createVaultItem(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.vault.all });
    },
  });
}

export function useUpdateVaultItem(
  organizationId: string | undefined,
  itemId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateVaultItemInput) => {
      if (!organizationId || !itemId || !userId) throw new Error('Sign in required.');
      return updateVaultItem(organizationId, itemId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.vault.all });
    },
  });
}

export function useLogVaultAccess(
  organizationId: string | undefined,
  itemId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (action: VaultAccessAction) => {
      if (!organizationId || !itemId || !userId) throw new Error('Sign in required.');
      return logVaultAccess(organizationId, itemId, userId, action);
    },
    onSuccess: () => {
      if (organizationId && itemId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.vault.detail(organizationId, itemId),
        });
      }
    },
  });
}
