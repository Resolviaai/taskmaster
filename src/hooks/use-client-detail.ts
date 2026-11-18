import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';
import { clientsKeys, logClientsError } from './use-clients-shared';

/** The full clients row (all columns) — detail header, overview and edit prefill. */
export type ClientDetailRow = Database['public']['Tables']['clients']['Row'];

/**
 * Single client (soft-delete aware): `.is('deleted_at', null)` means a deleted
 * client resolves to data === null while the fetch itself succeeded — the page
 * renders the friendly "This client is deleted" state from exactly that
 * signal (spec §7). `maybeSingle` keeps a bad id from erroring the query.
 */
export function useClientDetail(organizationId: string | undefined, clientId: string | undefined) {
  return useQuery<ClientDetailRow | null, Error>({
    queryKey: clientsKeys.detail(organizationId ?? 'unknown', clientId ?? 'unknown'),
    enabled: organizationId !== undefined && clientId !== undefined,
    queryFn: async () => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('clients')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('id', clientId)
          .is('deleted_at', null)
          .maybeSingle();
        if (error) throw error;
        return data ?? null;
      } catch (cause) {
        throw logClientsError('client-detail', cause);
      }
    },
  });
}
