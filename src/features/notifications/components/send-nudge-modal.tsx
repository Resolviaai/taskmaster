import * as React from 'react';
import { Send } from 'lucide-react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ProfileRow } from '@/hooks/use-session';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { NotificationPriority } from '@/schemas/enums';
import {
  NUDGE_ENTITY_TYPES,
  NUDGE_ENTITY_TYPE_LABELS,
  sendFounderNudgeSchema,
  type NudgeEntityType,
  type SendFounderNudgeInput,
} from '@/schemas/notifications.schema';
import { useNudgeEntityOptions } from '@/features/notifications/hooks/use-notifications';

export interface SendNudgeModalProps {
  open: boolean;
  onClose: () => void;
  organizationId: string | undefined;
  currentUserId: string | undefined;
  orgMembers: readonly ProfileRow[];
  isSubmitting: boolean;
  onSubmit: (payload: SendFounderNudgeInput) => Promise<void>;
}

const NUDGE_PRIORITIES: readonly { value: NotificationPriority; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

const TEXTAREA_CLASS =
  'flex min-h-[96px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

function getDefaultRecipientId(
  orgMembers: readonly ProfileRow[],
  currentUserId: string | undefined,
): string {
  const otherFounder = orgMembers.find((member) => member.id !== currentUserId);
  if (otherFounder) return otherFounder.id;
  return orgMembers[0]?.id ?? currentUserId ?? '';
}

/**
 * Founder-to-founder nudge modal (NF-02):
 * Sends a concise, actionable notification to the other founder (or a personal
 * reminder), optionally deep-linked to a task, client, project, or module.
 */
export function SendNudgeModal({
  open,
  onClose,
  organizationId,
  currentUserId,
  orgMembers,
  isSubmitting,
  onSubmit,
}: SendNudgeModalProps) {
  const [recipientUserId, setRecipientUserId] = React.useState(() =>
    getDefaultRecipientId(orgMembers, currentUserId),
  );
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [priority, setPriority] = React.useState<NotificationPriority>('high');
  const [entityType, setEntityType] = React.useState<NudgeEntityType | ''>('');
  const [entityId, setEntityId] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const needsRecordPicker =
    entityType === 'task' || entityType === 'client' || entityType === 'project';
  const entityOptionsQuery = useNudgeEntityOptions(organizationId, open && needsRecordPicker);

  React.useEffect(() => {
    if (!open) return;
    setRecipientUserId(getDefaultRecipientId(orgMembers, currentUserId));
    setTitle('');
    setBody('');
    setPriority('high');
    setEntityType('');
    setEntityId('');
    setFieldErrors({});
  }, [open, orgMembers, currentUserId]);

  const recordOptions = React.useMemo(() => {
    const data = entityOptionsQuery.data;
    if (!data) return [];
    if (entityType === 'task') return data.tasks;
    if (entityType === 'client') return data.clients;
    if (entityType === 'project') return data.projects;
    return [];
  }, [entityOptionsQuery.data, entityType]);

  const handleEntityTypeChange = (nextType: NudgeEntityType | '') => {
    setEntityType(nextType);
    setEntityId('');
    setFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy.entity_type;
      delete copy.entity_id;
      return copy;
    });
  };

  const handleFormSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const candidate: SendFounderNudgeInput = {
      recipient_user_id: recipientUserId,
      title,
      body: body.trim() || null,
      priority,
      entity_type: entityType === '' ? null : entityType,
      entity_id: needsRecordPicker && entityId ? entityId : null,
    };

    const parsed = sendFounderNudgeSchema.safeParse(candidate);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '_root');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    try {
      await onSubmit(candidate);
      onClose();
    } catch {
      // Error toast is already surfaced by useSendFounderNudge.onError; keep modal open for retry.
    }
  };

  const recipientId = React.useId();
  const titleId = React.useId();
  const bodyId = React.useId();
  const entityTypeId = React.useId();
  const entityIdInputId = React.useId();

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Send founder nudge"
      description="Send a short, actionable alert directly to your co-founder's feed."
      size="md"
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
            form="send-founder-nudge-form"
            variant="primary"
            disabled={isSubmitting || !recipientUserId}
            className="min-h-[44px]"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{isSubmitting ? 'Sending…' : 'Send nudge'}</span>
          </Button>
        </div>
      }
    >
      <form id="send-founder-nudge-form" onSubmit={handleFormSubmit} className="space-y-4">
        {/* Recipient picker */}
        <div>
          <span
            id={recipientId}
            className="mb-1.5 block text-[13px] font-semibold text-foreground"
          >
            Recipient
          </span>
          {orgMembers.length > 0 ? (
            <div
              role="radiogroup"
              aria-labelledby={recipientId}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {orgMembers.map((member) => {
                const isSelected = recipientUserId === member.id;
                const isSelf = member.id === currentUserId;
                const label = member.full_name?.trim() || member.email || 'Founder';

                return (
                  <button
                    key={member.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setRecipientUserId(member.id)}
                    className={cn(
                      'flex min-h-[48px] items-center gap-3 rounded-sm border px-3 py-2 text-left transition-all duration-150 ease-brand',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                      isSelected
                        ? 'border-green-600 bg-accent text-accent-foreground shadow-card dark:border-green-400'
                        : 'border-border bg-card text-foreground hover:bg-secondary',
                    )}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-900 text-caption font-semibold text-white dark:bg-green-700">
                      {initialsOf(member.full_name, member.email)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold leading-tight">
                        {label}
                      </span>
                      <span className="block truncate text-caption text-muted-foreground">
                        {isSelf ? 'Self reminder' : 'Co-founder'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="rounded-sm bg-secondary px-3.5 py-2.5 text-meta text-muted-foreground">
              No active workspace founders found.
            </p>
          )}
          {fieldErrors.recipient_user_id ? (
            <p role="alert" className="mt-1 text-caption text-pill-danger-text">
              {fieldErrors.recipient_user_id}
            </p>
          ) : null}
        </div>

        {/* Headline */}
        <div>
          <label
            htmlFor={titleId}
            className="mb-1.5 block text-[13px] font-semibold text-foreground"
          >
            Action headline
          </label>
          <Input
            id={titleId}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (fieldErrors.title) {
                setFieldErrors((prev) => ({ ...prev, title: '' }));
              }
            }}
            placeholder="e.g. Confirm BlockEdge sample cut before 5 PM"
            maxLength={140}
            autoFocus
            aria-invalid={Boolean(fieldErrors.title)}
          />
          {fieldErrors.title ? (
            <p role="alert" className="mt-1 text-caption text-pill-danger-text">
              {fieldErrors.title}
            </p>
          ) : null}
        </div>

        {/* Context note */}
        <div>
          <label
            htmlFor={bodyId}
            className="mb-1.5 block text-[13px] font-semibold text-foreground"
          >
            Context <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id={bodyId}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Keep it brief — what decision or follow-up is needed?"
            maxLength={600}
            className={TEXTAREA_CLASS}
          />
          {fieldErrors.body ? (
            <p role="alert" className="mt-1 text-caption text-pill-danger-text">
              {fieldErrors.body}
            </p>
          ) : null}
        </div>

        {/* Priority */}
        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Urgency
          </span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Nudge urgency">
            {NUDGE_PRIORITIES.map((option) => {
              const isSelected = priority === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setPriority(option.value)}
                  className={cn(
                    'inline-flex min-h-[44px] items-center justify-center rounded-full px-4 text-[13px] font-semibold transition-colors duration-150 ease-brand',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                    isSelected
                      ? 'bg-lime-300 text-green-900 shadow-card dark:bg-lime-300/20 dark:text-lime-300'
                      : 'bg-secondary text-muted-foreground hover:text-foreground',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional entity link */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={entityTypeId}
              className="mb-1.5 block text-[13px] font-semibold text-foreground"
            >
              Link to module <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <select
              id={entityTypeId}
              value={entityType}
              onChange={(e) => handleEntityTypeChange(e.target.value as NudgeEntityType | '')}
              className={SELECT_CLASS}
            >
              <option value="">No link</option>
              {NUDGE_ENTITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {NUDGE_ENTITY_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
            {fieldErrors.entity_type ? (
              <p role="alert" className="mt-1 text-caption text-pill-danger-text">
                {fieldErrors.entity_type}
              </p>
            ) : null}
          </div>

          {needsRecordPicker ? (
            <div>
              <label
                htmlFor={entityIdInputId}
                className="mb-1.5 block text-[13px] font-semibold text-foreground"
              >
                Specific {NUDGE_ENTITY_TYPE_LABELS[entityType].toLowerCase()}{' '}
                <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <select
                id={entityIdInputId}
                value={entityId}
                onChange={(e) => setEntityId(e.target.value)}
                disabled={entityOptionsQuery.isLoading}
                className={SELECT_CLASS}
              >
                <option value="">
                  {entityOptionsQuery.isLoading
                    ? 'Loading…'
                    : `Any ${NUDGE_ENTITY_TYPE_LABELS[entityType].toLowerCase()}`}
                </option>
                {recordOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
      </form>
    </ModalSheet>
  );
}
