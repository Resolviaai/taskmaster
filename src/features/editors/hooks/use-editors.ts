import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import type {
  CreateEditorInput,
  CreateEditorPayableInput,
  RecordEditorPayoutInput,
  UpdateEditorInput,
} from '@/schemas/editors.schema';
import {
  cancelEditorPayable,
  createEditor,
  createEditorPayable,
  listEditorPayables,
  listEditors,
  listProjectsForEditors,
  recordEditorPayout,
  updateEditor,
  type ListEditorPayablesFilters,
} from '@/services/editors.service';
import { listAccounts } from '@/services/finance.service';

export function useEditors(organizationId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.editors.list(organizationId ?? 'none'),
    enabled: Boolean(organizationId),
    queryFn: () => listEditors(organizationId!),
  });
}

export function useEditorPayables(
  organizationId: string | undefined,
  filters: ListEditorPayablesFilters = {},
) {
  return useQuery({
    queryKey: queryKeys.editors.payables(
      organizationId ?? 'none',
      filters as Record<string, unknown>,
    ),
    enabled: Boolean(organizationId),
    queryFn: () => listEditorPayables(organizationId!, filters),
  });
}

export function useEditorProjectsLookup(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['editors', 'projects-lookup', organizationId ?? 'none'] as const,
    enabled: Boolean(organizationId),
    queryFn: () => listProjectsForEditors(organizationId!),
    staleTime: 2 * 60_000,
  });
}

export function useEditorAccountsLookup(organizationId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.finance.accounts(organizationId ?? 'none'),
    enabled: Boolean(organizationId),
    queryFn: () => listAccounts(organizationId!),
  });
}

export function useCreateEditor(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEditorInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return createEditor({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.editors.all });
    },
  });
}

export function useUpdateEditor(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateEditorInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return updateEditor({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.editors.all });
    },
  });
}

export function useCreateEditorPayable(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEditorPayableInput) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return createEditorPayable({ organizationId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.editors.all });
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useCancelEditorPayable(organizationId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payableId: string) => {
      if (!organizationId) throw new Error('Workspace session is not ready.');
      return cancelEditorPayable({ organizationId, payableId });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.editors.all });
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

export function useRecordEditorPayout(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordEditorPayoutInput) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready.');
      return recordEditorPayout({ organizationId, userId, input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.editors.all });
      void qc.invalidateQueries({ queryKey: queryKeys.finance.all });
      void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}
