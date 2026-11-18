import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { clientsKeys, logClientsError } from './use-clients-shared';
import { useClientProfileNames } from './use-client-profiles';

/**
 * Info-sharing tracker data for one client (spec §4, read-only in v1 — the
 * Info-Sharing module owns write flows later). Three chained reads:
 * items → events (`.in('shared_item_id', …)`) → recipients
 * (`.in('share_event_id', …)`), merged client-side into per-item views with
 * the LATEST event (channel, when, by whom) and that event's recipient count.
 * Event/recipient chains use placeholder keys + enabled guards until ids are
 * known; a recipients failure is an honest section error (never a fake zero
 * count). Profile names are non-fatal enrichment.
 */

/** Exactly the columns the sharing-items query selects (keep in sync). */
export const CLIENT_SHARED_ITEM_COLUMNS =
  'id,organization_id,client_id,title,description,information_type,current_version,status,created_at';

export interface ClientSharedItemRow {
  id: string;
  organization_id: string;
  client_id: string;
  title: string;
  description: string | null;
  information_type: string | null;
  current_version: string | null;
  status: string;
  created_at: string | null;
}

interface ShareEventRecord {
  id: string;
  shared_item_id: string;
  channel: string | null;
  shared_by: string | null;
  shared_at: string | null;
}

export interface SharedItemView {
  item: ClientSharedItemRow;
  latestEvent: {
    channel: string | null;
    sharedAt: string | null;
    sharedByName: string | null;
    recipientCount: number;
  } | null;
}

export interface ClientSharingState {
  items: SharedItemView[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

export function useClientSharing(
  organizationId: string | undefined,
  clientId: string | undefined,
): ClientSharingState {
  const itemsQuery = useQuery<ClientSharedItemRow[], Error>({
    queryKey: clientsKeys.sharingItems(organizationId ?? 'unknown', clientId ?? 'unknown'),
    enabled: organizationId !== undefined && clientId !== undefined,
    queryFn: async () => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('client_shared_items')
          .select(CLIENT_SHARED_ITEM_COLUMNS)
          .eq('organization_id', organizationId)
          .eq('client_id', clientId)
          .order('created_at', { ascending: false, nullsFirst: false });
        if (error) throw error;
        return (data ?? []) as ClientSharedItemRow[];
      } catch (cause) {
        throw logClientsError('client-sharing-items', cause);
      }
    },
  });

  const itemIds = useMemo(() => (itemsQuery.data ?? []).map((item) => item.id), [itemsQuery.data]);
  const itemsKey = itemIds.length === 0 ? 'none' : itemIds.join(',');

  const eventsQuery = useQuery<ShareEventRecord[], Error>({
    queryKey: clientsKeys.shareEvents(organizationId ?? 'unknown', clientId ?? 'unknown', itemsKey),
    enabled: organizationId !== undefined && itemIds.length > 0,
    queryFn: async () => {
      if (!organizationId || itemIds.length === 0) throw new Error('Items are not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('client_share_events')
          .select('id,organization_id,shared_item_id,channel,version_shared,notes,shared_by,shared_at')
          .eq('organization_id', organizationId)
          .in('shared_item_id', itemIds);
        if (error) throw error;
        return (data ?? []) as ShareEventRecord[];
      } catch (cause) {
        throw logClientsError('client-share-events', cause);
      }
    },
  });

  const eventIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of eventsQuery.data ?? []) ids.add(row.id);
    return [...ids].sort();
  }, [eventsQuery.data]);
  const eventsKey = eventIds.length === 0 ? 'none' : eventIds.join(',');

  const recipientsQuery = useQuery<Array<{ id: string; share_event_id: string }>, Error>({
    queryKey: clientsKeys.shareRecipients(
      organizationId ?? 'unknown',
      clientId ?? 'unknown',
      eventsKey,
    ),
    enabled: organizationId !== undefined && eventIds.length > 0,
    queryFn: async () => {
      if (!organizationId || eventIds.length === 0) throw new Error('Events are not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('client_share_recipients')
          .select('id,share_event_id')
          .eq('organization_id', organizationId)
          .in('share_event_id', eventIds);
        if (error) throw error;
        return (data ?? []) as Array<{ id: string; share_event_id: string }>;
      } catch (cause) {
        throw logClientsError('client-share-recipients', cause);
      }
    },
  });

  // Latest event per item: shared_at desc (nulls last), ties by id desc.
  const latestByItem = useMemo(() => {
    const map = new Map<string, ShareEventRecord>();
    const events = [...(eventsQuery.data ?? [])].sort((a, b) => {
      const aKey = a.shared_at ?? '';
      const bKey = b.shared_at ?? '';
      if (aKey !== bKey) return bKey.localeCompare(aKey);
      return b.id.localeCompare(a.id);
    });
    for (const event of events) {
      if (!map.has(event.shared_item_id)) map.set(event.shared_item_id, event);
    }
    return map;
  }, [eventsQuery.data]);

  const recipientCountByEvent = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of recipientsQuery.data ?? []) {
      map.set(row.share_event_id, (map.get(row.share_event_id) ?? 0) + 1);
    }
    return map;
  }, [recipientsQuery.data]);

  const profileIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of eventsQuery.data ?? []) {
      if (row.shared_by) ids.add(row.shared_by);
    }
    return [...ids].sort();
  }, [eventsQuery.data]);
  const profiles = useClientProfileNames(organizationId, profileIds);

  // Names are secondary metadata — items still render when profiles fail.
  useEffect(() => {
    if (profiles.isError) {
      logClientsError('client-profiles (non-fatal)', profiles.error);
    }
  }, [profiles.isError, profiles.error]);

  const items = useMemo<SharedItemView[]>(() => {
    return (itemsQuery.data ?? []).map((item) => {
      const event = latestByItem.get(item.id);
      if (!event) return { item, latestEvent: null };
      const profile = event.shared_by ? profiles.data?.[event.shared_by] : undefined;
      return {
        item,
        latestEvent: {
          channel: event.channel,
          sharedAt: event.shared_at,
          sharedByName: profile?.fullName ?? profile?.email ?? null,
          recipientCount: recipientCountByEvent.get(event.id) ?? 0,
        },
      };
    });
  }, [itemsQuery.data, latestByItem, recipientCountByEvent, profiles.data]);

  const eventsPending =
    itemIds.length > 0 && eventsQuery.isPending && eventsQuery.fetchStatus !== 'idle';
  const recipientsPending =
    eventIds.length > 0 && recipientsQuery.isPending && recipientsQuery.fetchStatus !== 'idle';
  const profilesPending =
    profileIds.length > 0 && profiles.isPending && profiles.fetchStatus !== 'idle';

  return {
    items,
    isLoading: itemsQuery.isLoading || eventsPending || recipientsPending || profilesPending,
    isError: itemsQuery.isError || eventsQuery.isError || recipientsQuery.isError,
    refetch: () => {
      void itemsQuery.refetch();
      void eventsQuery.refetch();
      void recipientsQuery.refetch();
      void profiles.refetch();
    },
  };
}
