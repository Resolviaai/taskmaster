import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { clientsKeys, logClientsError } from './use-clients-shared';
import { useClientProfileNames } from './use-client-profiles';

/**
 * Client status timeline (spec §4): newest first, "old → new, by whom, when".
 * The table is insert-only (RLS blocks update/delete) and every row here was
 * written by the app's own status-change action. Changed-by names come from a
 * separate profiles lookup — non-fatal enrichment (degrades to "Unknown").
 */

/** Exactly the columns the status-history query selects (keep in sync). */
export const CLIENT_STATUS_HISTORY_COLUMNS =
  'id,organization_id,client_id,old_status,new_status,changed_by,created_at';

export interface ClientStatusHistoryRow {
  id: string;
  organization_id: string;
  client_id: string;
  old_status: string | null;
  new_status: string;
  changed_by: string | null;
  created_at: string | null;
}

export interface ClientStatusHistoryView extends ClientStatusHistoryRow {
  changedByName: string | null;
}

export interface ClientStatusHistoryState {
  rows: ClientStatusHistoryView[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/** Newest first; null created_at sorts last (deterministic client-side). */
function newestFirst(a: ClientStatusHistoryRow, b: ClientStatusHistoryRow): number {
  return (b.created_at ?? '').localeCompare(a.created_at ?? '');
}

export function useClientStatusHistory(
  organizationId: string | undefined,
  clientId: string | undefined,
): ClientStatusHistoryState {
  const historyQuery = useQuery<ClientStatusHistoryRow[], Error>({
    queryKey: clientsKeys.statusHistory(organizationId ?? 'unknown', clientId ?? 'unknown'),
    enabled: organizationId !== undefined && clientId !== undefined,
    queryFn: async () => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('client_status_history')
          .select(CLIENT_STATUS_HISTORY_COLUMNS)
          .eq('organization_id', organizationId)
          .eq('client_id', clientId);
        if (error) throw error;
        return (data ?? []) as ClientStatusHistoryRow[];
      } catch (cause) {
        throw logClientsError('client-history', cause);
      }
    },
    select: (rows) => [...rows].sort(newestFirst),
  });

  const changerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of historyQuery.data ?? []) {
      if (row.changed_by) ids.add(row.changed_by);
    }
    return [...ids].sort();
  }, [historyQuery.data]);

  const profiles = useClientProfileNames(organizationId, changerIds);

  // Names are secondary metadata — timeline still renders when profiles fail.
  useEffect(() => {
    if (profiles.isError) {
      logClientsError('client-profiles (non-fatal)', profiles.error);
    }
  }, [profiles.isError, profiles.error]);

  const rows = useMemo<ClientStatusHistoryView[]>(() => {
    return (historyQuery.data ?? []).map((row) => {
      const profile = row.changed_by ? profiles.data?.[row.changed_by] : undefined;
      return {
        ...row,
        changedByName: profile?.fullName ?? profile?.email ?? null,
      };
    });
  }, [historyQuery.data, profiles.data]);

  const profilesPending =
    changerIds.length > 0 && profiles.isPending && profiles.fetchStatus !== 'idle';

  return {
    rows,
    isLoading: historyQuery.isLoading || profilesPending,
    isError: historyQuery.isError,
    refetch: () => {
      void historyQuery.refetch();
      void profiles.refetch();
    },
  };
}
