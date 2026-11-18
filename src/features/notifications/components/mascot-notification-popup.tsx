import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Check, X } from 'lucide-react';

import { StatusBadge } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useSession } from '@/hooks/use-session';
import { queryKeys } from '@/lib/api';
import {
  coFounderOf,
  founderMascotLabel,
  mascotUrl,
  poseForNotification,
  resolveFounderIdentity,
} from '@/lib/mascots';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import {
  formatRelativeTimestamp,
  getNotificationEntityActionLabel,
  getNotificationTypeMeta,
  resolveNotificationHref,
} from '@/schemas/notifications.schema';
import {
  listNotifications,
  type NotificationRow,
} from '@/services/notifications.service';
import { useMarkNotificationRead } from '@/features/notifications/hooks/use-notifications';

const POLL_INTERVAL_MS = 30_000;

function readSeenIds(storageKey: string): Set<string> {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // Ignore storage errors (private mode / quota).
  }
  return new Set();
}

function writeSeenIds(storageKey: string, ids: Set<string>): void {
  try {
    // Bound stored IDs to the most recent 200 to prevent unbounded growth.
    const arr = Array.from(ids).slice(-200);
    sessionStorage.setItem(storageKey, JSON.stringify(arr));
  } catch {
    // Ignore storage errors.
  }
}

function isPopupWorthyOnBoot(item: NotificationRow): boolean {
  return (
    item.type === 'nudge' ||
    item.priority === 'urgent' ||
    item.priority === 'high' ||
    item.type === 'task_escalated'
  );
}

/**
 * Global live Mascot Notification popup mounted inside `AppShell`.
 *
 * Always renders the *co-founder's* mascot (Rohit sees Adarsh's mascot;
 * Adarsh sees Rohit's mascot) in an expressive pose matching the alert's
 * type and urgency. Combines Supabase Realtime INSERT listening with a
 * lightweight 30s React Query poll fallback so nudges and escalations pop
 * up live on both mobile and desktop without blocking the FAB or tab bar.
 */
export function MascotNotificationCenter() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const { organization, user, profile } = useSession();

  const organizationId = organization?.id;
  const userId = user?.id;

  const currentFounder = resolveFounderIdentity(profile?.full_name, user?.email);
  const coFounder = coFounderOf(currentFounder);
  const coFounderName = founderMascotLabel(coFounder);

  const storageKey = userId ? `taskmaster:mascot-notified:${userId}` : null;
  const seenIdsRef = React.useRef<Set<string>>(new Set());
  const initializedRef = React.useRef(false);

  const [queue, setQueue] = React.useState<NotificationRow[]>([]);

  // Reset per-user seen state when switching accounts.
  React.useEffect(() => {
    initializedRef.current = false;
    setQueue([]);
    if (storageKey) {
      seenIdsRef.current = readSeenIds(storageKey);
    } else {
      seenIdsRef.current = new Set();
    }
  }, [storageKey]);

  // Lightweight background poll of unread/recent notifications (shared cache with NotificationsPage).
  const notificationsQuery = useQuery({
    queryKey:
      organizationId && userId
        ? queryKeys.notifications.list(organizationId, userId)
        : (['notifications', 'list', 'disabled'] as const),
    queryFn: () => listNotifications(organizationId!, userId!, 50),
    enabled: Boolean(organizationId && userId),
    staleTime: 15_000,
    refetchInterval: POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
  });

  const markReadMutation = useMarkNotificationRead(organizationId, userId);

  const enqueueNotifications = React.useCallback(
    (incoming: NotificationRow[]) => {
      if (!storageKey || incoming.length === 0) return;

      const fresh = incoming.filter(
        (item) => item.read_at === null && !seenIdsRef.current.has(item.id),
      );
      if (fresh.length === 0) return;

      for (const item of fresh) {
        seenIdsRef.current.add(item.id);
      }
      writeSeenIds(storageKey, seenIdsRef.current);

      setQueue((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        const toAdd = fresh.filter((n) => !existingIds.has(n.id));
        if (toAdd.length === 0) return prev;
        return [...toAdd, ...prev].slice(0, 5);
      });
    },
    [storageKey],
  );

  // Process polled notification snapshots: on initial boot surface at most 1
  // unseen urgent/high/nudge alert; on subsequent polls surface any newly arrived unread alert.
  React.useEffect(() => {
    if (!notificationsQuery.data || !storageKey) return;
    const unread = notificationsQuery.data.filter((item) => item.read_at === null);

    // Drop any queued items that were already read/dismissed elsewhere (e.g. NotificationsPage).
    const unreadIdSet = new Set(unread.map((item) => item.id));
    setQueue((prev) => {
      const next = prev.filter((item) => unreadIdSet.has(item.id));
      return next.length === prev.length ? prev : next;
    });

    if (!initializedRef.current) {
      initializedRef.current = true;
      const unseenImportant = unread.filter(
        (item) => !seenIdsRef.current.has(item.id) && isPopupWorthyOnBoot(item),
      );
      // Mark all other pre-existing unread rows as already seen for popup purposes
      // so we don't flood the user with old notifications on login.
      for (const item of unread) {
        if (unseenImportant[0] && item.id === unseenImportant[0].id) continue;
        seenIdsRef.current.add(item.id);
      }
      writeSeenIds(storageKey, seenIdsRef.current);

      if (unseenImportant[0]) {
        enqueueNotifications([unseenImportant[0]]);
      }
      return;
    }

    enqueueNotifications(unread);
  }, [notificationsQuery.data, storageKey, enqueueNotifications]);

  // Realtime subscription for instant co-founder nudges & alerts.
  React.useEffect(() => {
    if (!organizationId || !userId) return;

    const channel = supabase
      .channel(`mascot-notifications:${organizationId}:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as NotificationRow | null;
          if (!row || row.organization_id !== organizationId) return;

          enqueueNotifications([row]);
          void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
          void queryClient.invalidateQueries({
            queryKey: queryKeys.notifications.unreadCount(organizationId, userId),
          });
          void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [organizationId, userId, enqueueNotifications, queryClient]);

  const active = queue[0];

  // Don't float duplicate popups on top of the Notifications feed itself.
  if (!active || pathname === '/notifications') {
    return null;
  }

  const remainingCount = queue.length - 1;
  const pose = poseForNotification(active.type, active.priority);
  const typeMeta = getNotificationTypeMeta(active.type);
  const href = resolveNotificationHref(active.entity_type, active.entity_id);
  const actionLabel = getNotificationEntityActionLabel(active.entity_type);
  const relativeTime = formatRelativeTimestamp(active.created_at);
  const isUrgent = active.priority === 'urgent' || active.type === 'task_escalated';

  const popCurrent = () => {
    setQueue((prev) => prev.filter((item) => item.id !== active.id));
  };

  const handleGotIt = () => {
    popCurrent();
    markReadMutation.mutate(active.id);
  };

  const handleOpen = () => {
    popCurrent();
    markReadMutation.mutate(active.id);
    navigate(href ?? '/notifications');
  };

  return (
    <aside
      role="status"
      aria-live={isUrgent ? 'assertive' : 'polite'}
      aria-label={`Notification from ${coFounderName}`}
      className={cn(
        'pointer-events-none fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-40 mx-auto max-w-[400px]',
        'md:inset-x-auto md:right-6 md:top-[4.75rem] md:mx-0 md:w-[400px]',
      )}
    >
      <div
        className={cn(
          'pointer-events-auto relative overflow-hidden rounded-lg bg-card p-3.5 shadow-float transition-all duration-200 ease-brand',
          'ring-1',
          isUrgent
            ? 'ring-pill-danger-text/35 dark:ring-pill-danger-text/45'
            : 'ring-green-600/25 dark:ring-green-400/25',
        )}
      >
        <div className="flex items-start gap-3">
          {/* Co-founder mascot avatar (Rohit sees Adarsh, Adarsh sees Rohit) */}
          <div
            className={cn(
              'relative flex h-16 w-16 shrink-0 items-end justify-center overflow-hidden rounded-md sm:h-[72px] sm:w-[72px]',
              isUrgent
                ? 'bg-pill-danger'
                : active.priority === 'high'
                  ? 'bg-pill-warn'
                  : 'bg-accent',
            )}
          >
            <img
              src={mascotUrl(coFounder, pose)}
              alt={`${coFounderName} mascot`}
              className="h-16 w-16 select-none object-contain drop-shadow-sm sm:h-[72px] sm:w-[72px]"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="truncate text-[12px] font-semibold text-foreground">
                  {coFounderName}
                </span>
                <span className="text-[12px] text-faint" aria-hidden="true">
                  ·
                </span>
                <span className="truncate text-[12px] text-muted-foreground">
                  {typeMeta.label}
                </span>
                <StatusBadge domain="notification_priority" status={active.priority} />
              </div>

              <button
                type="button"
                onClick={popCurrent}
                aria-label="Snooze notification popup"
                className="-mr-1.5 -mt-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-0.5 line-clamp-2 text-[14px] font-semibold leading-snug text-foreground">
              {active.title}
            </p>

            {active.body ? (
              <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted-foreground">
                {active.body}
              </p>
            ) : null}

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={handleOpen}
                className="min-h-[44px] px-3.5 text-[13px]"
              >
                <span>{href ? actionLabel : 'View feed'}</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={handleGotIt}
                className="min-h-[44px] px-3 text-[13px]"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Got it</span>
              </Button>

              {remainingCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setQueue([]);
                    navigate('/notifications');
                  }}
                  className="ml-auto inline-flex min-h-[44px] items-center rounded-full px-2.5 text-[12px] font-semibold text-green-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-green-300"
                >
                  +{remainingCount} more
                </button>
              ) : relativeTime ? (
                <span className="ml-auto text-[12px] tabular-nums text-faint">{relativeTime}</span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
