import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { useSession } from '@/hooks/use-session';
import { useAddClientNote, type ClientNoteFormValues } from '@/hooks/use-client-notes';
import { ResponsiveOverlay } from './centered-modal';

/**
 * Add-note form (clients.md §4): content is the only field and it is
 * required. The note is attributed to the signed-in founder (`created_by`).
 * Bottom sheet < 1024px, centered modal ≥ 1024px.
 */

const LABEL_CLASS = 'text-[13px] font-semibold leading-[18px] text-foreground';
const ERROR_CLASS = 'text-caption text-pill-danger-text';
const TEXTAREA_CLASS =
  'min-h-[120px] w-full rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

export interface NoteFormSheetProps {
  open: boolean;
  onClose: () => void;
  clientId: string;
  clientName: string;
}

export function NoteFormSheet({ open, onClose, clientId, clientName }: NoteFormSheetProps) {
  const { user, organization } = useSession();
  const add = useAddClientNote({
    organizationId: organization?.id,
    clientId,
    userId: user?.id,
    onSuccess: onClose,
  });

  const [content, setContent] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  // Reset exactly on the closed → open transition.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setContent('');
      setError(undefined);
      add.dismissInlineError();
    }
    wasOpen.current = open;
  }, [open, add.dismissInlineError]);

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (content.trim().length === 0) {
      setError('Write something first.');
      return;
    }
    const values: ClientNoteFormValues = { content };
    add.add(values);
  };

  return (
    <ResponsiveOverlay open={open} onClose={onClose} label={`Add note for ${clientName}`}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div>
          <h2 className="text-h2 text-foreground">Add note</h2>
          <p className="text-meta text-muted-foreground">
            Context for both founders — visible on {clientName}'s page.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="note-content" className={LABEL_CLASS}>
            Note <span aria-hidden="true" className="text-pill-danger-text">*</span>
          </label>
          <textarea
            id="note-content"
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
              setError(undefined);
            }}
            placeholder="What should we remember about this client?"
            className={TEXTAREA_CLASS}
            aria-invalid={error !== undefined}
            aria-describedby={error !== undefined ? 'note-content-error' : undefined}
          />
          {error !== undefined && (
            <p id="note-content-error" className={ERROR_CLASS}>
              {error}
            </p>
          )}
        </div>

        {add.inlineError !== null && (
          <div role="alert" className="rounded-sm bg-pill-danger p-3">
            <p className={ERROR_CLASS}>{add.inlineError}</p>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={add.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={add.isPending}>
            {add.isPending ? 'Adding…' : 'Add note'}
          </Button>
        </div>
      </form>
    </ResponsiveOverlay>
  );
}
