import * as React from 'react';

import { ModalSheet, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { normalizeSupabaseError } from '@/lib/api';
import { EDITOR_STATUS_META, EDITOR_STATUSES, type EditorStatus } from '@/schemas/enums';
import type { EnrichedEditor } from '@/services/editors.service';
import { useCreateEditor, useUpdateEditor } from '../hooks/use-editors';

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[96px] w-full rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export interface EditorFormModalProps {
  open: boolean;
  onClose: () => void;
  organizationId: string | undefined;
  editingEditor: EnrichedEditor | null;
}

export function EditorFormModal({
  open,
  onClose,
  organizationId,
  editingEditor,
}: EditorFormModalProps) {
  const toast = useToast();
  const createMut = useCreateEditor(organizationId);
  const updateMut = useUpdateEditor(organizationId);

  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [status, setStatus] = React.useState<EditorStatus>('active');
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    if (editingEditor) {
      setName(editingEditor.name);
      setEmail(editingEditor.email ?? '');
      setPhone(editingEditor.phone ?? '');
      setStatus(editingEditor.status as EditorStatus);
      setNotes(editingEditor.notes ?? '');
    } else {
      setName('');
      setEmail('');
      setPhone('');
      setStatus('active');
      setNotes('');
    }
    setError(null);
  }, [open, editingEditor]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingEditor) {
        await updateMut.mutateAsync({
          id: editingEditor.id,
          name,
          email: email || null,
          phone: phone || null,
          status,
          notes: notes || null,
        });
        toast.success('Editor profile updated.');
      } else {
        await createMut.mutateAsync({
          name,
          email: email || null,
          phone: phone || null,
          status,
          notes: notes || null,
        });
        toast.success('Editor added to roster.');
      }
      onClose();
    } catch (err) {
      setError(normalizeSupabaseError(err).message);
    }
  };

  const isBusy = createMut.isPending || updateMut.isPending;

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={editingEditor ? 'Edit editor' : 'Add editor to roster'}
      description="Internal operational contact record only — editors do not receive Taskmaster logins."
      size="md"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isBusy} className="min-h-[44px]">
            Cancel
          </Button>
          <Button
            type="submit"
            form="editor-form"
            disabled={isBusy}
            className="min-h-[44px]"
          >
            {isBusy ? 'Saving…' : editingEditor ? 'Save changes' : 'Add editor'}
          </Button>
        </div>
      }
    >
      <form id="editor-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
          >
            {error}
          </div>
        ) : null}

        <div>
          <label htmlFor="ed-name" className="mb-1.5 block text-[13px] font-semibold">
            Full name *
          </label>
          <Input
            id="ed-name"
            required
            autoFocus
            placeholder="e.g. Kabir Sharma"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="ed-phone" className="mb-1.5 block text-[13px] font-semibold">
              Phone / WhatsApp
            </label>
            <Input
              id="ed-phone"
              type="tel"
              placeholder="+91 98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="ed-email" className="mb-1.5 block text-[13px] font-semibold">
              Email
            </label>
            <Input
              id="ed-email"
              type="email"
              placeholder="editor@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="ed-status" className="mb-1.5 block text-[13px] font-semibold">
            Availability status
          </label>
          <select
            id="ed-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as EditorStatus)}
            className={SELECT_CLASS}
          >
            {EDITOR_STATUSES.map((s) => (
              <option key={s} value={s}>
                {EDITOR_STATUS_META[s].label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ed-notes" className="mb-1.5 block text-[13px] font-semibold">
            Rate & performance notes
          </label>
          <textarea
            id="ed-notes"
            placeholder="e.g. ₹2,500/reel · Premiere Pro + After Effects · Fast turnaround on crypto explainers"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={TEXTAREA_CLASS}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
