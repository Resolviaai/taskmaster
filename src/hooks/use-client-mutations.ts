import { useCallback, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';
import {
  blankToNull,
  CLIENT_LIST_COLUMNS,
  clientsKeys,
  ClientListRow,
  ClientStatus,
  logClientsError,
} from './use-clients-shared';

/**
 * Client-level writes (docs/design/pages/clients.md §5): add (optimistic
 * insert), edit (optimistic update), soft delete (`deleted_at`, never touches
 * projects/invoices/payments) and status change — which is deliberately TWO
 * writes, `clients.status` update + `client_status_history` insert, because
 * the app owns both (insert-only history table, no trigger; spec §5).
 *
 * `updated_at` is app-managed (no trigger) so every UPDATE payload sets it.
 * All mutations invalidate the whole `['clients']` prefix plus `['dashboard']`
 * so the Dashboard clients tile re-evaluates from server truth.
 */

export interface ClientFormValues {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  /** Create only — the edit form never touches status (dedicated menu). */
  status: ClientStatus;
  paymentTerms: string;
  industry: string;
  source: string;
}

/** Shared shape of the client write hooks: pending flag + inline failure copy. */
export interface ClientWriteState {
  isPending: boolean;
  inlineError: string | null;
  dismissInlineError: () => void;
}

type ClientDetailRow = Database['public']['Tables']['clients']['Row'];

/** Stable temp id for optimistic rows, replaced by the real row on success. */
function tempId(): string {
  return `optimistic-${Date.now()}-${Math.round(Math.random() * 1_000_000_000)}`;
}

function formInsertPayload(
  organizationId: string,
  userId: string | undefined,
  values: ClientFormValues,
  nowIso: string,
): Database['public']['Tables']['clients']['Insert'] {
  return {
    organization_id: organizationId,
    name: values.name.trim(),
    company_name: blankToNull(values.companyName),
    email: blankToNull(values.email),
    phone: blankToNull(values.phone),
    status: values.status,
    payment_terms: blankToNull(values.paymentTerms),
    industry: blankToNull(values.industry),
    source: blankToNull(values.source),
    created_by: userId ?? null,
    updated_at: nowIso,
  };
}

function formUpdatePayload(
  values: ClientFormValues,
  nowIso: string,
): Database['public']['Tables']['clients']['Update'] {
  return {
    name: values.name.trim(),
    company_name: blankToNull(values.companyName),
    email: blankToNull(values.email),
    phone: blankToNull(values.phone),
    payment_terms: blankToNull(values.paymentTerms),
    industry: blankToNull(values.industry),
    source: blankToNull(values.source),
    updated_at: nowIso,
  };
}

/** Adds a client — optimistic insert into the list cache, rollback on error. */
export function useCreateClient(options: {
  organizationId: string | undefined;
  userId: string | undefined;
  onSuccess?: () => void;
}): ClientWriteState & { create: (values: ClientFormValues) => void } {
  const { organizationId, userId, onSuccess } = options;
  const queryClient = useQueryClient();
  const [inlineError, setInlineError] = useState<string | null>(null);
  const dismissInlineError = useCallback(() => setInlineError(null), []);

  const mutation = useMutation<
    ClientListRow,
    Error,
    ClientFormValues,
    { previous: ClientListRow[] | undefined; tempId: string }
  >({
    mutationFn: async (values) => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      const nowIso = new Date().toISOString();
      const payload = formInsertPayload(organizationId, userId, values, nowIso);
      const { data, error } = await supabase
        .from('clients')
        .insert(payload)
        .select(CLIENT_LIST_COLUMNS)
        .single();
      if (error) throw error;
      return data as ClientListRow;
    },
    onMutate: async (values) => {
      const key = clientsKeys.list(organizationId ?? 'unknown');
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ClientListRow[]>(key);
      const nowIso = new Date().toISOString();
      const optimistic: ClientListRow = {
        id: tempId(),
        organization_id: organizationId ?? '',
        name: values.name.trim(),
        company_name: blankToNull(values.companyName),
        email: blankToNull(values.email),
        phone: blankToNull(values.phone),
        status: values.status,
        created_at: nowIso,
        updated_at: nowIso,
      };
      queryClient.setQueryData<ClientListRow[]>(key, (old) =>
        old ? [...old, optimistic] : [optimistic],
      );
      setInlineError(null);
      return { previous, tempId: optimistic.id };
    },
    onSuccess: (row, _values, context) => {
      // Swap the optimistic row for the real one immediately.
      queryClient.setQueryData<ClientListRow[]>(
        clientsKeys.list(organizationId ?? 'unknown'),
        (old) => (old ? old.map((entry) => (entry.id === context.tempId ? row : entry)) : [row]),
      );
      onSuccess?.();
    },
    onError: (error, _values, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData<ClientListRow[]>(
          clientsKeys.list(organizationId ?? 'unknown'),
          context.previous,
        );
      }
      logClientsError('create-client', error);
      setInlineError("Couldn't add the client — try again.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: clientsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    create: (values) => mutation.mutate(values),
    isPending: mutation.isPending,
    inlineError,
    dismissInlineError,
  };
}

/** Edits a client — optimistic patch of the list + detail caches. */
export function useUpdateClient(options: {
  organizationId: string | undefined;
  userId: string | undefined;
  clientId: string | undefined;
  onSuccess?: () => void;
}): ClientWriteState & { update: (values: ClientFormValues) => void } {
  const { organizationId, clientId, onSuccess } = options;
  const queryClient = useQueryClient();
  const [inlineError, setInlineError] = useState<string | null>(null);
  const dismissInlineError = useCallback(() => setInlineError(null), []);

  const mutation = useMutation<
    void,
    Error,
    ClientFormValues,
    { previousList: ClientListRow[] | undefined; previousDetail: ClientDetailRow | undefined }
  >({
    mutationFn: async (values) => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('clients')
        .update(formUpdatePayload(values, nowIso))
        .eq('id', clientId)
        .eq('organization_id', organizationId);
      if (error) throw error;
    },
    onMutate: async (values) => {
      const listKey = clientsKeys.list(organizationId ?? 'unknown');
      const detailKey = clientsKeys.detail(organizationId ?? 'unknown', clientId ?? 'unknown');
      await queryClient.cancelQueries({ queryKey: listKey });
      await queryClient.cancelQueries({ queryKey: detailKey });
      const previousList = queryClient.getQueryData<ClientListRow[]>(listKey);
      const previousDetail = queryClient.getQueryData<ClientDetailRow>(detailKey);
      const nowIso = new Date().toISOString();
      queryClient.setQueryData<ClientListRow[]>(listKey, (old) =>
        old?.map((entry) =>
          entry.id === clientId
            ? {
                ...entry,
                name: values.name.trim(),
                company_name: blankToNull(values.companyName),
                email: blankToNull(values.email),
                phone: blankToNull(values.phone),
                updated_at: nowIso,
              }
            : entry,
        ),
      );
      queryClient.setQueryData<ClientDetailRow>(detailKey, (old) =>
        old
          ? {
              ...old,
              ...formUpdatePayload(values, nowIso),
            }
          : old,
      );
      setInlineError(null);
      return { previousList, previousDetail };
    },
    onError: (error, _values, context) => {
      if (context?.previousList !== undefined) {
        queryClient.setQueryData<ClientListRow[]>(
          clientsKeys.list(organizationId ?? 'unknown'),
          context.previousList,
        );
      }
      if (context?.previousDetail !== undefined) {
        queryClient.setQueryData<ClientDetailRow>(
          clientsKeys.detail(organizationId ?? 'unknown', clientId ?? 'unknown'),
          context.previousDetail,
        );
      }
      logClientsError('update-client', error);
      setInlineError("Couldn't save the changes — try again.");
    },
    onSuccess: () => {
      onSuccess?.();
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: clientsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    update: (values) => mutation.mutate(values),
    isPending: mutation.isPending,
    inlineError,
    dismissInlineError,
  };
}

/**
 * Soft delete: sets `deleted_at` so the client vanishes from every list while
 * its projects, invoices and payments remain untouched (spec §5). The page
 * navigates back to /clients via the onSuccess callback.
 */
export function useDeleteClient(options: {
  organizationId: string | undefined;
  clientId: string | undefined;
  onSuccess?: () => void;
}): ClientWriteState & { remove: () => void } {
  const { organizationId, clientId, onSuccess } = options;
  const queryClient = useQueryClient();
  const [inlineError, setInlineError] = useState<string | null>(null);
  const dismissInlineError = useCallback(() => setInlineError(null), []);

  const mutation = useMutation<void, Error, void, { previousList: ClientListRow[] | undefined }>({
    mutationFn: async () => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('clients')
        .update({ deleted_at: nowIso, updated_at: nowIso })
        .eq('id', clientId)
        .eq('organization_id', organizationId);
      if (error) throw error;
    },
    onMutate: async () => {
      const key = clientsKeys.list(organizationId ?? 'unknown');
      await queryClient.cancelQueries({ queryKey: key });
      const previousList = queryClient.getQueryData<ClientListRow[]>(key);
      queryClient.setQueryData<ClientListRow[]>(key, (old) =>
        old ? old.filter((entry) => entry.id !== clientId) : old,
      );
      setInlineError(null);
      return { previousList };
    },
    onError: (error, _variables, context) => {
      if (context?.previousList !== undefined) {
        queryClient.setQueryData<ClientListRow[]>(
          clientsKeys.list(organizationId ?? 'unknown'),
          context.previousList,
        );
      }
      logClientsError('delete-client', error);
      setInlineError("Couldn't delete the client — try again.");
    },
    onSuccess: () => {
      onSuccess?.();
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: clientsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    remove: () => mutation.mutate(),
    isPending: mutation.isPending,
    inlineError,
    dismissInlineError,
  };
}

/**
 * Status change = TWO sequential writes (update + history insert). If the
 * history insert fails after the update applied, the onSettled invalidation
 * still refreshes to server truth — the UI never shows a status the DB
 * doesn't have.
 */
export function useChangeClientStatus(options: {
  organizationId: string | undefined;
  userId: string | undefined;
  clientId: string | undefined;
  onSuccess?: () => void;
}): ClientWriteState & { change: (input: { from: string; to: ClientStatus }) => void } {
  const { organizationId, userId, clientId, onSuccess } = options;
  const queryClient = useQueryClient();
  const [inlineError, setInlineError] = useState<string | null>(null);
  const dismissInlineError = useCallback(() => setInlineError(null), []);

  const mutation = useMutation<
    void,
    Error,
    { from: string; to: ClientStatus },
    { previousList: ClientListRow[] | undefined; previousDetail: ClientDetailRow | undefined }
  >({
    mutationFn: async (variables) => {
      if (!organizationId || !clientId) throw new Error('Client is not loaded yet.');
      const nowIso = new Date().toISOString();
      const { error: updateError } = await supabase
        .from('clients')
        .update({ status: variables.to, updated_at: nowIso })
        .eq('id', clientId)
        .eq('organization_id', organizationId);
      if (updateError) throw updateError;
      const { error: historyError } = await supabase
        .from('client_status_history')
        .insert({
          organization_id: organizationId,
          client_id: clientId,
          old_status: variables.from,
          new_status: variables.to,
          changed_by: userId ?? null,
        });
      if (historyError) throw historyError;
    },
    onMutate: async (variables) => {
      const listKey = clientsKeys.list(organizationId ?? 'unknown');
      const detailKey = clientsKeys.detail(organizationId ?? 'unknown', clientId ?? 'unknown');
      await queryClient.cancelQueries({ queryKey: listKey });
      await queryClient.cancelQueries({ queryKey: detailKey });
      const previousList = queryClient.getQueryData<ClientListRow[]>(listKey);
      const previousDetail = queryClient.getQueryData<ClientDetailRow>(detailKey);
      queryClient.setQueryData<ClientListRow[]>(listKey, (old) =>
        old?.map((entry) =>
          entry.id === clientId ? { ...entry, status: variables.to, updated_at: new Date().toISOString() } : entry,
        ),
      );
      queryClient.setQueryData<ClientDetailRow>(detailKey, (old) =>
        old ? { ...old, status: variables.to, updated_at: new Date().toISOString() } : old,
      );
      setInlineError(null);
      return { previousList, previousDetail };
    },
    onError: (error, _variables, context) => {
      if (context?.previousList !== undefined) {
        queryClient.setQueryData<ClientListRow[]>(
          clientsKeys.list(organizationId ?? 'unknown'),
          context.previousList,
        );
      }
      if (context?.previousDetail !== undefined) {
        queryClient.setQueryData<ClientDetailRow>(
          clientsKeys.detail(organizationId ?? 'unknown', clientId ?? 'unknown'),
          context.previousDetail,
        );
      }
      logClientsError('change-client-status', error);
      setInlineError("Couldn't change the status — try again.");
    },
    onSuccess: () => {
      onSuccess?.();
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: clientsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  return {
    change: (input) => mutation.mutate(input),
    isPending: mutation.isPending,
    inlineError,
    dismissInlineError,
  };
}
