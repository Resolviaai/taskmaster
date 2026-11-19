import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '@/hooks/use-session';
import { createApiKey, listApiKeys, revokeApiKey } from '../services/api-keys.service';
import type { CreateApiKeyInput, GeneratedKeyResult } from '../schemas/api-keys.schema';

const QUERY_KEY = ['settings', 'api-keys'];

export function useApiKeys() {
  const { user } = useSession();
  const userId = user?.id;

  return useQuery({
    queryKey: [...QUERY_KEY, userId],
    queryFn: () => (userId ? listApiKeys(userId) : Promise.resolve([])),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

export function useCreateApiKey() {
  const queryClient = useQueryClient();
  const { user, organization } = useSession();
  const userId = user?.id;
  const organizationId = organization?.id;

  return useMutation({
    mutationFn: (input: CreateApiKeyInput): Promise<GeneratedKeyResult> => {
      if (!userId || !organizationId) {
        throw new Error('You must be signed in to generate an API key.');
      }
      return createApiKey(input, userId, organizationId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

export function useRevokeApiKey() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (keyId: string) => revokeApiKey(keyId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}
