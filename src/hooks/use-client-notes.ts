import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import {
  clientsKeys,
  logClientsError,
  type ClientItemWriteState,
} from './use-clients-shared';
import { useClientProfileNames, type ProfileName } from './use-client-profiles';

/**
 * Client notes (spec §4): append feed, newest first, plus an optimistic add
 * mutation. Author names come from a separate profiles lookup — non-fatal
 * enrichment (a failure degrades to no author name, logged).
 */

/** Exactly the columns the notes query selects (keep in sync). */
export const CLIENT_NOTE_COLUMNS =
  'id,organization_id,client_id,content,created_by,created_at';

export interface ClientNoteRow {
  id: string;
  organization_id: string;
  client_id: string;
  content: string;
  created_by: string | null;
  created_at: string | null;
}

export interface ClientNoteView extends ClientNoteRow {
  authorName: string | null;
}

export interface ClientNotesState {
  notes: ClientNoteView[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/** Newest first; null created_at sorts last (deterministic client-side). */
function newestFirst(a: ClientNoteRow, b: ClientNoteRow): number {
  return (b.created_at ?? '').localeCompare(a.created_at ?? '');
}

export function useClientNotes(
  organizationId: string | undefined,
  clientId: string | undefined,
): ClientNotesState {
  const notesQuery = useQuery<ClientNoteRow[], Error>({
    queryKey: clientsKeys.notes(organizationId ?? 'unknown', clientId ?? 'unknown'),
    enabled: organizationId !== undefined && clientId !== undefined,
    queryFn: async () => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('client_notes')
          .select(CLIENT_NOTE_COLUMNS)
          .eq('organization_id', organizationId)
          .eq('client_id', clientId);
        if (error) throw error;
        return (data ?? []) as ClientNoteRow[];
      } catch (cause) {
        throw logClientsError('client-notes', cause);
      }
    },
    select: (rows) => [...rows].sort(newestFirst),
  });

  const authorIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of notesQuery.data ?? []) {
      if (row.created_by) ids.add(row.created_by);
    }
    return [...ids].sort();
  }, [notesQuery.data]);

  const profiles = useClientProfileNames(organizationId, authorIds);

  // Names are secondary metadata — notes still render when profiles fail.
  useEffect(() => {
    if (profiles.isError) {
      logClientsError('client-profiles (non-fatal)', profiles.error);
    }
  }, [profiles.isError, profiles.error]);

  const notes = useMemo<ClientNoteView[]>(() => {
    const nameOf = (userId: string | null): string | null => {
      if (!userId) return null;
      const profile: ProfileName | undefined = profiles.data?.[userId];
      return profile?.fullName ?? profile?.email ?? null;
    };
    return (notesQuery.data ?? []).map((row) => ({
      ...row,
      authorName: nameOf(row.created_by),
    }));
  }, [notesQuery.data, profiles.data]);

  const profilesPending =
    authorIds.length > 0 && profiles.isPending && profiles.fetchStatus !== 'idle';

  return {
    notes,
    isLoading: notesQuery.isLoading || profilesPending,
    isError: notesQuery.isError,
    refetch: () => {
      void notesQuery.refetch();
      void profiles.refetch();
    },
  };
}

export interface ClientNoteFormValues {
  content: string;
}

export function useAddClientNote(options: {
  organizationId: string | undefined;
  clientId: string | undefined;
  userId: string | undefined;
  onSuccess?: () => void;
}): ClientItemWriteState & { add: (values: ClientNoteFormValues) => void } {
  const { organizationId, clientId, userId, onSuccess } = options;
  const queryClient = useQueryClient();
  const [inlineError, setInlineError] = useState<string | null>(null);
  const dismissInlineError = useCallback(() => setInlineError(null), []);

  const mutation = useMutation<
    ClientNoteRow,
    Error,
    ClientNoteFormValues,
    { previous: ClientNoteRow[] | undefined; tempId: string }
  >({
    mutationFn: async (values) => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      const { data, error } = await supabase
        .from('client_notes')
        .insert({
          organization_id: organizationId,
          client_id: clientId,
          content: values.content.trim(),
          created_by: userId ?? null,
        })
        .select(CLIENT_NOTE_COLUMNS)
        .single();
      if (error) throw error;
      return data as ClientNoteRow;
    },
    onMutate: async (values) => {
      const key = clientsKeys.notes(organizationId ?? 'unknown', clientId ?? 'unknown');
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ClientNoteRow[]>(key);
      const optimistic: ClientNoteRow = {
        id: `optimistic-${Date.now()}-${Math.round(Math.random() * 1_000_000_000)}`,
        organization_id: organizationId ?? '',
        client_id: clientId ?? '',
        content: values.content.trim(),
        created_by: userId ?? null,
        created_at: new Date().toISOString(),
      };
      queryClient.setQueryData<ClientNoteRow[]>(key, (old) =>
        old ? [...old, optimistic] : [optimistic],
      );
      setInlineError(null);
      return { previous, tempId: optimistic.id };
    },
    onSuccess: (row, _values, context) => {
      queryClient.setQueryData<ClientNoteRow[]>(
        clientsKeys.notes(organizationId ?? 'unknown', clientId ?? 'unknown'),
        (old) => (old ? old.map((entry) => (entry.id === context.tempId ? row : entry)) : [row]),
      );
      onSuccess?.();
    },
    onError: (error, _values, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData<ClientNoteRow[]>(
          clientsKeys.notes(organizationId ?? 'unknown', clientId ?? 'unknown'),
          context.previous,
        );
      }
      logClientsError('add-client-note', error);
      setInlineError("Couldn't add the note — try again.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: clientsKeys.all });
    },
  });

  return {
    add: (values) => mutation.mutate(values),
    isPending: mutation.isPending,
    inlineError,
    dismissInlineError,
  };
}
