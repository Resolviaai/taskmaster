import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import {
  CLIENT_LIST_COLUMNS,
  clientsKeys,
  ClientListRow,
  compareClients,
  logClientsError,
} from './use-clients-shared';

/**
 * Clients list (docs/design/pages/clients.md §8 query shapes): ONE query for
 * the whole org — soft-deleted clients excluded, every displayed column
 * selected, sorted client-side active → prospect → paused → completed → lost,
 * alphabetical within groups. Chip counts derive from the same loaded rows
 * (exact while the list is complete; the org is tiny), and search/status
 * filtering happens client-side over it — one pattern, decided at
 * implementation (spec §5).
 */
export function useClientsList(organizationId: string | undefined) {
  return useQuery<ClientListRow[], Error>({
    queryKey: clientsKeys.list(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('clients')
          .select(CLIENT_LIST_COLUMNS)
          .eq('organization_id', organizationId)
          .is('deleted_at', null);
        if (error) throw error;
        return (data ?? []) as ClientListRow[];
      } catch (cause) {
        throw logClientsError('clients-list', cause);
      }
    },
    select: (rows) => [...rows].sort(compareClients),
  });
}
