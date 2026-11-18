import { safeTimeZone } from '@/hooks/use-dashboard-day';
import type { VoiceNoteFilterChip } from '@/schemas/voice-notes.schema';
import type { FounderMember } from '@/services/tasks.service';
import type {
  VoiceNoteListenerRow,
  VoiceNoteRow,
  VoiceNotesWorkspaceData,
} from '@/services/voice-notes.service';

export interface FounderListenerStatus {
  founder: FounderMember;
  firstName: string;
  listened: boolean;
  completed: boolean;
  listenedAt: string | null;
}

export interface EnrichedVoiceNote {
  note: VoiceNoteRow;
  recorder: FounderMember | null;
  listenerStatuses: FounderListenerStatus[];
  isListenedByCurrentUser: boolean;
  isCompletedByCurrentUser: boolean;
}

export function firstNameOf(member: Pick<FounderMember, 'fullName' | 'email'>): string {
  const name = member.fullName?.trim();
  if (name) return name.split(/\s+/)[0] ?? name;
  return member.email?.split('@')[0] ?? 'Founder';
}

export function formatAudioDuration(
  seconds: string | number | null | undefined,
): string | null {
  if (seconds === null || seconds === undefined || seconds === '') return null;
  const num = typeof seconds === 'number' ? seconds : Number(seconds);
  if (!Number.isFinite(num) || num <= 0) return null;

  const totalSec = Math.round(num);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const secStr = String(secs).padStart(2, '0');

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${secStr}`;
  }
  return `${mins}:${secStr}`;
}

export function formatAudioFileSize(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatVoiceNoteTimestamp(
  iso: string | null | undefined,
  timeZone: string = 'Asia/Kolkata',
): string {
  if (!iso) return 'Just now';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Just now';

  const diffMin = Math.round((Date.now() - ms) / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;

  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTimeZone(timeZone),
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
}

export function enrichVoiceNotes(
  workspace: VoiceNotesWorkspaceData,
  currentUserId: string | null,
): EnrichedVoiceNote[] {
  const founderById = new Map<string, FounderMember>();
  for (const founder of workspace.founders) {
    founderById.set(founder.userId, founder);
  }

  const listenerMap = new Map<string, Map<string, VoiceNoteListenerRow>>();
  for (const row of workspace.listeners) {
    let byUser = listenerMap.get(row.voice_note_id);
    if (!byUser) {
      byUser = new Map<string, VoiceNoteListenerRow>();
      listenerMap.set(row.voice_note_id, byUser);
    }
    byUser.set(row.user_id, row);
  }

  return workspace.notes.map((note) => {
    const byUser = listenerMap.get(note.id);
    const listenerStatuses: FounderListenerStatus[] = workspace.founders.map((founder) => {
      const record = byUser?.get(founder.userId);
      const listened = Boolean(record?.listened_at || record?.completed);
      return {
        founder,
        firstName: firstNameOf(founder),
        listened,
        completed: Boolean(record?.completed),
        listenedAt: record?.listened_at ?? null,
      };
    });

    const ownRecord = currentUserId ? byUser?.get(currentUserId) : undefined;
    const isListenedByCurrentUser = Boolean(
      ownRecord?.listened_at || ownRecord?.completed || note.recorded_by === currentUserId,
    );

    return {
      note,
      recorder: note.recorded_by ? (founderById.get(note.recorded_by) ?? null) : null,
      listenerStatuses,
      isListenedByCurrentUser,
      isCompletedByCurrentUser: Boolean(ownRecord?.completed),
    };
  });
}

export function computeVoiceNoteChipCounts(
  items: readonly EnrichedVoiceNote[],
): Record<VoiceNoteFilterChip, number> {
  const counts: Record<VoiceNoteFilterChip, number> = {
    all: 0,
    unlistened: 0,
    uploaded: 0,
    archived: 0,
  };

  for (const entry of items) {
    const isArchived = entry.note.status === 'archived';
    if (!isArchived) {
      counts.all += 1;
      if (!entry.isListenedByCurrentUser) {
        counts.unlistened += 1;
      }
      if (entry.note.status === 'uploaded' || entry.note.status === 'processed') {
        counts.uploaded += 1;
      }
    } else {
      counts.archived += 1;
    }
  }

  return counts;
}

export function filterVoiceNotes(
  items: readonly EnrichedVoiceNote[],
  chip: VoiceNoteFilterChip,
  search: string,
): EnrichedVoiceNote[] {
  const query = search.trim().toLowerCase();

  return items.filter((entry) => {
    const isArchived = entry.note.status === 'archived';

    switch (chip) {
      case 'all':
        if (isArchived) return false;
        break;
      case 'unlistened':
        if (isArchived || entry.isListenedByCurrentUser) return false;
        break;
      case 'uploaded':
        if (entry.note.status !== 'uploaded' && entry.note.status !== 'processed') return false;
        break;
      case 'archived':
        if (!isArchived) return false;
        break;
    }

    if (query.length > 0) {
      const haystack = [
        entry.note.title ?? '',
        entry.note.description ?? '',
        entry.note.file_name ?? '',
        entry.recorder?.fullName ?? '',
        entry.recorder?.email ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function buildTaskDescriptionFromVoiceNote(
  note: VoiceNoteRow,
  recorderName: string | null,
): string {
  const lines: string[] = [];
  if (note.description?.trim()) {
    lines.push(note.description.trim());
  }
  const meta: string[] = ['Converted from Voice Note'];
  if (recorderName) meta.push(`Recorded by ${recorderName}`);
  const dur = formatAudioDuration(note.duration_seconds);
  if (dur) meta.push(`Duration: ${dur}`);
  lines.push(meta.join(' · '));
  return lines.join('\n\n');
}

/**
 * Picks the best MediaRecorder audio MIME type supported by the current browser
 * that is also accepted by the `voice-notes` private storage bucket.
 */
export function pickSupportedRecorderMime(): { mimeType: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;

  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
    { mimeType: 'audio/mp4', ext: 'm4a' },
  ];

  for (const candidate of candidates) {
    if (
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(candidate.mimeType)
    ) {
      return candidate;
    }
  }

  return { mimeType: 'audio/webm', ext: 'webm' };
}
