import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/components/common';
import { normalizeSupabaseError, queryKeys } from '@/lib/api';
import type {
  ConvertVoiceNoteToTaskInput,
  CreateVoiceNoteMetadataInput,
  UpdateVoiceNoteInput,
} from '@/schemas/voice-notes.schema';
import {
  convertVoiceNoteToTask,
  deleteVoiceNote,
  fetchVoiceNotesWorkspace,
  recordVoiceNoteListened,
  updateVoiceNote,
  uploadAndCreateVoiceNote,
  type VoiceNotesWorkspaceData,
} from '@/services/voice-notes.service';

export function voiceNotesWorkspaceQueryKey(organizationId: string) {
  return queryKeys.voiceNotes.list(organizationId, { scope: 'workspace' });
}

export function useVoiceNotesWorkspace(organizationId: string | undefined) {
  return useQuery<VoiceNotesWorkspaceData, Error>({
    queryKey: voiceNotesWorkspaceQueryKey(organizationId ?? 'unknown'),
    enabled: Boolean(organizationId),
    queryFn: () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      return fetchVoiceNotesWorkspace(organizationId);
    },
  });
}

export function useUploadVoiceNote(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: {
      file: File;
      metadata: CreateVoiceNoteMetadataInput;
    }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return uploadAndCreateVoiceNote({
        organizationId,
        userId,
        file: params.file,
        metadata: params.metadata,
      });
    },
    onSuccess: (note) => {
      toast.success({
        title: 'Voice note uploaded',
        description: note.title ?? note.file_name ?? undefined,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.voiceNotes.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not upload voice note',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useUpdateVoiceNote(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: {
      noteId: string;
      input: UpdateVoiceNoteInput;
      successMessage?: string;
    }) => {
      if (!organizationId) throw new Error('Session is not ready.');
      return updateVoiceNote({
        organizationId,
        noteId: params.noteId,
        input: params.input,
      });
    },
    onSuccess: (_row, params) => {
      toast.success(params.successMessage ?? 'Voice note updated');
      void queryClient.invalidateQueries({ queryKey: queryKeys.voiceNotes.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not update voice note',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useMarkVoiceNoteListened(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: { voiceNoteId: string; completed: boolean }) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return recordVoiceNoteListened({
        organizationId,
        voiceNoteId: params.voiceNoteId,
        userId,
        completed: params.completed,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.voiceNotes.all });
    },
    onError: (err) => {
      console.error(
        '[voice-notes] failed to record listener status:',
        normalizeSupabaseError(err).message,
      );
    },
  });
}

export function useConvertVoiceNoteToTask(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (input: ConvertVoiceNoteToTaskInput) => {
      if (!organizationId || !userId) throw new Error('Session is not ready.');
      return convertVoiceNoteToTask({ organizationId, userId, input });
    },
    onSuccess: (task) => {
      toast.success({
        title: 'Task created from voice note',
        description: task.title,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not convert to task',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}

export function useDeleteVoiceNote(organizationId: string | undefined) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: async (params: { noteId: string; storagePath: string | null }) => {
      if (!organizationId) throw new Error('Session is not ready.');
      return deleteVoiceNote({
        organizationId,
        noteId: params.noteId,
        storagePath: params.storagePath,
      });
    },
    onSuccess: () => {
      toast.success('Voice note deleted and storage freed');
      void queryClient.invalidateQueries({ queryKey: queryKeys.voiceNotes.all });
    },
    onError: (err) => {
      toast.error({
        title: 'Could not delete voice note',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}
