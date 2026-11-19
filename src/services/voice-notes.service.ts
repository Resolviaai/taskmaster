import type { z } from 'zod';

import {
  AppError,
  createSignedFileUrl,
  deleteOrgFile,
  normalizeSupabaseError,
  nowIso,
  uploadOrgFile,
} from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  convertVoiceNoteToTaskSchema,
  createVoiceNoteMetadataSchema,
  updateVoiceNoteSchema,
  type ConvertVoiceNoteToTaskInput,
  type CreateVoiceNoteMetadataInput,
  type UpdateVoiceNoteInput,
} from '@/schemas/voice-notes.schema';
import { createTask, type FounderMember, type TaskRow } from '@/services/tasks.service';
import type { Database } from '@/types/database.types';

/* ========================================================================== */
/* Domain Types                                                               */
/* ========================================================================== */

export type VoiceNoteRow = Database['public']['Tables']['voice_notes']['Row'];
export type VoiceNoteListenerRow = Database['public']['Tables']['voice_note_listeners']['Row'];

export interface VoiceNotesWorkspaceData {
  notes: VoiceNoteRow[];
  listeners: VoiceNoteListenerRow[];
  founders: FounderMember[];
}

/* ========================================================================== */
/* Explicit Column Selects (Zero SELECT *)                                    */
/* ========================================================================== */

const VOICE_NOTES_COLUMNS =
  'id,organization_id,title,description,storage_path,file_name,file_type,file_size,duration_seconds,status,recorded_by,created_at,updated_at';

const VOICE_NOTE_LISTENERS_COLUMNS =
  'id,organization_id,voice_note_id,user_id,listened_at,completed,created_at';

/* ========================================================================== */
/* Validation Helper                                                          */
/* ========================================================================== */

function parseVoiceNoteInput<Output, Input>(
  schema: z.ZodType<Output, z.ZodTypeDef, Input>,
  data: unknown,
): Output {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const fieldErrors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    const existing = fieldErrors[key] ?? [];
    existing.push(issue.message);
    fieldErrors[key] = existing;
  }

  throw new AppError({
    code: 'VALIDATION',
    message: result.error.issues[0]?.message ?? 'Invalid input.',
    status: 400,
    fieldErrors,
    cause: result.error,
    isRetryable: false,
  });
}

/* ========================================================================== */
/* Workspace Queries (Zero N+1)                                               */
/* ========================================================================== */

async function fetchOrgFounders(organizationId: string): Promise<FounderMember[]> {
  const { data: members, error: membersErr } = await supabase
    .from('organization_members')
    .select('user_id,role,status')
    .eq('organization_id', organizationId)
    .eq('status', 'active');

  if (membersErr) {
    console.error('[voice-notes.service] org members fetch failed:', membersErr.message);
    return [];
  }

  const userIds = (members ?? []).map((m) => m.user_id);
  if (userIds.length === 0) return [];

  const { data: profiles, error: profilesErr } = await supabase
    .from('profiles')
    .select('id,full_name,email,avatar_url')
    .in('id', userIds);

  if (profilesErr) {
    console.error('[voice-notes.service] profiles fetch failed:', profilesErr.message);
  }

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]));
  return (members ?? []).map((m) => {
    const p = profileMap.get(m.user_id);
    return {
      userId: m.user_id,
      fullName: p?.full_name ?? null,
      email: p?.email ?? null,
      avatarUrl: p?.avatar_url ?? null,
      role: m.role,
    };
  });
}

export async function fetchVoiceNotesWorkspace(
  organizationId: string,
): Promise<VoiceNotesWorkspaceData> {
  const [notesRes, listenersRes, founders] = await Promise.all([
    supabase
      .from('voice_notes')
      .select(VOICE_NOTES_COLUMNS)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('voice_note_listeners')
      .select(VOICE_NOTE_LISTENERS_COLUMNS)
      .eq('organization_id', organizationId)
      .limit(500),
    fetchOrgFounders(organizationId),
  ]);

  if (notesRes.error) throw normalizeSupabaseError(notesRes.error);
  if (listenersRes.error) throw normalizeSupabaseError(listenersRes.error);

  return {
    notes: (notesRes.data ?? []) as VoiceNoteRow[],
    listeners: (listenersRes.data ?? []) as VoiceNoteListenerRow[],
    founders,
  };
}

/* ========================================================================== */
/* Upload, Playback, Edit & Listener Tracking                                 */
/* ========================================================================== */

/**
 * Uploads an audio file to the private `voice-notes` bucket at
 * `{organizationId}/memos/{uuid}-{name}` and inserts the `voice_notes` row.
 * Cleans up the orphan storage file if the DB insert fails.
 */
export async function uploadAndCreateVoiceNote(params: {
  organizationId: string;
  userId: string;
  file: File;
  metadata: CreateVoiceNoteMetadataInput;
}): Promise<VoiceNoteRow> {
  const values = parseVoiceNoteInput(createVoiceNoteMetadataSchema, params.metadata);

  const uploaded = await uploadOrgFile({
    bucket: 'voice-notes',
    organizationId: params.organizationId,
    folder: 'memos',
    file: params.file,
  });

  const timestamp = nowIso();

  try {
    const { data, error } = await supabase
      .from('voice_notes')
      .insert({
        organization_id: params.organizationId,
        title: values.title,
        description: values.description,
        storage_path: uploaded.path,
        file_name: uploaded.fileName,
        file_type: uploaded.contentType,
        file_size: uploaded.fileSize,
        duration_seconds: values.duration_seconds,
        status: 'uploaded',
        recorded_by: params.userId,
        created_at: timestamp,
        updated_at: timestamp,
      })
      .select(VOICE_NOTES_COLUMNS)
      .single();

    if (error) throw normalizeSupabaseError(error);

    // Auto-notify co-founder about new voice memo
    try {
      const { data: members } = await supabase
        .from('organization_members')
        .select('user_id')
        .eq('organization_id', params.organizationId)
        .eq('status', 'active')
        .neq('user_id', params.userId);

      if (members && members.length > 0) {
        for (const m of members) {
          await supabase.from('notifications').insert({
            organization_id: params.organizationId,
            recipient_user_id: m.user_id,
            type: 'nudge',
            title: `New voice memo: ${values.title}`,
            body: values.description
              ? `Memo: ${values.description.slice(0, 100)}`
              : 'New voice memo recorded for you.',
            entity_type: 'voice_note',
            entity_id: data.id,
            priority: 'normal',
          });
        }
      }
    } catch (notifErr) {
      console.warn('[voice-notes] auto-notification dispatch warning:', notifErr);
    }

    return data as VoiceNoteRow;
  } catch (err) {
    // Best-effort cleanup of orphan storage object
    try {
      await deleteOrgFile('voice-notes', uploaded.path);
    } catch (cleanupErr) {
      console.error(
        '[voice-notes.service] orphan storage cleanup failed:',
        cleanupErr instanceof Error ? cleanupErr.message : cleanupErr,
      );
    }
    throw err;
  }
}

export async function updateVoiceNote(params: {
  organizationId: string;
  noteId: string;
  input: UpdateVoiceNoteInput;
}): Promise<VoiceNoteRow> {
  const values = parseVoiceNoteInput(updateVoiceNoteSchema, params.input);
  const payload: Database['public']['Tables']['voice_notes']['Update'] = {
    updated_at: nowIso(),
  };

  if (values.title !== undefined) payload.title = values.title;
  if (values.description !== undefined) payload.description = values.description;
  if (values.status !== undefined) payload.status = values.status;

  const { data, error } = await supabase
    .from('voice_notes')
    .update(payload)
    .eq('organization_id', params.organizationId)
    .eq('id', params.noteId)
    .select(VOICE_NOTES_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);
  return data as VoiceNoteRow;
}

/**
 * Generates a short-lived (1 hour) signed playback URL from the private
 * `voice-notes` bucket.
 */
export async function getVoiceNoteSignedPlaybackUrl(
  storagePath: string,
): Promise<string> {
  return createSignedFileUrl('voice-notes', storagePath, 3600);
}

/**
 * Records that the signed-in founder started or completed listening to a voice
 * note (`voice_note_listeners`). Updates existing row if present, else inserts.
 */
export async function recordVoiceNoteListened(params: {
  organizationId: string;
  voiceNoteId: string;
  userId: string;
  completed: boolean;
}): Promise<VoiceNoteListenerRow> {
  const timestamp = nowIso();

  const { data: existing, error: selectErr } = await supabase
    .from('voice_note_listeners')
    .select(VOICE_NOTE_LISTENERS_COLUMNS)
    .eq('organization_id', params.organizationId)
    .eq('voice_note_id', params.voiceNoteId)
    .eq('user_id', params.userId)
    .maybeSingle();

  if (selectErr) throw normalizeSupabaseError(selectErr);

  if (existing) {
    const nextCompleted = Boolean(existing.completed || params.completed);
    const { data, error } = await supabase
      .from('voice_note_listeners')
      .update({
        listened_at: timestamp,
        completed: nextCompleted,
      })
      .eq('organization_id', params.organizationId)
      .eq('id', existing.id)
      .select(VOICE_NOTE_LISTENERS_COLUMNS)
      .single();

    if (error) throw normalizeSupabaseError(error);
    return data as VoiceNoteListenerRow;
  }

  const { data, error } = await supabase
    .from('voice_note_listeners')
    .insert({
      organization_id: params.organizationId,
      voice_note_id: params.voiceNoteId,
      user_id: params.userId,
      listened_at: timestamp,
      completed: params.completed,
      created_at: timestamp,
    })
    .select(VOICE_NOTE_LISTENERS_COLUMNS)
    .single();

  if (error) throw normalizeSupabaseError(error);
  return data as VoiceNoteListenerRow;
}

/**
 * Converts a voice note into a tracked Task using `createTask` from
 * `tasks.service.ts` (preserving original voice note untouched).
 */
export async function convertVoiceNoteToTask(params: {
  organizationId: string;
  userId: string;
  input: ConvertVoiceNoteToTaskInput;
}): Promise<TaskRow> {
  const values = parseVoiceNoteInput(convertVoiceNoteToTaskSchema, params.input);

  return createTask({
    organizationId: params.organizationId,
    userId: params.userId,
    input: {
      title: values.title,
      description: values.description ?? undefined,
      status: 'todo',
      priority: values.priority,
      task_type: values.task_type,
      due_at: values.due_at,
      estimated_minutes: values.estimated_minutes,
      assignee_ids: values.assignee_ids,
      is_promised_commitment: values.is_promised_commitment,
    },
  });
}

/**
 * Permanently deletes a voice note and its binary audio file in Supabase Storage.
 * 1. Removes the audio file from the private `voice-notes` bucket (frees up 500 MB quota).
 * 2. Deletes listener records.
 * 3. Deletes the voice note row from the database.
 */
export async function deleteVoiceNote(params: {
  organizationId: string;
  noteId: string;
  storagePath: string | null;
}): Promise<void> {
  // 1. Storage cleanup (frees 500 MB bucket quota)
  if (params.storagePath) {
    try {
      await deleteOrgFile('voice-notes', params.storagePath);
    } catch (err) {
      console.warn('[voice-notes.service] audio storage removal warning:', err);
    }
  }

  // 2. Child listeners cleanup (guarantees no foreign key violation)
  try {
    await supabase
      .from('voice_note_listeners')
      .delete()
      .eq('organization_id', params.organizationId)
      .eq('voice_note_id', params.noteId);
  } catch (err) {
    console.warn('[voice-notes.service] listener rows deletion warning:', err);
  }

  // 3. Database row deletion
  const { error } = await supabase
    .from('voice_notes')
    .delete()
    .eq('organization_id', params.organizationId)
    .eq('id', params.noteId);

  if (error) throw normalizeSupabaseError(error);
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Automatically checks for voice notes that were listened to by the other founder
 * at least 7 days ago and have not been converted to a task. Deletes them to preserve
 * the 500 MB storage quota.
 */
export async function cleanupExpiredVoiceNotes(organizationId: string): Promise<number> {
  try {
    const [notesRes, listenersRes] = await Promise.all([
      supabase
        .from('voice_notes')
        .select('id,storage_path,recorded_by,status,title')
        .eq('organization_id', organizationId)
        .neq('status', 'converted'),
      supabase
        .from('voice_note_listeners')
        .select('voice_note_id,user_id,listened_at')
        .eq('organization_id', organizationId)
        .not('listened_at', 'is', null),
    ]);

    if (notesRes.error || listenersRes.error || !notesRes.data || !listenersRes.data) {
      return 0;
    }

    const now = Date.now();
    const expiredNotes: { id: string; storage_path: string | null }[] = [];

    for (const note of notesRes.data) {
      // Find listening record by the OTHER founder (user_id !== recorded_by)
      const otherListener = listenersRes.data.find(
        (l) => l.voice_note_id === note.id && l.user_id !== note.recorded_by && l.listened_at,
      );

      if (otherListener && otherListener.listened_at) {
        const listenedTime = new Date(otherListener.listened_at).getTime();
        if (Number.isFinite(listenedTime) && now - listenedTime >= SEVEN_DAYS_MS) {
          expiredNotes.push({ id: note.id, storage_path: note.storage_path });
        }
      }
    }

    for (const note of expiredNotes) {
      await deleteVoiceNote({
        organizationId,
        noteId: note.id,
        storagePath: note.storage_path,
      });
    }

    if (expiredNotes.length > 0) {
      console.info(`[voice-notes] Auto-cleaned ${expiredNotes.length} expired voice note(s).`);
    }

    return expiredNotes.length;
  } catch (err) {
    console.warn('[voice-notes] auto-cleanup error:', err);
    return 0;
  }
}
