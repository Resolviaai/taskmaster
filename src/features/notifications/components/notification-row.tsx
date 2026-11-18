import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Briefcase,
  Check,
  CheckSquare,
  Clock,
  Film,
  GitBranch,
  Inbox,
  Send,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';

import { StatusBadge } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  founderMascotLabel,
  mascotUrl,
  poseForNotification,
  type Founder,
} from '@/lib/mascots';
import { cn } from '@/lib/utils';
import {
  formatRelativeTimestamp,
  getNotificationEntityActionLabel,
  getNotificationTypeMeta,
  resolveNotificationHref,
  type NotificationIconKey,
} from '@/schemas/notifications.schema';
import type { NotificationRow as NotificationRecord } from '@/services/notifications.service';

const NOTIFICATION_ICONS: Readonly<Record<NotificationIconKey, LucideIcon>> = {
  task_assigned: CheckSquare,
  task_due: Clock,
  task_escalated: AlertTriangle,
  nudge: Send,
  finance: Wallet,
  client: Users,
  project: Briefcase,
  workflow: GitBranch,
  inbox: Inbox,
  editor: Film,
  system: Bell,
};

export interface NotificationRowProps {
  notification: NotificationRecord;
  /** Co-founder mascot shown on notifications (Rohit sees Adarsh; Adarsh sees Rohit). */
  mascotFounder: Founder;
  onOpenEntity: (notification: NotificationRecord, href: string) => void;
  onMarkRead: (notificationId: string) => void;
  onDismiss: (notificationId: string) => void;
  isBusy?: boolean;
}

const TINT_BG: Readonly<Record<'green' | 'amber' | 'teal' | 'red' | 'neutral', string>> = {
  green: 'bg-accent',
  amber: 'bg-pill-warn',
  teal: 'bg-pill-info',
  red: 'bg-pill-danger',
  neutral: 'bg-secondary',
};

const TINT_ICON: Readonly<Record<'green' | 'amber' | 'teal' | 'red' | 'neutral', string>> = {
  green: 'text-green-800 dark:text-green-300',
  amber: 'text-pill-warn-text',
  teal: 'text-pill-info-text',
  red: 'text-pill-danger-text',
  neutral: 'text-muted-foreground',
};

/**
 * Single actionable notification row (DESIGN-SYSTEM.md §7–§8):
 * - Co-founder mascot portrait in expressive pose by notification type & urgency
 * - Subtle type micro-badge + unread indicator dot
 * - Priority pill via `StatusBadge` (`notification_priority` domain)
 * - Relative timestamp (`tabular-nums`)
 * - Deep-link CTA, single Mark read, and Dismiss (all ≥ 44px touch targets)
 */
export function NotificationRow({
  notification,
  mascotFounder,
  onOpenEntity,
  onMarkRead,
  onDismiss,
  isBusy = false,
}: NotificationRowProps) {
  const isUnread = notification.read_at === null;
  const typeMeta = getNotificationTypeMeta(notification.type);
  const Icon = NOTIFICATION_ICONS[typeMeta.iconKey];
  const href = resolveNotificationHref(notification.entity_type, notification.entity_id);
  const entityActionLabel = getNotificationEntityActionLabel(notification.entity_type);
  const relativeTime = formatRelativeTimestamp(notification.created_at);
  const mascotPose = poseForNotification(notification.type, notification.priority);
  const mascotName = founderMascotLabel(mascotFounder);

  return (
    <article
      aria-label={`${isUnread ? 'Unread notification: ' : ''}${notification.title}`}
      className={cn(
        'group relative flex flex-col gap-3 rounded-md bg-card p-4 shadow-card transition-all duration-150 ease-brand hover:shadow-float',
        isUnread && 'ring-1 ring-green-500/25 dark:ring-green-400/25',
      )}
    >
      <div className="flex items-start gap-3.5">
        <div className="relative shrink-0 pt-0.5">
          <div
            className={cn(
              'flex h-14 w-14 items-end justify-center overflow-hidden rounded-md',
              TINT_BG[typeMeta.tint],
            )}
          >
            <img
              src={mascotUrl(mascotFounder, mascotPose)}
              alt={`${mascotName} mascot`}
              loading="lazy"
              className="h-14 w-14 select-none object-contain drop-shadow-sm"
            />
          </div>
          <span
            aria-hidden="true"
            className={cn(
              'absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-card shadow-card ring-1 ring-border',
              TINT_ICON[typeMeta.tint],
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
          {isUnread ? (
            <span
              aria-hidden="true"
              className="absolute -left-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-green-600 ring-2 ring-card dark:bg-green-400"
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-caption text-muted-foreground">{typeMeta.label}</span>
            <StatusBadge domain="notification_priority" status={notification.priority} />
            {relativeTime ? (
              <time
                dateTime={notification.created_at}
                title={new Date(notification.created_at).toLocaleString('en-IN')}
                className="ml-auto text-caption font-medium tabular-nums text-faint"
              >
                {relativeTime}
              </time>
            ) : null}
          </div>

          <h3
            className={cn(
              'mt-1 text-body leading-snug text-foreground',
              isUnread ? 'font-semibold' : 'font-medium text-foreground/90',
            )}
          >
            {notification.title}
          </h3>

          {notification.body ? (
            <p className="mt-1 text-meta leading-relaxed text-muted-foreground">
              {notification.body}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-3">
        {href ? (
          <Button
            variant="tinted"
            size="sm"
            disabled={isBusy}
            onClick={() => onOpenEntity(notification, href)}
            className="mr-auto min-h-[44px] px-4"
          >
            <span>{entityActionLabel}</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : null}

        {isUnread ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => onMarkRead(notification.id)}
            aria-label={`Mark "${notification.title}" as read`}
            className="min-h-[44px] px-3.5"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Mark read</span>
          </Button>
        ) : null}

        <Button
          variant="ghost"
          size="sm"
          disabled={isBusy}
          onClick={() => onDismiss(notification.id)}
          aria-label={`Dismiss "${notification.title}"`}
          className="min-h-[44px] px-3.5 text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          <span>Dismiss</span>
        </Button>
      </div>
    </article>
  );
}
