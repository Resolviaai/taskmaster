import * as React from 'react';
import { Plus, Send, Trash2, UserPlus } from 'lucide-react';

import { ModalSheet, StatusBadge } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  SHARE_CHANNELS,
  logShareEventSchema,
  resolvePostShareStatus,
  type LogShareEventPayload,
} from '@/schemas/client-sharing.schema';
import type { ClientSharedItemStatus } from '@/schemas/enums';
import { cn } from '@/lib/utils';
import type {
  SharedItemWithContext,
  SharingClientOption,
} from '@/services/client-sharing.service';
import { suggestNextVersion } from '@/features/client-sharing/utils';

export interface LogShareModalProps {
  open: boolean;
  onClose: () => void;
  item: SharedItemWithContext | null;
  clientOption?: SharingClientOption | null;
  onSubmit: (itemId: string, payload: LogShareEventPayload) => Promise<void>;
  isSubmitting?: boolean;
}

interface RecipientDraft {
  key: string;
  contact_name: string;
  contact_email: string;
}

let draftCounter = 0;
function newRecipientDraft(name = '', email = ''): RecipientDraft {
  return {
    key: `rec-${++draftCounter}`,
    contact_name: name,
    contact_email: email,
  };
}

/**
 * "Log Share" ModalSheet (User Story CS-01):
 * Records a `client_share_events` row + `client_share_recipients` row(s) and
 * transitions `client_shared_items` to `'shared'` or `'updated'` with the new version.
 */
export function LogShareModal({
  open,
  onClose,
  item,
  clientOption,
  onSubmit,
  isSubmitting = false,
}: LogShareModalProps) {
  const formId = React.useId();

  const [channel, setChannel] = React.useState<string>('WhatsApp');
  const [versionShared, setVersionShared] = React.useState<string>('v1.0');
  const [nextStatus, setNextStatus] = React.useState<'shared' | 'updated'>('shared');
  const [notes, setNotes] = React.useState<string>('');
  const [recipients, setRecipients] = React.useState<RecipientDraft[]>([newRecipientDraft()]);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !item) return;

    const currentStatus = item.status as ClientSharedItemStatus;
    setChannel(item.latestEvent?.channel || 'WhatsApp');
    setVersionShared(suggestNextVersion(item.current_version, currentStatus));
    setNextStatus(resolvePostShareStatus(currentStatus));
    setNotes('');
    setErrorMessage(null);

    // Pre-fill primary CRM contact or client email if available for speed
    const primaryContact =
      clientOption?.contacts.find((c) => c.is_primary) ?? clientOption?.contacts[0];
    if (primaryContact) {
      setRecipients([newRecipientDraft(primaryContact.name, primaryContact.email ?? '')]);
    } else if (clientOption?.email) {
      setRecipients([newRecipientDraft(clientOption.name, clientOption.email)]);
    } else {
      setRecipients([newRecipientDraft()]);
    }
  }, [open, item, clientOption]);

  if (!item) return null;

  const addRecipientRow = () => {
    setRecipients((prev) => [...prev, newRecipientDraft()]);
  };

  const addQuickContact = (name: string, email: string | null) => {
    setRecipients((prev) => {
      const normalizedEmail = (email ?? '').trim().toLowerCase();
      const alreadyExists = prev.some(
        (r) =>
          (normalizedEmail && r.contact_email.trim().toLowerCase() === normalizedEmail) ||
          r.contact_name.trim().toLowerCase() === name.trim().toLowerCase(),
      );
      if (alreadyExists) return prev;

      // Replace first empty row if unused
      if (
        prev.length === 1 &&
        !prev[0]!.contact_name.trim() &&
        !prev[0]!.contact_email.trim()
      ) {
        return [newRecipientDraft(name, email ?? '')];
      }
      return [...prev, newRecipientDraft(name, email ?? '')];
    });
  };

  const updateRecipient = (
    key: string,
    field: 'contact_name' | 'contact_email',
    value: string,
  ) => {
    setRecipients((prev) => prev.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  };

  const removeRecipient = (key: string) => {
    setRecipients((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  };

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = logShareEventSchema.safeParse({
      channel,
      version_shared: versionShared,
      next_status: nextStatus,
      notes,
      recipients: recipients.map((r) => ({
        contact_name: r.contact_name,
        contact_email: r.contact_email,
      })),
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Please review the form fields.');
      return;
    }

    await onSubmit(item.id, parsed.data);
  };

  const quickContacts = clientOption?.contacts ?? [];

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      size="lg"
      title="Log share event"
      description={`Record delivery details for "${item.title}" (${item.client?.name ?? 'Client'}).`}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={isSubmitting}
            className="min-h-[44px]"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Logging share…' : 'Log share'}</span>
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleFormSubmit} className="space-y-5" noValidate>
        {/* Current state summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-secondary/70 px-3.5 py-2.5 text-[13px]">
          <span className="font-semibold text-foreground">{item.title}</span>
          <div className="flex items-center gap-2">
            {item.current_version ? (
              <span className="text-[12px] font-medium text-muted-foreground">
                Current: {item.current_version}
              </span>
            ) : null}
            <StatusBadge domain="client_shared_item" status={item.status} />
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-[13px] font-medium text-pill-danger-text"
          >
            {errorMessage}
          </div>
        ) : null}

        {/* Channel picker */}
        <div>
          <span className="mb-2 block text-[13px] font-semibold text-foreground">
            Channel <span className="text-red-600">*</span>
          </span>
          <div className="flex flex-wrap gap-2">
            {SHARE_CHANNELS.map((ch) => {
              const active = channel === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex min-h-[44px] items-center rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-150',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'bg-lime-300 text-green-900 shadow-card dark:bg-lime-300/20 dark:text-lime-300'
                      : 'bg-secondary text-muted-foreground hover:text-foreground',
                  )}
                >
                  {ch}
                </button>
              );
            })}
          </div>
        </div>

        {/* Version + Post-share status */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${formId}-version`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Version shared <span className="text-red-600">*</span>
            </label>
            <Input
              id={`${formId}-version`}
              value={versionShared}
              onChange={(e) => setVersionShared(e.target.value)}
              placeholder="e.g. v1.0, v2.1"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Update item status to
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['shared', 'updated'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={nextStatus === status}
                  onClick={() => setNextStatus(status)}
                  className={cn(
                    'flex min-h-[48px] items-center justify-center rounded-sm border text-[13px] font-semibold transition-colors',
                    nextStatus === status
                      ? 'border-green-500 bg-accent text-accent-foreground'
                      : 'border-input bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  {status === 'shared' ? 'Shared' : 'Updated'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Recipients */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-foreground">
              Recipients <span className="text-red-600">*</span>
            </span>
            <Button
              type="button"
              variant="tinted"
              size="sm"
              onClick={addRecipientRow}
              className="min-h-[44px]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add recipient</span>
            </Button>
          </div>

          {/* 1-click CRM contact quick-add */}
          {quickContacts.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-muted-foreground">Quick-add from CRM:</span>
              {quickContacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => addQuickContact(contact.name, contact.email)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-border bg-secondary/70 px-3.5 text-[12px] font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <UserPlus className="h-3 w-3" aria-hidden="true" />
                  <span>{contact.name}</span>
                </button>
              ))}
            </div>
          ) : null}

          <div className="space-y-2.5">
            {recipients.map((rec, index) => (
              <div
                key={rec.key}
                className="grid grid-cols-1 gap-2 rounded-sm border border-border bg-secondary/30 p-3 sm:grid-cols-[1fr_1fr_auto]"
              >
                <Input
                  value={rec.contact_name}
                  onChange={(e) => updateRecipient(rec.key, 'contact_name', e.target.value)}
                  placeholder="Recipient name"
                  aria-label={`Recipient ${index + 1} name`}
                />
                <Input
                  type="email"
                  value={rec.contact_email}
                  onChange={(e) => updateRecipient(rec.key, 'contact_email', e.target.value)}
                  placeholder="recipient@client.com"
                  aria-label={`Recipient ${index + 1} email`}
                />
                <button
                  type="button"
                  disabled={recipients.length <= 1}
                  onClick={() => removeRecipient(rec.key)}
                  aria-label={`Remove recipient ${index + 1}`}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 dark:hover:text-pill-danger-text"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Share event notes */}
        <div>
          <label htmlFor={`${formId}-notes`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Delivery notes (optional)
          </label>
          <textarea
            id={`${formId}-notes`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Drive link reference, revisions summarized, follow-up date…"
            rows={3}
            maxLength={2000}
            className="flex w-full rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </form>
    </ModalSheet>
  );
}
