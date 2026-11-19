import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowUpRight,
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  Inbox,
  ListTodo,
  Mail,
  MessageCircle,
  Mic,
  Pencil,
  Phone,
  Trash2,
  User,
  Users,
} from 'lucide-react';

import { PriorityPill, StatusBadge } from '@/components/common';
import { Button } from '@/components/ui/button';
import { IconTile, type IconTileProps } from '@/components/ui/icon-tile';
import {
  INBOX_STATUSES,
  INBOX_STATUS_META,
  type InboxSourceType,
  type InboxStatus,
} from '@/schemas/enums';
import {
  formatInboxReceivedAt,
  type EnrichedInboxItem,
} from '@/features/inbox/utils/inbox-helpers';

export interface InboxItemCardProps {
  entry: EnrichedInboxItem;
  timeZone: string;
  isUpdating?: boolean;
  onStatusChange: (itemId: string, nextStatus: InboxStatus) => void;
  onConvertToTask: (entry: EnrichedInboxItem) => void;
  onConvertToResource: (entry: EnrichedInboxItem) => void;
  onEdit: (entry: EnrichedInboxItem) => void;
  onDelete: (entry: EnrichedInboxItem) => void;
}

function getSourceVisual(sourceType: string): {
  icon: typeof Inbox;
  tint: NonNullable<IconTileProps['tint']>;
} {
  switch (sourceType as InboxSourceType) {
    case 'whatsapp':
      return { icon: MessageCircle, tint: 'green' };
    case 'email':
      return { icon: Mail, tint: 'teal' };
    case 'call':
      return { icon: Phone, tint: 'amber' };
    case 'meeting':
      return { icon: Users, tint: 'teal' };
    case 'voice_note':
      return { icon: Mic, tint: 'amber' };
    default:
      return { icon: Inbox, tint: 'neutral' };
  }
}

export function InboxItemCard({
  entry,
  timeZone,
  isUpdating = false,
  onStatusChange,
  onConvertToTask,
  onConvertToResource,
  onEdit,
  onDelete,
}: InboxItemCardProps) {
  const { item, assignedFounder, conversions, hasSafeSourceUrl } = entry;
  const { icon: SourceIcon, tint } = getSourceVisual(item.source_type);

  const taskConversions = conversions.filter((c) => c.task_id !== null);
  const resourceConversions = conversions.filter((c) => c.resource_id !== null);

  return (
    <article className="rounded-md border border-border/70 bg-card p-4 shadow-card transition-all duration-150 ease-brand hover:border-border hover:shadow-float dark:border-white/10 dark:hover:border-white/20 space-y-3">
      {/* Header Row */}
      <div className="flex items-start gap-3">
        <IconTile tint={tint} size="md" className="mt-0.5 shrink-0">
          <SourceIcon className="h-5 w-5" aria-hidden="true" />
        </IconTile>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="text-[15px] font-semibold leading-snug text-foreground">
              {item.title}
            </h3>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {item.priority ? <PriorityPill priority={item.priority} /> : null}
              <StatusBadge domain="inbox" status={item.status} />
            </div>
          </div>

          {/* Sender / Source / Owner / Received */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
            {item.sender ? (
              <span className="font-medium text-foreground/85">{item.sender}</span>
            ) : null}
            <StatusBadge domain="inbox_source" status={item.source_type} />
            {assignedFounder ? (
              <span className="inline-flex items-center gap-1">
                <User className="h-3.5 w-3.5 shrink-0 text-faint" aria-hidden="true" />
                <span>{assignedFounder.fullName ?? assignedFounder.email ?? 'Founder'}</span>
              </span>
            ) : null}
            <span className="text-faint tabular-nums">
              {formatInboxReceivedAt(item.received_at ?? item.created_at, timeZone)}
            </span>
          </div>

          {/* Body content */}
          {item.content ? (
            <p className="pt-1 text-[14px] leading-relaxed text-muted-foreground whitespace-pre-wrap">
              {item.content}
            </p>
          ) : null}

          {/* Validated external link */}
          {hasSafeSourceUrl && item.source_url ? (
            <div className="pt-1">
              <a
                href={item.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-green-700 hover:underline dark:text-green-300 break-all"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="line-clamp-1">{item.source_url}</span>
              </a>
            </div>
          ) : null}
        </div>
      </div>

      {/* Conversion Provenance Links (IN-02) */}
      {taskConversions.length > 0 || resourceConversions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-sm bg-accent/55 px-3 py-2 text-[12px]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-green-700 dark:text-green-300" aria-hidden="true" />
          <span className="font-medium text-foreground">Converted:</span>
          {taskConversions.map((conv) => (
            <Link
              key={conv.id}
              to={`/tasks?task=${conv.task_id}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-card px-3.5 font-semibold text-green-800 shadow-card transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-green-300 dark:hover:bg-secondary"
            >
              <ListTodo className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View task</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          ))}
          {resourceConversions.map((conv) => (
            <Link
              key={conv.id}
              to="/resources"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-card px-3.5 font-semibold text-green-800 shadow-card transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-green-300 dark:hover:bg-secondary"
            >
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View in resources</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          ))}
        </div>
      ) : null}

      {/* Footer Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        {/* Primary Conversion CTAs */}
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
          <Button
            variant="secondary"
            size="sm"
            className="min-h-[44px]"
            disabled={isUpdating}
            onClick={() => onConvertToResource(entry)}
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            <span>Save resource</span>
          </Button>
        </div>

        {/* Quick Status + Edit / Archive / Delete */}
        <div className="flex flex-wrap items-center gap-1.5">
          <label htmlFor={`inbox-status-select-${item.id}`} className="sr-only">
            Change status for {item.title}
          </label>
          <select
            id={`inbox-status-select-${item.id}`}
            value={item.status}
            disabled={isUpdating}
            onChange={(e) => onStatusChange(item.id, e.target.value as InboxStatus)}
            className="h-11 rounded-full border border-input bg-secondary/50 px-3 text-[12px] font-semibold text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {INBOX_STATUSES.map((st) => (
              <option key={st} value={st}>
                {INBOX_STATUS_META[st].label}
              </option>
            ))}
          </select>

          {item.status !== 'archived' ? (
            <button
              type="button"
              aria-label={`Archive "${item.title}"`}
              title="Archive"
              disabled={isUpdating}
              onClick={() => onStatusChange(item.id, 'archived')}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}

          <button
            type="button"
            aria-label={`Edit "${item.title}"`}
            title="Edit"
            disabled={isUpdating}
            onClick={() => onEdit(entry)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label={`Delete "${item.title}"`}
            title="Delete"
            disabled={isUpdating}
            onClick={() => onDelete(entry)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
