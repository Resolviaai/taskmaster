import * as React from 'react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  updateVoiceNoteSchema,
  type UpdateVoiceNoteInput,
} from '@/schemas/voice-notes.schema';
import type { VoiceNoteRow } from '@/services/voice-notes.service';

export interface EditVoiceNoteSheetProps {
  open: boolean;
  onClose: () => void;
  note: VoiceNoteRow | null;
  isSubmitting: boolean;
  onSave: (noteId: string, input: UpdateVoiceNoteInput) => Promise<void>;
}

export function EditVoiceNoteSheet({
  open,
  onClose,
  note,
  isSubmitting,
  onSave,
}: EditVoiceNoteSheetProps) {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !note) return;
    setTitle(note.title ?? '');
    setDescription(note.description ?? '');
    setErrorMsg(null);
  }, [open, note]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note) return;
    setErrorMsg(null);

    const payload: UpdateVoiceNoteInput = { title, description };
    const parsed = updateVoiceNoteSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Review the fields and try again.');
      return;
    }

    try {
      await onSave(note.id, payload);
      onClose();
    } catch {
      // Error toast displayed by hook
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Edit manual notes"
      description="Manual notes only — automatic audio transcription is not enabled."
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="edit-voice-note-form"
            variant="primary"
            disabled={isSubmitting || !title.trim()}
          >
            {isSubmitting ? 'Saving…' : 'Save notes'}
          </Button>
        </div>
      }
    >
      <form id="edit-voice-note-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {errorMsg}
          </div>
        ) : null}

        <div>
          <label htmlFor="edit-vn-title" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Title
          </label>
          <Input
            id="edit-vn-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
          />
        </div>

        <div>
          <label htmlFor="edit-vn-notes" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Manual notes
          </label>
          <textarea
            id="edit-vn-notes"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Summarize takeaways, client promises, or timestamps…"
            className="w-full rounded-sm border border-input bg-card px-3.5 py-2.5 text-body text-foreground placeholder:text-faint focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </form>
    </ModalSheet>
  );
}
