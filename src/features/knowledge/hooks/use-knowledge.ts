import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import type {
  CreateKnowledgeCategoryInput,
  CreateKnowledgeCommentInput,
  CreateKnowledgeDocumentInput,
  CreateKnowledgeTagInput,
  KnowledgeDocumentStatus,
  UpdateKnowledgeDocumentInput,
} from '@/schemas/knowledge.schema';
import {
  createKnowledgeCategory,
  createKnowledgeComment,
  createKnowledgeDocument,
  createKnowledgeTag,
  deleteKnowledgeCategory,
  deleteKnowledgeComment,
  deleteKnowledgeDocument,
  deleteKnowledgeTag,
  getKnowledgeDocumentDetail,
  listKnowledgeCategories,
  listKnowledgeDocuments,
  listKnowledgeTags,
  updateKnowledgeDocument,
  updateKnowledgeDocumentStatus,
  type KnowledgeCategoryRow,
  type KnowledgeDocumentDetail,
  type KnowledgeDocumentSummary,
  type KnowledgeTagRow,
} from '@/services/knowledge.service';

export function useKnowledgeDocuments(organizationId: string | undefined) {
  return useQuery<KnowledgeDocumentSummary[], Error>({
    queryKey: queryKeys.knowledge.documents(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listKnowledgeDocuments(organizationId);
    },
  });
}

export function useKnowledgeDocumentDetail(
  organizationId: string | undefined,
  documentId: string | undefined,
) {
  return useQuery<KnowledgeDocumentDetail, Error>({
    queryKey: queryKeys.knowledge.documentDetail(
      organizationId ?? 'unknown',
      documentId ?? 'unknown',
    ),
    enabled: Boolean(organizationId && documentId),
    queryFn: () => {
      if (!organizationId || !documentId) throw new Error('Document identifier missing.');
      return getKnowledgeDocumentDetail(organizationId, documentId);
    },
  });
}

export function useKnowledgeCategories(organizationId: string | undefined) {
  return useQuery<KnowledgeCategoryRow[], Error>({
    queryKey: queryKeys.knowledge.categories(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listKnowledgeCategories(organizationId);
    },
  });
}

export function useKnowledgeTags(organizationId: string | undefined) {
  return useQuery<KnowledgeTagRow[], Error>({
    queryKey: queryKeys.knowledge.tags(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Workspace not loaded yet.');
      return listKnowledgeTags(organizationId);
    },
  });
}

export function useCreateKnowledgeDocument(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKnowledgeDocumentInput) => {
      if (!organizationId || !userId) throw new Error('Sign in required.');
      return createKnowledgeDocument(organizationId, userId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.all });
    },
  });
}

export function useUpdateKnowledgeDocument(
  organizationId: string | undefined,
  documentId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      recordVersion,
    }: {
      input: UpdateKnowledgeDocumentInput;
      recordVersion?: boolean;
    }) => {
      if (!organizationId || !documentId || !userId) throw new Error('Sign in required.');
      return updateKnowledgeDocument(organizationId, documentId, userId, input, {
        recordVersion,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.all });
    },
  });
}

export function useUpdateKnowledgeDocumentStatus(
  organizationId: string | undefined,
  documentId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: KnowledgeDocumentStatus) => {
      if (!organizationId || !documentId) throw new Error('Workspace not loaded.');
      return updateKnowledgeDocumentStatus(organizationId, documentId, status);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.all });
    },
  });
}

export function useDeleteKnowledgeDocument(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return deleteKnowledgeDocument(organizationId, documentId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.all });
    },
  });
}

export function useCreateKnowledgeCategory(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKnowledgeCategoryInput) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return createKnowledgeCategory(organizationId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.all });
    },
  });
}

export function useDeleteKnowledgeCategory(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (categoryId: string) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return deleteKnowledgeCategory(organizationId, categoryId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.all });
    },
  });
}

export function useCreateKnowledgeTag(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKnowledgeTagInput) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return createKnowledgeTag(organizationId, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.all });
    },
  });
}

export function useDeleteKnowledgeTag(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tagId: string) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return deleteKnowledgeTag(organizationId, tagId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.knowledge.all });
    },
  });
}

export function useCreateKnowledgeComment(
  organizationId: string | undefined,
  documentId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateKnowledgeCommentInput) => {
      if (!organizationId || !documentId || !userId) throw new Error('Sign in required.');
      return createKnowledgeComment(organizationId, documentId, userId, input);
    },
    onSuccess: () => {
      if (organizationId && documentId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.knowledge.documentDetail(organizationId, documentId),
        });
      }
    },
  });
}

export function useDeleteKnowledgeComment(
  organizationId: string | undefined,
  documentId: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => {
      if (!organizationId) throw new Error('Workspace not loaded.');
      return deleteKnowledgeComment(organizationId, commentId);
    },
    onSuccess: () => {
      if (organizationId && documentId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.knowledge.documentDetail(organizationId, documentId),
        });
      }
    },
  });
}
