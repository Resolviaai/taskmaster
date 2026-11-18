import * as React from 'react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  INBOX_SOURCE_TYPES,
  INBOX_SOURCE_TYPE_META,
  INBOX_STATUSES,
  INBOX_STATUS_META,
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  type InboxSourceType,
  type InboxStatus,
  type TaskPriority,
} from '@/schemas/enums';
import {
  createInboxItemSchema,
  updateInboxItemSchema,
  type CreateInboxItemInput,
  type UpdateInboxItemInput,
} from '@/schemas/inbox.schema';
import type { InboxItemRow } from '@/services/inbox.service';
import type { FounderMember } from '@/services/tasks.service';

export interface CaptureInboxSheetProps {
  open: boolean;
  onClose: () => void;
  editingItem?: InboxItemRow | null;
  founders: readonly FounderMember[];
  isSubmitting: boolean;
  onCreate: (input: CreateInboxItemInput) => Promise<void>;
  onUpdate?: (itemId: string, input: UpdateInboxItemInput) => Promise<void>;
}

const SELECT_CLASSES =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export function CaptureInboxSheet({
  open,
  onClose,
  editingItem,
  founders,
  isSubmitting,
  onCreate,
  onUpdate,
}: CaptureInboxSheetProps) {
  const titleRef = React.useRef<HTMLInputElement>(null);
  const isEditing = Boolean(editingItem);

  const [title, setTitle] = React.useState('');
  const [content, setContent] = React.useState('');
  const [sender, setSender] = React.useState('');
  const [sourceType, setSourceType] = React.useState<InboxSourceType>('manual');
  const [sourceUrl, setSourceUrl] = React.useState('');
  const [priority, setPriority] = React.useState<TaskPriority>('medium');
  const [status, setStatus] = React.useState<InboxStatus>('unprocessed');
  const [assignedTo, setAssignedTo] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setTitle(editingItem.title);
      setContent(editingItem.content ?? '');
      setSender(editingItem.sender ?? '');
      setSourceType((editingItem.source_type as InboxSourceType) || 'manual');
      setSourceUrl(editingItem.source_url ?? '');
      setPriority((editingItem.priority as TaskPriority) || 'medium');
      setStatus((editingItem.status as InboxStatus) || 'unprocessed');
      setAssignedTo(editingItem.assigned_to ?? '');
    } else {
      setTitle('');
      setContent('');
      setSender('');
      setSourceType('manual');
      setSourceUrl('');
      setPriority('medium');
      setStatus('unprocessed');
      setAssignedTo('');
    }
    setErrorMsg(null);
    const timer = window.setTimeout(() => titleRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open, editingItem]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isEditing && editingItem && onUpdate) {
      const payload: UpdateInboxItemInput = {
        title,
        content,
        sender,
        source_type: sourceType,
        source_url: sourceUrl,
        priority,
        status,
        assigned_to: assignedTo || null,
      };
      const parsed = updateInboxItemSchema.safeParse(payload);
      if (!parsed.success) {
        setErrorMsg(parsed.error.issues[0]?.message ?? 'Review the form fields.');
        return;
      }
      try {
        await onUpdate(editingItem.id, payload);
        onClose();
      } catch {
        // Error toast already displayed
      }
      return;
    }

    const payload: CreateInboxItemInput = {
      title,
      content,
      sender,
      source_type: sourceType,
      source_url: sourceUrl,
      priority,
      assigned_to: assignedTo || null,
    };

    const parsed = createInboxItemSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Review the form fields.');
      return;
    }

    try {
      await onCreate(payload);
      onClose();
    } catch {
      // Error toast already displayed
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit inbox item' : 'Capture to Shared Inbox'}
      description={
        isEditing
          ? 'Update details, status, or owner before converting.'
          : 'Log a client request, link, or follow-up so nothing gets lost in chats.'
      }
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="inbox-capture-form"
            variant="primary"
            disabled={isSubmitting || !title.trim()}
          >
            {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Capture item'}
          </Button>
        </div>
      }
    >
      <form id="inbox-capture-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {errorMsg}
          </div>
        ) : null}

        <div>
          <label htmlFor="inbox-title" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Title
          </label>
          <Input
            ref={titleRef}
            id="inbox-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Client asked for Q4 reel pricing"
            maxLength={200}
            required
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="inbox-sender" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Sender / client (optional)
            </label>
            <Input
              id="inbox-sender"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="e.g. BlockEdge · Arjun"
              maxLength={160}
            />
          </div>

          <div>
            <label htmlFor="inbox-source-type" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Source
            </label>
            <select
              id="inbox-source-type"
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as InboxSourceType)}
              className={SELECT_CLASSES}
            >
              {INBOX_SOURCE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {INBOX_SOURCE_TYPE_META[st].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="inbox-source-url" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Reference link (optional, http:// or https://)
          </label>
          <Input
            id="inbox-source-url"
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://…"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="inbox-priority" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Priority
            </label>
            <select
              id="inbox-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className={SELECT_CLASSES}
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {TASK_PRIORITY_META[p].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="inbox-assignee" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Owner (optional)
            </label>
            <select
              id="inbox-assignee"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              className={SELECT_CLASSES}
            >
              <option value="">Unassigned</option>
              {founders.map((f) => (
                <option key={f.userId} value={f.userId}>
                  {f.fullName ?? f.email ?? 'Founder'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isEditing ? (
          <div>
            <label htmlFor="inbox-status" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Triage status
            </label>
            <select
              id="inbox-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as InboxStatus)}
              className={SELECT_CLASSES}
            >
              {INBOX_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {INBOX_STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div>
          <label htmlFor="inbox-content" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Message / notes (optional)
          </label>
          <textarea
            id="inbox-content"
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste context, client requirements, or key details…"
            className="w-full rounded-sm border border-input bg-card px-3.5 py-2.5 text-body text-foreground placeholder:text-faint focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </form>
    </ModalSheet>
  );
}
