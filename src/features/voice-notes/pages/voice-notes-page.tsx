import * as React from 'react';
import {
  CheckCircle2,
  Info,
  Mic,
  Plus,
  Search,
  X,
} from 'lucide-react';

import {
  CardListSkeleton,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  SearchInput,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import type { VoiceNoteFilterChip } from '@/schemas/voice-notes.schema';
import {
  cleanupExpiredVoiceNotes,
  type VoiceNoteRow,
} from '@/services/voice-notes.service';
import {
  useConvertVoiceNoteToTask,
  useDeleteVoiceNote,
  useMarkVoiceNoteListened,
  useUpdateVoiceNote,
  useUploadVoiceNote,
  useVoiceNotesWorkspace,
} from '@/features/voice-notes/hooks/use-voice-notes';
import {
  computeVoiceNoteChipCounts,
  enrichVoiceNotes,
  filterVoiceNotes,
  type EnrichedVoiceNote,
} from '@/features/voice-notes/utils/voice-notes-helpers';
import { ConvertVoiceNoteToTaskSheet } from '@/features/voice-notes/components/convert-voice-note-to-task-sheet';
import { EditVoiceNoteSheet } from '@/features/voice-notes/components/edit-voice-note-sheet';
import { RecordUploadSheet } from '@/features/voice-notes/components/record-upload-sheet';
import { VoiceNoteCard } from '@/features/voice-notes/components/voice-note-card';

const CIRCULAR_ICON_BTN_CLASS =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card text-foreground shadow-card transition-all duration-150 ease-brand hover:border-border hover:shadow-float active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border-white/10';

export function VoiceNotesPage() {
  const { organization, user } = useSession();
  const organizationId = organization?.id;
  const currentUserId = user?.id ?? null;
  const timeZone = organization?.timezone ?? 'Asia/Kolkata';

  const [activeChip, setActiveChip] = React.useState<VoiceNoteFilterChip>('all');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');

  const [captureOpen, setCaptureOpen] = React.useState(false);
  const [editingNote, setEditingNote] = React.useState<VoiceNoteRow | null>(null);
  const [convertingEntry, setConvertingEntry] = React.useState<EnrichedVoiceNote | null>(null);
  const [deletingEntry, setDeletingEntry] = React.useState<EnrichedVoiceNote | null>(null);
  const [replyingTo, setReplyingTo] = React.useState<{
    noteId: string;
    title: string;
    recorderName: string;
  } | null>(null);

  const workspaceQuery = useVoiceNotesWorkspace(organizationId);
  const uploadMutation = useUploadVoiceNote(organizationId, currentUserId ?? undefined);
  const updateMutation = useUpdateVoiceNote(organizationId);
  const deleteMutation = useDeleteVoiceNote(organizationId);
  const listenedMutation = useMarkVoiceNoteListened(organizationId, currentUserId ?? undefined);
  const convertTaskMutation = useConvertVoiceNoteToTask(
    organizationId,
    currentUserId ?? undefined,
  );

  // Auto-clean voice notes listened to 7+ days ago (except converted tasks)
  React.useEffect(() => {
    if (organizationId) {
      void cleanupExpiredVoiceNotes(organizationId);
    }
  }, [organizationId]);

  const enrichedNotes = React.useMemo(() => {
    if (!workspaceQuery.data) return [];
    return enrichVoiceNotes(workspaceQuery.data, currentUserId);
  }, [workspaceQuery.data, currentUserId]);

  const chipCounts = React.useMemo(
    () => computeVoiceNoteChipCounts(enrichedNotes),
    [enrichedNotes],
  );

  const chipOptions: FilterChipOption<VoiceNoteFilterChip>[] = React.useMemo(
    () => [
      { value: 'all', label: 'All', count: chipCounts.all },
      { value: 'unlistened', label: 'Unlistened by me', count: chipCounts.unlistened },
      { value: 'uploaded', label: 'Uploaded', count: chipCounts.uploaded },
      { value: 'archived', label: 'Archived', count: chipCounts.archived },
    ],
    [chipCounts],
  );

  const filteredNotes = React.useMemo(
    () => filterVoiceNotes(enrichedNotes, activeChip, searchQuery),
    [enrichedNotes, activeChip, searchQuery],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Voice Notes"
        subtitle="Private founder audio memos with listener tracking and manual notes."
        actions={
          <>
            <button
              type="button"
              aria-label={searchOpen ? 'Close search' : 'Search voice notes'}
              aria-expanded={searchOpen}
              onClick={() => {
                setSearchOpen((prev) => {
                  if (prev) setSearchQuery('');
                  return !prev;
                });
              }}
              className={cn(
                CIRCULAR_ICON_BTN_CLASS,
                searchOpen && 'bg-accent text-accent-foreground',
              )}
            >
              {searchOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Search className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <Button
              variant="primary"
              onClick={() => {
                setReplyingTo(null);
                setCaptureOpen(true);
              }}
              className="min-h-[44px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Record / Upload</span>
              <span className="sm:hidden">New</span>
            </Button>
          </>
        }
      />

      {/* Honest product boundary notice — NO fake transcription */}
      <div className="flex items-center gap-2.5 rounded-md bg-card px-4 py-3 text-[13px] text-muted-foreground shadow-card dark:border dark:border-border">
        <Info className="h-4 w-4 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" />
        <span>Manual notes only — automatic audio transcription is not enabled.</span>
      </div>

      {searchOpen ? (
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search voice notes by title, manual notes, file, or founder…"
          autoFocus
        />
      ) : null}

      {workspaceQuery.isLoading ? (
        <div className="flex items-center gap-2 overflow-hidden py-1" aria-label="Loading filters">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-28 shrink-0 rounded-full" />
          ))}
        </div>
      ) : (
        <FilterChips
          options={chipOptions}
          value={activeChip}
          onChange={setActiveChip}
          ariaLabel="Voice note filters"
          activeTone="lime"
        />
      )}

      {workspaceQuery.isLoading ? (
        <CardListSkeleton rows={4} />
      ) : workspaceQuery.isError ? (
        <ErrorState
          title="Could not load voice notes"
          error={workspaceQuery.error}
          onRetry={() => void workspaceQuery.refetch()}
        />
      ) : filteredNotes.length === 0 ? (
        searchQuery.trim().length > 0 ? (
          <EmptyState
            icon={Search}
            iconTint="neutral"
            title={`No voice notes match “${searchQuery.trim()}”`}
            description="Try another keyword or clear your search."
            actionLabel="Clear search"
            onAction={() => setSearchQuery('')}
          />
        ) : activeChip === 'unlistened' ? (
          <EmptyState
            icon={CheckCircle2}
            iconTint="green"
            title="All caught up"
            description="You have listened to every active voice note."
          />
        ) : activeChip === 'archived' ? (
          <EmptyState
            icon={Mic}
            iconTint="neutral"
            title="No archived voice notes"
            description="Archived memos appear here when you want to keep your active feed clean."
          />
        ) : (
          <EmptyState
            icon={Mic}
            iconTint="green"
            title="No voice notes yet"
            description="Record an audio memo in your browser or upload an audio file to share context with your co-founder."
            actionLabel="Record or upload"
            onAction={() => setCaptureOpen(true)}
          />
        )
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredNotes.map((entry) => (
            <VoiceNoteCard
              key={entry.note.id}
              entry={entry}
              timeZone={timeZone}
              isUpdating={updateMutation.isPending || deleteMutation.isPending}
              onRecordListened={(voiceNoteId, completed) =>
                listenedMutation.mutate({ voiceNoteId, completed })
              }
              onConvertToTask={(e) => setConvertingEntry(e)}
              onEdit={(e) => setEditingNote(e.note)}
              onToggleArchive={(noteId, archive) =>
                updateMutation.mutate({
                  noteId,
                  input: { status: archive ? 'archived' : 'uploaded' },
                  successMessage: archive ? 'Voice note archived' : 'Voice note restored',
                })
              }
              onReply={(e) => {
                setReplyingTo({
                  noteId: e.note.id,
                  title: e.note.title ?? e.note.file_name ?? 'Voice memo',
                  recorderName: e.recorder?.fullName ?? e.recorder?.email ?? 'Co-founder',
                });
                setCaptureOpen(true);
              }}
              onDelete={(e) => setDeletingEntry(e)}
            />
          ))}
        </div>
      )}

      {/* Record / Upload Modal */}
      <RecordUploadSheet
        open={captureOpen}
        onClose={() => {
          setCaptureOpen(false);
          setReplyingTo(null);
        }}
        replyTo={replyingTo}
        isUploading={uploadMutation.isPending}
        onUpload={async (file, metadata) => {
          await uploadMutation.mutateAsync({ file, metadata });
        }}
      />

      {/* Edit Manual Notes Modal */}
      <EditVoiceNoteSheet
        open={Boolean(editingNote)}
        onClose={() => setEditingNote(null)}
        note={editingNote}
        isSubmitting={updateMutation.isPending}
        onSave={async (noteId, input) => {
          await updateMutation.mutateAsync({
            noteId,
            input,
            successMessage: 'Manual notes saved',
          });
        }}
      />

      {/* Convert to Task Modal */}
      <ConvertVoiceNoteToTaskSheet
        open={Boolean(convertingEntry)}
        onClose={() => setConvertingEntry(null)}
        entry={convertingEntry}
        currentUserId={currentUserId}
        founders={workspaceQuery.data?.founders ?? []}
        isSubmitting={convertTaskMutation.isPending}
        onConvert={async (input) => {
          await convertTaskMutation.mutateAsync(input);
        }}
      />

      {/* Delete Voice Note Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        tone="destructive"
        title="Permanently delete voice note?"
        description={`This will delete "${deletingEntry?.note.title ?? 'Untitled memo'}" and permanently remove its audio file from storage to free up your 500 MB quota. This action cannot be undone.`}
        confirmLabel={deleteMutation.isPending ? 'Deleting…' : 'Delete note'}
        isLoading={deleteMutation.isPending}
        onConfirm={async () => {
          if (!deletingEntry) return;
          try {
            await deleteMutation.mutateAsync({
              noteId: deletingEntry.note.id,
              storagePath: deletingEntry.note.storage_path,
            });
            setDeletingEntry(null);
          } catch {
            // Handled by toast in mutation hook
          }
        }}
      />
    </div>
  );
}

export default VoiceNotesPage;
