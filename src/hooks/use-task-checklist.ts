import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import {
  TASK_CHECKLIST_ITEMS_LIMIT,
  logTaskError,
  tempRowId,
  taskKeys,
  type TaskChecklistItemRow,
  type TaskChecklistRow,
} from './use-tasks-shared';

/**
 * Task checklist (docs/design/pages/tasks.md §4): v1 lazily ensures ONE
 * checklist titled "Checklist" per task — it is created on the first item
 * add, never upfront, so empty tasks carry zero checklist rows.
 *
 * Items are NOT historical records: toggles update in place (completed_by/
 * completed_at stamps) and remove hard-DELETEs the row (spec decision).
 */

export interface TaskChecklistState {
  checklist: TaskChecklistRow | null;
  items: TaskChecklistItemRow[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

interface ChecklistCache {
  checklist: TaskChecklistRow | null;
  items: TaskChecklistItemRow[];
}

export function useTaskChecklist(
  organizationId: string | undefined,
  taskId: string | undefined,
): TaskChecklistState {
  const query = useQuery<ChecklistCache, Error>({
    queryKey: taskKeys.checklist(organizationId ?? 'unknown', taskId ?? 'unknown'),
    enabled: organizationId !== undefined && taskId !== undefined,
    queryFn: async () => {
      if (!organizationId || !taskId) throw new Error('Task is not selected yet.');
      try {
        const { data: checklists, error: listError } = await supabase
          .from('task_checklists')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('task_id', taskId)
          .order('sort_order', { ascending: true, nullsFirst: true });
        if (listError) throw listError;
        const checklist = (checklists ?? [])[0] ?? null;
        if (checklist === null) return { checklist: null, items: [] };

        const { data: items, error: itemsError } = await supabase
          .from('task_checklist_items')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('checklist_id', checklist.id)
          .order('sort_order', { ascending: true, nullsFirst: true })
          .limit(TASK_CHECKLIST_ITEMS_LIMIT);
        if (itemsError) throw itemsError;
        return { checklist, items: items ?? [] };
      } catch (cause) {
        throw logTaskError('task-checklist', cause);
      }
    },
  });

  return {
    checklist: query.data?.checklist ?? null,
    items: query.data?.items ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: () => void query.refetch(),
  };
}

/* ------------------------------------------------------------------ */
/* Add item (creates the checklist on first add)                        */
/* ------------------------------------------------------------------ */

export interface AddChecklistItemState {
  add: (taskId: string, title: string) => void;
  adding: boolean;
  error: string | null;
  dismissError: () => void;
}

export function useAddChecklistItem(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}): AddChecklistItemState {
  const { organizationId } = options;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation<
    void,
    Error,
    { taskId: string; title: string },
    { key: readonly unknown[]; previous: ChecklistCache | undefined; optimisticItem: TaskChecklistItemRow | null }
  >({
    mutationFn: async ({ taskId, title }) => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      // Ensure exactly one checklist exists for this task (lazy, spec v1).
      const { data: existing, error: existingError } = await supabase
        .from('task_checklists')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('task_id', taskId)
        .order('sort_order', { ascending: true, nullsFirst: true });
      if (existingError) throw existingError;
      let checklist = (existing ?? [])[0];
      if (checklist === undefined) {
        const { data: created, error: createError } = await supabase
          .from('task_checklists')
          .insert({ organization_id: organizationId, task_id: taskId, title: 'Checklist', sort_order: 0 })
          .select('*')
          .single();
        if (createError) throw createError;
        checklist = created;
      }

      // New items sort after the existing ones (items carry no created_at).
      const { count, error: countError } = await supabase
        .from('task_checklist_items')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .eq('checklist_id', checklist.id);
      if (countError) throw countError;
      const { error: insertError } = await supabase.from('task_checklist_items').insert({
        organization_id: organizationId,
        checklist_id: checklist.id,
        title,
        is_completed: false,
        sort_order: count ?? 0,
      });
      if (insertError) throw insertError;
    },
    onMutate: async ({ taskId, title }) => {
      if (!organizationId) {
        return { key: taskKeys.checklist('unknown', taskId), previous: undefined, optimisticItem: null };
      }
      const key = taskKeys.checklist(organizationId, taskId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ChecklistCache>(key);
      // Optimistic append only helps when the checklist already exists; the
      // first add (no checklist yet) is handled by the settle refetch.
      const optimisticItem =
        previous?.checklist === null
          ? null
          : ({
              id: tempRowId(),
              organization_id: organizationId,
              checklist_id: previous?.checklist?.id ?? 'unknown',
              title,
              is_completed: false,
              completed_by: null,
              completed_at: null,
              sort_order: previous?.items.length ?? 0,
            } satisfies TaskChecklistItemRow);
      if (optimisticItem !== null) {
        queryClient.setQueryData<ChecklistCache>(key, {
          checklist: previous?.checklist ?? null,
          items: [...(previous?.items ?? []), optimisticItem],
        });
      }
      setError(null);
      return { key, previous, optimisticItem };
    },
    onError: (cause: Error, _input, context) => {
      if (context && organizationId) {
        queryClient.setQueryData<ChecklistCache>(context.key, context.previous ?? null);
      }
      logTaskError('task-checklist-add', cause);
      setError("Couldn't add the checklist item — nothing changed. Try again.");
    },
    onSettled: (_void, _error, variables) => {
      if (organizationId && variables) {
        void queryClient.invalidateQueries({
          queryKey: taskKeys.checklist(organizationId, variables.taskId),
        });
      }
    },
  });

  return {
    add: (taskId, title) => mutation.mutate({ taskId, title }),
    adding: mutation.isPending,
    error,
    dismissError: () => setError(null),
  };
}

/* ------------------------------------------------------------------ */
/* Toggle item                                                          */
/* ------------------------------------------------------------------ */

export interface ToggleChecklistItemState {
  toggle: (taskId: string, itemId: string, complete: boolean) => void;
  toggling: boolean;
  error: string | null;
  dismissError: () => void;
}

export function useToggleChecklistItem(options: {
  organizationId: string | undefined;
  userId: string | undefined;
}): ToggleChecklistItemState {
  const { organizationId, userId } = options;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation<
    void,
    Error,
    { taskId: string; itemId: string; complete: boolean },
    { key: readonly unknown[]; previous: ChecklistCache | undefined }
  >({
    mutationFn: async ({ itemId, complete }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready yet.');
      const nowIso = new Date().toISOString();
      const { error: updateError } = await supabase
        .from('task_checklist_items')
        .update({
          is_completed: complete,
          completed_by: complete ? userId : null,
          completed_at: complete ? nowIso : null,
        })
        .eq('id', itemId)
        .eq('organization_id', organizationId);
      if (updateError) throw updateError;
    },
    onMutate: async ({ taskId, itemId, complete }) => {
      if (!organizationId) {
        return { key: taskKeys.checklist('unknown', taskId), previous: undefined };
      }
      const key = taskKeys.checklist(organizationId, taskId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ChecklistCache>(key);
      queryClient.setQueryData<ChecklistCache>(key, {
        checklist: previous?.checklist ?? null,
        items: (previous?.items ?? []).map((item) =>
          item.id === itemId
            ? {
                ...item,
                is_completed: complete,
                completed_by: complete ? (userId ?? null) : null,
                completed_at: complete ? new Date().toISOString() : null,
              }
            : item,
        ),
      });
      setError(null);
      return { key, previous };
    },
    onError: (cause: Error, _input, context) => {
      if (context && organizationId) {
        queryClient.setQueryData<ChecklistCache>(context.key, context.previous ?? null);
      }
      logTaskError('task-checklist-toggle', cause);
      setError("Couldn't update the checklist item — nothing changed. Try again.");
    },
    onSettled: (_void, _error, variables) => {
      if (organizationId && variables) {
        void queryClient.invalidateQueries({
          queryKey: taskKeys.checklist(organizationId, variables.taskId),
        });
      }
    },
  });

  return {
    toggle: (taskId, itemId, complete) => mutation.mutate({ taskId, itemId, complete }),
    toggling: mutation.isPending,
    error,
    dismissError: () => setError(null),
  };
}

/* ------------------------------------------------------------------ */
/* Remove item (hard delete — items are not historical records)         */
/* ------------------------------------------------------------------ */

export interface RemoveChecklistItemState {
  remove: (taskId: string, itemId: string) => void;
  removing: boolean;
  error: string | null;
  dismissError: () => void;
}

export function useRemoveChecklistItem(options: {
  organizationId: string | undefined;
}): RemoveChecklistItemState {
  const { organizationId } = options;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation<
    void,
    Error,
    { taskId: string; itemId: string },
    { key: readonly unknown[]; previous: ChecklistCache | undefined }
  >({
    mutationFn: async ({ itemId }) => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      const { error: deleteError } = await supabase
        .from('task_checklist_items')
        .delete()
        .eq('id', itemId)
        .eq('organization_id', organizationId);
      if (deleteError) throw deleteError;
    },
    onMutate: async ({ taskId, itemId }) => {
      if (!organizationId) {
        return { key: taskKeys.checklist('unknown', taskId), previous: undefined };
      }
      const key = taskKeys.checklist(organizationId, taskId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ChecklistCache>(key);
      queryClient.setQueryData<ChecklistCache>(key, {
        checklist: previous?.checklist ?? null,
        items: (previous?.items ?? []).filter((item) => item.id !== itemId),
      });
      setError(null);
      return { key, previous };
    },
    onError: (cause: Error, _input, context) => {
      if (context && organizationId) {
        queryClient.setQueryData<ChecklistCache>(context.key, context.previous ?? null);
      }
      logTaskError('task-checklist-remove', cause);
      setError("Couldn't remove the checklist item — nothing changed. Try again.");
    },
    onSettled: (_void, _error, variables) => {
      if (organizationId && variables) {
        void queryClient.invalidateQueries({
          queryKey: taskKeys.checklist(organizationId, variables.taskId),
        });
      }
    },
  });

  return {
    remove: (taskId, itemId) => mutation.mutate({ taskId, itemId }),
    removing: mutation.isPending,
    error,
    dismissError: () => setError(null),
  };
}
