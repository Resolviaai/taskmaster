import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import {
  blankToNull,
  clientsKeys,
  logClientsError,
  type ClientItemWriteState,
} from './use-clients-shared';

/**
 * Client contacts (spec §4): list with primary contacts first, plus an
 * optimistic add mutation. v1 is add-only — no edit/delete of contacts.
 */

/** Exactly the columns the contacts query selects (keep in sync). */
export const CLIENT_CONTACT_COLUMNS =
  'id,organization_id,client_id,name,email,phone,designation,is_primary,created_at';

export interface ClientContactRow {
  id: string;
  organization_id: string;
  client_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  designation: string | null;
  is_primary: boolean | null;
  created_at: string | null;
}

export function useClientContacts(organizationId: string | undefined, clientId: string | undefined) {
  return useQuery<ClientContactRow[], Error>({
    queryKey: clientsKeys.contacts(organizationId ?? 'unknown', clientId ?? 'unknown'),
    enabled: organizationId !== undefined && clientId !== undefined,
    queryFn: async () => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      try {
        const { data, error } = await supabase
          .from('client_contacts')
          .select(CLIENT_CONTACT_COLUMNS)
          .eq('organization_id', organizationId)
          .eq('client_id', clientId)
          .order('is_primary', { ascending: false, nullsFirst: false })
          .order('name', { ascending: true });
        if (error) throw error;
        return (data ?? []) as ClientContactRow[];
      } catch (cause) {
        throw logClientsError('client-contacts', cause);
      }
    },
  });
}

export interface ClientContactFormValues {
  name: string;
  email: string;
  phone: string;
  designation: string;
  isPrimary: boolean;
}

function tempId(): string {
  return `optimistic-${Date.now()}-${Math.round(Math.random() * 1_000_000_000)}`;
}

export function useAddClientContact(options: {
  organizationId: string | undefined;
  clientId: string | undefined;
  onSuccess?: () => void;
}): ClientItemWriteState & { add: (values: ClientContactFormValues) => void } {
  const { organizationId, clientId, onSuccess } = options;
  const queryClient = useQueryClient();
  const [inlineError, setInlineError] = useState<string | null>(null);
  const dismissInlineError = useCallback(() => setInlineError(null), []);

  const mutation = useMutation<
    ClientContactRow,
    Error,
    ClientContactFormValues,
    { previous: ClientContactRow[] | undefined; tempId: string }
  >({
    mutationFn: async (values) => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      const { data, error } = await supabase
        .from('client_contacts')
        .insert({
          organization_id: organizationId,
          client_id: clientId,
          name: values.name.trim(),
          email: blankToNull(values.email),
          phone: blankToNull(values.phone),
          designation: blankToNull(values.designation),
          is_primary: values.isPrimary,
        })
        .select(CLIENT_CONTACT_COLUMNS)
        .single();
      if (error) throw error;
      return data as ClientContactRow;
    },
    onMutate: async (values) => {
      const key = clientsKeys.contacts(organizationId ?? 'unknown', clientId ?? 'unknown');
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ClientContactRow[]>(key);
      const optimistic: ClientContactRow = {
        id: tempId(),
        organization_id: organizationId ?? '',
        client_id: clientId ?? '',
        name: values.name.trim(),
        email: blankToNull(values.email),
        phone: blankToNull(values.phone),
        designation: blankToNull(values.designation),
        is_primary: values.isPrimary,
        created_at: new Date().toISOString(),
      };
      queryClient.setQueryData<ClientContactRow[]>(key, (old) =>
        old ? [...old, optimistic] : [optimistic],
      );
      setInlineError(null);
      return { previous, tempId: optimistic.id };
    },
    onSuccess: (row, _values, context) => {
      queryClient.setQueryData<ClientContactRow[]>(
        clientsKeys.contacts(organizationId ?? 'unknown', clientId ?? 'unknown'),
        (old) => (old ? old.map((entry) => (entry.id === context.tempId ? row : entry)) : [row]),
      );
      onSuccess?.();
    },
    onError: (error, _values, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData<ClientContactRow[]>(
          clientsKeys.contacts(organizationId ?? 'unknown', clientId ?? 'unknown'),
          context.previous,
        );
      }
      logClientsError('add-client-contact', error);
      setInlineError("Couldn't add the contact — try again.");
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
