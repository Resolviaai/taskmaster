import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/components/common';
import type {
  CreateFormulaFactInput,
  CreateMistakeInput,
  CreateMockTestInput,
  ExamType,
  MistakeStatus,
  SyllabusStatus,
  UpdateDailyLogInput,
} from '@/schemas/exam-prep.schema';
import {
  createExamMistake,
  createFormulaFact,
  deleteExamMistake,
  deleteFormulaFact,
  fetchExamWorkspaceData,
  logDailyQuestions,
  recordMockTest,
  updateChapterProgress,
  updateMistakeStatus,
  type ExamWorkspaceData,
} from '@/features/exam-prep/services/exam-prep.service';

export function examQueryKey(organizationId: string | undefined, userId: string | undefined, examType: ExamType) {
  return ['exam-prep', organizationId ?? 'none', userId ?? 'none', examType] as const;
}

export function useExamWorkspace(
  organizationId: string | undefined,
  userId: string | undefined,
  examType: ExamType,
) {
  return useQuery<ExamWorkspaceData, Error>({
    queryKey: examQueryKey(organizationId, userId, examType),
    enabled: Boolean(organizationId && userId),
    queryFn: () => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return fetchExamWorkspaceData({ organizationId, userId, examType });
    },
  });
}

export function useCreateMistake(organizationId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (input: CreateMistakeInput) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return createExamMistake({ organizationId, userId, input });
    },
    onSuccess: (_, vars) => {
      toast.success('Mistake logged in your notebook!');
      void queryClient.invalidateQueries({
        queryKey: examQueryKey(organizationId, userId, vars.exam_type),
      });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not record mistake',
        description: err instanceof Error ? err.message : 'Please check your inputs.',
      });
    },
  });
}

export function useUpdateMistakeStatus(
  organizationId: string | undefined,
  userId: string | undefined,
  examType: ExamType,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: { mistakeId: string; status: MistakeStatus }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return updateMistakeStatus({
        organizationId,
        userId,
        examType,
        mistakeId: params.mistakeId,
        status: params.status,
      });
    },
    onSuccess: () => {
      toast.success('Revision status updated');
      void queryClient.invalidateQueries({
        queryKey: examQueryKey(organizationId, userId, examType),
      });
    },
  });
}

export function useDeleteMistake(
  organizationId: string | undefined,
  userId: string | undefined,
  examType: ExamType,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (mistakeId: string) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return deleteExamMistake({ organizationId, userId, examType, mistakeId });
    },
    onSuccess: () => {
      toast.success('Entry removed from notebook');
      void queryClient.invalidateQueries({
        queryKey: examQueryKey(organizationId, userId, examType),
      });
    },
  });
}

export function useRecordMockTest(organizationId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (input: CreateMockTestInput) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return recordMockTest({ organizationId, userId, input });
    },
    onSuccess: (_, vars) => {
      toast.success('Mock test performance recorded!');
      void queryClient.invalidateQueries({
        queryKey: examQueryKey(organizationId, userId, vars.exam_type),
      });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not save mock test',
        description: err instanceof Error ? err.message : 'Please check your inputs.',
      });
    },
  });
}

export function useLogDailyQuestions(organizationId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (input: UpdateDailyLogInput) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return logDailyQuestions({ organizationId, userId, input });
    },
    onSuccess: (_, vars) => {
      toast.success('Daily study progress logged!');
      void queryClient.invalidateQueries({
        queryKey: examQueryKey(organizationId, userId, vars.exam_type),
      });
    },
  });
}

export function useUpdateChapterProgress(
  organizationId: string | undefined,
  userId: string | undefined,
  examType: ExamType,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      subject: string;
      chapterName: string;
      status: SyllabusStatus;
      pyqsSolved?: number;
    }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return updateChapterProgress({
        organizationId,
        userId,
        examType,
        ...params,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: examQueryKey(organizationId, userId, examType),
      });
    },
  });
}

export function useCreateFormulaFact(organizationId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (input: CreateFormulaFactInput) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return createFormulaFact({ organizationId, userId, input });
    },
    onSuccess: (_, vars) => {
      toast.success('Key equation/fact saved to vault');
      void queryClient.invalidateQueries({
        queryKey: examQueryKey(organizationId, userId, vars.exam_type),
      });
    },
  });
}

export function useDeleteFormulaFact(
  organizationId: string | undefined,
  userId: string | undefined,
  examType: ExamType,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (formulaId: string) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return deleteFormulaFact({ organizationId, userId, examType, formulaId });
    },
    onSuccess: () => {
      toast.success('Item deleted from vault');
      void queryClient.invalidateQueries({
        queryKey: examQueryKey(organizationId, userId, examType),
      });
    },
  });
}
