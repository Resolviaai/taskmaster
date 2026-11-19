import * as React from 'react';
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Circle,
  Clock,
  Headphones,
  ListTodo,
  Mic,
  Pencil,
  Play,
  RefreshCw,
  Reply,
  Trash2,
} from 'lucide-react';

import { StatusBadge } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import { normalizeSupabaseError } from '@/lib/api';
import {
  getVoiceNoteSignedPlaybackUrl,
} from '@/services/voice-notes.service';
import {
  formatAudioDuration,
  formatAudioFileSize,
  formatVoiceNoteTimestamp,
  type EnrichedVoiceNote,
} from '@/features/voice-notes/utils/voice-notes-helpers';

export interface VoiceNoteCardProps {
  entry: EnrichedVoiceNote;
  timeZone: string;
  isUpdating?: boolean;
  onRecordListened: (voiceNoteId: string, completed: boolean) => void;
  onConvertToTask: (entry: EnrichedVoiceNote) => void;
  onEdit: (entry: EnrichedVoiceNote) => void;
  onToggleArchive: (noteId: string, archived: boolean) => void;
  onReply?: (entry: EnrichedVoiceNote) => void;
  onDelete?: (entry: EnrichedVoiceNote) => void;
}

export function VoiceNoteCard({
  entry,
  timeZone,
  isUpdating = false,
  onRecordListened,
  onConvertToTask,
  onEdit,
  onToggleArchive,
  onReply,
  onDelete,
}: VoiceNoteCardProps) {
  const { note, recorder, listenerStatuses, isListenedByCurrentUser } = entry;

  const [signedUrl, setSignedUrl] = React.useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = React.useState(false);
  const [audioError, setAudioError] = React.useState<string | null>(null);
  const recordedStartRef = React.useRef(false);

  const durationLabel = formatAudioDuration(note.duration_seconds);
  const fileSizeLabel = formatAudioFileSize(note.file_size);
  const isArchived = note.status === 'archived';
  const isConverted = note.status === 'converted';

  // 7-day auto-cleanup tracking:
  // Eligible once the OTHER founder has listened, unless converted to a task.
  const otherListener = listenerStatuses.find(
    (ls) => ls.founder.userId !== note.recorded_by,
  );
  const otherListenedAt =
    otherListener?.listened && otherListener.listenedAt
      ? new Date(otherListener.listenedAt).getTime()
      : null;
  const daysSinceOtherListened =
    otherListenedAt !== null ? (Date.now() - otherListenedAt) / (1000 * 60 * 60 * 24) : null;
  const daysRemaining =
    daysSinceOtherListened !== null ? Math.max(0, Math.ceil(7 - daysSinceOtherListened)) : null;

  const handleLoadAudio = async () => {
    if (!note.storage_path) return;
    setLoadingAudio(true);
    setAudioError(null);
    try {
      const url = await getVoiceNoteSignedPlaybackUrl(note.storage_path);
      setSignedUrl(url);
    } catch (err) {
      setAudioError(normalizeSupabaseError(err).message);
    } finally {
      setLoadingAudio(false);
    }
  };

  return (
    <article className="rounded-md border border-border/70 bg-card p-4 shadow-card transition-all duration-150 ease-brand hover:border-border hover:shadow-float dark:border-white/10 dark:hover:border-white/20 space-y-3">
      {/* Header Row */}
      <div className="flex items-start gap-3">
        <IconTile
          tint={isListenedByCurrentUser ? 'green' : 'amber'}
          size="md"
          className="mt-0.5 shrink-0"
        >
          <Mic className="h-5 w-5" aria-hidden="true" />
        </IconTile>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="text-[15px] font-semibold leading-snug text-foreground">
              {note.title ?? note.file_name ?? 'Untitled voice note'}
            </h3>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {!isListenedByCurrentUser && !isArchived ? (
                <Badge variant="warn">New</Badge>
              ) : null}
              {isConverted ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Task preserved
                </span>
              ) : daysRemaining !== null ? (
                <span
                  title={`Listened by ${otherListener?.firstName ?? 'partner'}. Auto-purges after 7 days to preserve 500 MB quota.`}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  <span>{daysRemaining === 0 ? 'Purging soon' : `Auto-deletes in ${daysRemaining}d`}</span>
                </span>
              ) : null}
              <StatusBadge domain="voice_note" status={note.status} />
            </div>
          </div>

          {/* Metadata line */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
            <span>
              Recorded by{' '}
              <strong className="font-semibold text-foreground">
                {recorder?.fullName ?? recorder?.email ?? 'Founder'}
              </strong>
            </span>
            {durationLabel ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
                <span>{durationLabel}</span>
              </span>
            ) : null}
            {fileSizeLabel ? <span className="tabular-nums text-faint">{fileSizeLabel}</span> : null}
            <span className="text-faint tabular-nums">
              {formatVoiceNoteTimestamp(note.created_at, timeZone)}
            </span>
          </div>

          {/* Manual Notes */}
          {note.description ? (
            <p className="pt-1 text-[14px] leading-relaxed text-muted-foreground whitespace-pre-wrap">
              {note.description}
            </p>
          ) : (
            <p className="pt-0.5 text-[12px] text-faint">
              No manual notes added yet.
            </p>
          )}
        </div>
      </div>

      {/* Private Signed-URL Audio Player */}
      {note.storage_path ? (
        <div className="rounded-sm bg-secondary/50 p-3 space-y-2">
          {signedUrl ? (
            <audio
              controls
              autoPlay
              src={signedUrl}
              onPlay={() => {
                if (!recordedStartRef.current) {
                  recordedStartRef.current = true;
                  onRecordListened(note.id, false);
                }
              }}
              onEnded={() => {
                onRecordListened(note.id, true);
              }}
              className="w-full h-10"
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <Headphones className="h-4 w-4 text-green-700 dark:text-green-300" aria-hidden="true" />
                <span className="truncate">{note.file_name ?? 'Audio memo'}</span>
              </div>
              <Button
                variant="tinted"
                size="sm"
                className="min-h-[44px]"
                disabled={loadingAudio}
                onClick={() => void handleLoadAudio()}
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>{loadingAudio ? 'Preparing audio…' : 'Play memo'}</span>
              </Button>
            </div>
          )}

          {audioError ? (
            <div className="flex items-center justify-between gap-2 text-[12px] text-pill-danger-text">
              <span>{audioError}</span>
              <button
                type="button"
                onClick={() => void handleLoadAudio()}
                className="inline-flex items-center gap-1 font-semibold hover:underline"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Founder Listener Tracking Pills */}
      {listenerStatuses.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {listenerStatuses.map((ls) => (
            <span
              key={ls.founder.userId}
              className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-muted-foreground"
            >
              {ls.listened ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-green-600 dark:text-green-300" aria-hidden="true" />
              ) : (
                <Circle className="h-3.5 w-3.5 text-faint" aria-hidden="true" />
              )}
              <span>
                {ls.firstName}{' '}
                {ls.completed ? 'listened' : ls.listened ? 'started' : 'unlistened'}
              </span>
            </span>
          ))}
        </div>
      ) : null}

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="tinted"
            size="sm"
            className="min-h-[44px]"
            disabled={isUpdating}
            onClick={() => onConvertToTask(entry)}
          >
            <ListTodo className="h-4 w-4" aria-hidden="true" />
            <span>Convert to task</span>
          </Button>

          {onReply ? (
            <Button
              variant="secondary"
              size="sm"
              className="min-h-[44px]"
              disabled={isUpdating}
              onClick={() => onReply(entry)}
            >
              <Reply className="h-4 w-4" aria-hidden="true" />
              <span>Reply</span>
            </Button>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {!isListenedByCurrentUser ? (
            <Button
              variant="ghost"
              size="sm"
              className="min-h-[44px]"
              disabled={isUpdating}
              onClick={() => onRecordListened(note.id, true)}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Mark listened</span>
            </Button>
          ) : null}

          <button
            type="button"
            aria-label="Edit notes"
            title="Edit manual notes"
            disabled={isUpdating}
            onClick={() => onEdit(entry)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label={isArchived ? 'Restore voice note' : 'Archive voice note'}
            title={isArchived ? 'Restore' : 'Archive'}
            disabled={isUpdating}
            onClick={() => onToggleArchive(note.id, !isArchived)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isArchived ? (
              <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Archive className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {onDelete ? (
            <button
              type="button"
              aria-label="Delete voice note"
              title="Permanently delete voice note & free storage"
              disabled={isUpdating}
              onClick={() => onDelete(entry)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
