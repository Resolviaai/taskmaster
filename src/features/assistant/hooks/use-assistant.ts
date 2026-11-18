import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/components/common';
import { normalizeSupabaseError, queryKeys } from '@/lib/api';
import type {
  AiMemoryType,
  AssistantFeedbackInput,
  ConfirmDraftTaskInput,
  CreateMemoryItemInput,
  UpdateMemoryItemInput,
} from '@/schemas/assistant.schema';
import {
  confirmAndCreateDraftTask,
  createConversation,
  createMemoryItem,
  deleteConversation,
  listConversations,
  listConversationThread,
  listMemoryItems,
  renameConversation,
  sendAssistantPrompt,
  submitMessageFeedback,
  toggleArchiveConversation,
  toggleMemoryItemActive,
  updateMemoryItem,
  type AiConversationRow,
  type AiFeedbackRow,
  type AiMemoryItemRow,
  type ConfirmDraftTaskResult,
  type ConversationThreadData,
  type SendPromptResult,
} from '@/services/assistant.service';

/* ========================================================================== */
/* Queries                                                                    */
/* ========================================================================== */

export function useAiConversations(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  return useQuery<AiConversationRow[], Error>({
    queryKey: queryKeys.aiAssistant.conversations(
      organizationId ?? 'unknown',
      userId ?? 'unknown',
    ),
    enabled: Boolean(organizationId && userId),
    staleTime: 20_000,
    queryFn: () => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready yet.');
      return listConversations(organizationId, userId);
    },
  });
}

export function useAiConversationThread(
  organizationId: string | undefined,
  conversationId: string | null | undefined,
  userId: string | undefined,
) {
  return useQuery<ConversationThreadData, Error>({
    queryKey: queryKeys.aiAssistant.messages(
      organizationId ?? 'unknown',
      conversationId ?? 'none',
    ),
    enabled: Boolean(organizationId && conversationId && userId),
    staleTime: 15_000,
    queryFn: () => {
      if (!organizationId || !conversationId || !userId) {
        throw new Error('Conversation is not selected.');
      }
      return listConversationThread(organizationId, conversationId, userId);
    },
  });
}

export function useAiMemoryItems(organizationId: string | undefined) {
  return useQuery<AiMemoryItemRow[], Error>({
    queryKey: queryKeys.aiAssistant.memory(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    staleTime: 30_000,
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace session is not ready yet.');
      return listMemoryItems(organizationId);
    },
  });
}

/* ========================================================================== */
/* Conversation & Chat Mutations                                              */
/* ========================================================================== */

export function useCreateAiConversation(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<AiConversationRow, Error, string | undefined>({
    mutationFn: (title) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready yet.');
      return createConversation(organizationId, userId, title);
    },
    onSuccess: () => {
      if (organizationId && userId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.conversations(organizationId, userId),
        });
      }
    },
    onError: (err) => {
      toast.error({
        title: 'Could not start conversation',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useRenameAiConversation(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<AiConversationRow, Error, { conversationId: string; title: string }>({
    mutationFn: ({ conversationId, title }) => {
      if (!organizationId) throw new Error('Workspace session is not ready yet.');
      return renameConversation(organizationId, conversationId, title);
    },
    onSuccess: () => {
      if (organizationId && userId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.conversations(organizationId, userId),
        });
      }
      toast.success('Conversation renamed');
    },
    onError: (err) => {
      toast.error({
        title: 'Could not rename conversation',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useToggleArchiveAiConversation(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<
    AiConversationRow,
    Error,
    { conversationId: string; currentTitle: string | null; archive: boolean }
  >({
    mutationFn: ({ conversationId, currentTitle, archive }) => {
      if (!organizationId) throw new Error('Workspace session is not ready yet.');
      return toggleArchiveConversation(organizationId, conversationId, currentTitle, archive);
    },
    onSuccess: (_row, vars) => {
      if (organizationId && userId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.conversations(organizationId, userId),
        });
      }
      toast.success(vars.archive ? 'Conversation archived' : 'Conversation restored');
    },
    onError: (err) => {
      toast.error({
        title: 'Could not update conversation',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useDeleteAiConversation(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<void, Error, string>({
    mutationFn: (conversationId) => {
      if (!organizationId) throw new Error('Workspace session is not ready yet.');
      return deleteConversation(organizationId, conversationId);
    },
    onSuccess: (_void, conversationId) => {
      if (organizationId && userId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.conversations(organizationId, userId),
        });
        queryClient.removeQueries({
          queryKey: queryKeys.aiAssistant.messages(organizationId, conversationId),
        });
      }
      toast.success('Conversation deleted');
    },
    onError: (err) => {
      toast.error({
        title: 'Could not delete conversation',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useSendAiPrompt(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<
    SendPromptResult,
    Error,
    { conversationId?: string | null; prompt: string }
  >({
    mutationFn: ({ conversationId, prompt }) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready yet.');
      return sendAssistantPrompt({
        organizationId,
        userId,
        conversationId,
        prompt,
      });
    },
    onSuccess: (result) => {
      if (organizationId && userId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.conversations(organizationId, userId),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.messages(organizationId, result.conversation.id),
        });
      }
    },
    onError: (err) => {
      toast.error({
        title: 'Assistant could not complete request',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useConfirmDraftTask(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<
    ConfirmDraftTaskResult,
    Error,
    {
      conversationId: string;
      messageId: string;
      draft: ConfirmDraftTaskInput;
    }
  >({
    mutationFn: ({ conversationId, messageId, draft }) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready yet.');
      return confirmAndCreateDraftTask({
        organizationId,
        userId,
        conversationId,
        messageId,
        draft,
      });
    },
    onSuccess: (result, vars) => {
      if (organizationId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.messages(organizationId, vars.conversationId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      toast.success(`Task created: ${result.taskTitle}`);
    },
    onError: (err) => {
      toast.error({
        title: 'Could not create task',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useSubmitAiFeedback(
  organizationId: string | undefined,
  userId: string | undefined,
  conversationId: string | null | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<AiFeedbackRow, Error, AssistantFeedbackInput>({
    mutationFn: (input) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready yet.');
      return submitMessageFeedback(organizationId, userId, input);
    },
    onSuccess: (_row, vars) => {
      if (organizationId && conversationId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.messages(organizationId, conversationId),
        });
      }
      toast.success(vars.rating === 5 ? 'Marked response helpful' : 'Feedback recorded');
    },
    onError: (err) => {
      toast.error({
        title: 'Could not save feedback',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

/* ========================================================================== */
/* Workspace Memory Mutations                                                 */
/* ========================================================================== */

export function useCreateAiMemory(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<AiMemoryItemRow, Error, CreateMemoryItemInput>({
    mutationFn: (input) => {
      if (!organizationId || !userId) throw new Error('Workspace session is not ready yet.');
      return createMemoryItem(organizationId, userId, input);
    },
    onSuccess: () => {
      if (organizationId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.memory(organizationId),
        });
      }
      toast.success('Workspace memory saved');
    },
    onError: (err) => {
      toast.error({
        title: 'Could not save memory item',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useUpdateAiMemory(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<AiMemoryItemRow, Error, { memoryId: string; patch: UpdateMemoryItemInput }>({
    mutationFn: ({ memoryId, patch }) => {
      if (!organizationId) throw new Error('Workspace session is not ready yet.');
      return updateMemoryItem(organizationId, memoryId, patch);
    },
    onSuccess: () => {
      if (organizationId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.memory(organizationId),
        });
      }
      toast.success('Memory item updated');
    },
    onError: (err) => {
      toast.error({
        title: 'Could not update memory item',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useToggleAiMemoryActive(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<
    AiMemoryItemRow,
    Error,
    { memoryId: string; activate: boolean; restoreType?: AiMemoryType }
  >({
    mutationFn: ({ memoryId, activate, restoreType }) => {
      if (!organizationId) throw new Error('Workspace session is not ready yet.');
      return toggleMemoryItemActive(organizationId, memoryId, activate, restoreType);
    },
    onSuccess: (_row, vars) => {
      if (organizationId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.aiAssistant.memory(organizationId),
        });
      }
      toast.success(vars.activate ? 'Memory item reactivated' : 'Memory item deactivated');
    },
    onError: (err) => {
      toast.error({
        title: 'Could not update memory status',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}
