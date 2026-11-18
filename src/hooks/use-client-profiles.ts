import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { clientsKeys, logClientsError } from './use-clients-shared';

/**
 * Profile display names for user ids (created_by / shared_by / changed_by).
 * PostgREST cannot embed profiles through those plain uuid columns, so this
 * is a two-query merge, keyed by the exact id list — disabled until ids are
 * known. Treat it as non-fatal enrichment: a failure degrades rows to
 * "Unknown"/no-name (logged), it never fails the section on its own.
 */

export interface ProfileName {
  fullName: string | null;
  email: string | null;
}

export function useClientProfileNames(
  organizationId: string | undefined,
  userIds: string[],
): ReturnType<typeof useQuery<Record<string, ProfileName>, Error>> {
  return useQuery<Record<string, ProfileName>, Error>({
    queryKey: clientsKeys.profiles(organizationId ?? 'unknown', userIds.join(',')),
    enabled: organizationId !== undefined && userIds.length > 0,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id,full_name,email')
          .in('id', userIds);
        if (error) throw error;
        const map: Record<string, ProfileName> = {};
        for (const row of data ?? []) {
          map[row.id] = { fullName: row.full_name, email: row.email };
        }
        return map;
      } catch (cause) {
        throw logClientsError('client-profiles', cause);
      }
    },
  });
}
