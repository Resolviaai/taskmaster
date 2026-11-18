import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { clientsKeys, logClientsError } from './use-clients-shared';

/**
 * Projects for one client (spec §4): `client_id` is nullable in the schema, so
 * only rows explicitly linked to this client are listed. Read-only rows in v1
 * (name, status, due date, priority); `projects` has no deleted_at.
 */

/** Exactly the columns the client-projects query selects (keep in sync). */
export const CLIENT_PROJECT_COLUMNS = 'id,name,status,priority,due_date';

export interface ClientProjectRow {
  id: string;
  name: string;
  status: string;
  priority: string;
  due_date: string | null;
}

export function useClientProjects(organizationId: string | undefined, clientId: string | undefined) {
  return useQuery<ClientProjectRow[], Error>({
    queryKey: clientsKeys.projects(organizationId ?? 'unknown', clientId ?? 'unknown'),
    enabled: organizationId !== undefined && clientId !== undefined,
    queryFn: async () => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('projects')
          .select(CLIENT_PROJECT_COLUMNS)
          .eq('organization_id', organizationId)
          .eq('client_id', clientId)
          .order('due_date', { ascending: true, nullsFirst: false })
          .order('name', { ascending: true });
        if (error) throw error;
        return (data ?? []) as ClientProjectRow[];
      } catch (cause) {
        throw logClientsError('client-projects', cause);
      }
    },
  });
}
