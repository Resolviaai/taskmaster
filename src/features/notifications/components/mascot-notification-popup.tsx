import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Check, X } from 'lucide-react';

import { StatusBadge } from '@/components/common';
import { useSession } from '@/hooks/use-session';
import { queryKeys } from '@/lib/api';
import {
  coFounderOf,
  founderMascotLabel,
  mascotUrl,
  poseForNotification,
  resolveFounderIdentity,
  type PoseSlug,
} from '@/lib/mascots';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import {
  getNotificationEntityActionLabel,
  getNotificationTypeMeta,
  resolveNotificationHref,
} from '@/schemas/notifications.schema';
import {
  listNotifications,
  type NotificationRow,
} from '@/services/notifications.service';
import { useMarkNotificationRead } from '@/features/notifications/hooks/use-notifications';
import {
  hasOpenModalOrDialog,
  layoutElementPeekSpot,
  MASCOT_PEEK_PREVIEW_EVENT,
  pickNextMascotSpot,
  scanVisibleAnchorCandidates,
  type MascotPeekPreviewEventDetail,
  type MascotSpotKind,
  type MascotSpotLayout,
} from './mascot-peek-spots';

const POLL_INTERVAL_MS = 30_000;
const AMBIENT_MIN_MS = 75_000;
const AMBIENT_MAX_MS = 135_000;
const AMBIENT_AUTO_HIDE_MS = 8_500;

interface AmbientThoughtItem {
  id: string;
  title: string;
  body?: string;
  pose: PoseSlug;
  href?: string;
  actionLabel?: string;
  isPreview?: boolean;
}

const AMBIENT_THOUGHT_POOL: readonly Omit<AmbientThoughtItem, 'id'>[] = [
  {
    title: 'Anything urgent on today’s plate?',
    body: 'Tap to peek at top-priority tasks.',
    pose: '05-thinking',
    href: '/tasks',
    actionLabel: 'Open Tasks',
  },
  {
    title: 'Got a quick idea or link?',
    body: 'Drop it into Shared Inbox before it slips.',
    pose: '10-idea',
    href: '/inbox',
    actionLabel: 'Shared Inbox',
  },
  {
    title: 'Quick water & posture check!',
    body: 'Stay sharp — we’ve got big things to ship.',
    pose: '20-relaxing',
  },
  {
    title: 'Looking good! Keep the momentum.',
    body: 'Need a hand? Send me a quick nudge anytime.',
    pose: '03-thumbs-up',
    href: '/notifications',
    actionLabel: 'Send nudge',
  },
  {
    title: 'Hey! Just checking in.',
    body: 'Want to review client delivery progress?',
    pose: '01-wave',
    href: '/clients',
    actionLabel: 'View Clients',
  },
  {
    title: 'Cash flow & goals check?',
    body: 'Always good to keep an eye on the month.',
    pose: '19-progress',
    href: '/finance',
    actionLabel: 'Open Finance',
  },
];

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

function getViewportMetrics() {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 800, isDesktop: true };
  }
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    isDesktop: window.innerWidth >= 768,
  };
}

function peekAnimationClass(direction: MascotSpotLayout['peekDirection']): string {
  switch (direction) {
    case 'right':
      return 'mascot-peek-right';
    case 'left':
      return 'mascot-peek-left';
    case 'down':
      return 'mascot-peek-down';
    default:
      return 'mascot-peek-up';
  }
}

/**
 * Playful Peeking Co-Founder Mascot Notification Center mounted inside `AppShell`.
 *
 * - Rohit always sees Adarsh's mascot; Adarsh always sees Rohit's mascot.
 * - Pops out from random spots around the live UI: peeking up from behind visible
 *   cards or buttons, leaning in from left/right screen edges, or popping up from
 *   viewport corners — with a comic thought bubble + trailing thought circles.
 * - Surfaces real live notifications (Realtime + 30s poll fallback) immediately,
 *   plus occasional gentle ambient co-founder check-ins and an on-demand preview trigger.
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
  const lastSpotKindRef = React.useRef<MascotSpotKind | null>(null);
  const ambientIndexRef = React.useRef(0);

  const [queue, setQueue] = React.useState<NotificationRow[]>([]);
  const [ambient, setAmbient] = React.useState<AmbientThoughtItem | null>(null);
  const [spot, setSpot] = React.useState<MascotSpotLayout | null>(null);
  const [isHovered, setIsHovered] = React.useState(false);

  // Reset per-user seen state when switching accounts.
  React.useEffect(() => {
    initializedRef.current = false;
    setQueue([]);
    setAmbient(null);
    setSpot(null);
    if (storageKey) {
      seenIdsRef.current = readSeenIds(storageKey);
    } else {
      seenIdsRef.current = new Set();
    }
  }, [storageKey]);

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

      setAmbient(null);
      setQueue((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        const toAdd = fresh.filter((n) => !existingIds.has(n.id));
        if (toAdd.length === 0) return prev;
        return [...toAdd, ...prev].slice(0, 5);
      });
    },
    [storageKey],
  );

  // Process polled notification snapshots.
  React.useEffect(() => {
    if (!notificationsQuery.data || !storageKey) return;
    const unread = notificationsQuery.data.filter((item) => item.read_at === null);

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

  const unreadCount = React.useMemo(
    () => (notificationsQuery.data ?? []).filter((item) => item.read_at === null).length,
    [notificationsQuery.data],
  );

  const pickFreshSpot = React.useCallback(() => {
    const viewport = getViewportMetrics();
    const candidates = scanVisibleAnchorCandidates();
    const nextSpot = pickNextMascotSpot(candidates, viewport, lastSpotKindRef.current);
    lastSpotKindRef.current = nextSpot.kind;
    setSpot(nextSpot);
  }, []);

  // On-demand preview trigger (e.g. "Preview peek" button in Notifications).
  React.useEffect(() => {
    const onPreview = (event: Event) => {
      const detail = (event as CustomEvent<MascotPeekPreviewEventDetail | undefined>).detail;
      const preset = AMBIENT_THOUGHT_POOL[ambientIndexRef.current % AMBIENT_THOUGHT_POOL.length]!;
      ambientIndexRef.current += 1;

      setAmbient({
        id: `preview-${Date.now()}`,
        title: detail?.title ?? preset.title,
        body: detail?.body ?? preset.body,
        pose: detail?.pose ?? preset.pose,
        href: detail?.href ?? preset.href,
        actionLabel: detail?.actionLabel ?? preset.actionLabel,
        isPreview: true,
      });
    };

    window.addEventListener(MASCOT_PEEK_PREVIEW_EVENT, onPreview);
    return () => window.removeEventListener(MASCOT_PEEK_PREVIEW_EVENT, onPreview);
  }, []);

  // Occasional playful ambient co-founder peeks between real notifications.
  React.useEffect(() => {
    if (!organizationId || !userId) return;
    if (queue.length > 0 || ambient || pathname === '/notifications') return;

    const delayMs = AMBIENT_MIN_MS + Math.floor(Math.random() * (AMBIENT_MAX_MS - AMBIENT_MIN_MS));
    const timer = window.setTimeout(() => {
      if (document.visibilityState !== 'visible' || hasOpenModalOrDialog()) return;

      if (unreadCount > 0) {
        setAmbient({
          id: `ambient-unread-${Date.now()}`,
          title: `Psst… ${unreadCount} unread ${unreadCount === 1 ? 'alert' : 'alerts'} waiting`,
          body: 'Tap to catch up when you have a second.',
          pose: '17-reminder',
          href: '/notifications',
          actionLabel: 'View alerts',
        });
        return;
      }

      const preset = AMBIENT_THOUGHT_POOL[ambientIndexRef.current % AMBIENT_THOUGHT_POOL.length]!;
      ambientIndexRef.current += 1;
      setAmbient({
        id: `ambient-${Date.now()}`,
        ...preset,
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [organizationId, userId, queue.length, ambient, pathname, unreadCount]);

  // Auto-duck ambient/preview peeks after ~8.5s (pauses while hovering).
  React.useEffect(() => {
    if (!ambient || isHovered) return;
    const timer = window.setTimeout(() => {
      setAmbient(null);
    }, AMBIENT_AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [ambient, isHovered]);

  const activeNotification = pathname === '/notifications' ? null : (queue[0] ?? null);
  const activeAmbient = activeNotification
    ? null
    : pathname === '/notifications' && !ambient?.isPreview
      ? null
      : ambient;
  const activeKey = activeNotification?.id ?? activeAmbient?.id ?? null;

  // Pick a fresh random peeking spot each time a new notification/ambient thought activates or route changes.
  React.useEffect(() => {
    if (!activeKey) {
      setSpot(null);
      return;
    }
    // Wait one animation frame so newly navigated route cards/buttons are painted before measuring.
    const raf = window.requestAnimationFrame(() => {
      pickFreshSpot();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeKey, pathname, pickFreshSpot]);

  // Keep element-anchored peeks glued smoothly to their card/button on scroll or resize.
  React.useEffect(() => {
    if (!spot?.anchorElement) return;
    const anchorEl = spot.anchorElement;
    const kind = spot.kind === 'button-peek' ? 'button-peek' : 'card-top';
    const ratioX = spot.anchorRatioX ?? 0.78;
    let rafId: number | null = null;

    const syncPosition = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (!anchorEl.isConnected) {
          pickFreshSpot();
          return;
        }
        const rect = anchorEl.getBoundingClientRect();
        const viewport = getViewportMetrics();
        // If the anchored card scrolled off-screen, hop gracefully to another visible spot.
        if (rect.top < 110 || rect.top > viewport.height - 90) {
          pickFreshSpot();
          return;
        }
        setSpot(
          layoutElementPeekSpot(
            kind,
            { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
            viewport,
            ratioX,
            anchorEl,
          ),
        );
      });
    };

    window.addEventListener('scroll', syncPosition, { passive: true });
    window.addEventListener('resize', syncPosition, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', syncPosition);
      window.removeEventListener('resize', syncPosition);
    };
  }, [spot?.anchorElement, spot?.kind, spot?.anchorRatioX, pickFreshSpot]);

  if (!activeKey || !spot) {
    return null;
  }

  const isReal = Boolean(activeNotification);
  const remainingCount = isReal ? Math.max(0, queue.length - 1) : 0;
  const pose: PoseSlug = activeNotification
    ? poseForNotification(activeNotification.type, activeNotification.priority)
    : (activeAmbient?.pose ?? '01-wave');
  const isUrgent =
    activeNotification !== null &&
    (activeNotification.priority === 'urgent' || activeNotification.type === 'task_escalated');

  const title = activeNotification ? activeNotification.title : (activeAmbient?.title ?? '');
  const body = activeNotification ? activeNotification.body : activeAmbient?.body;
  const typeMeta = activeNotification ? getNotificationTypeMeta(activeNotification.type) : null;
  const href = activeNotification
    ? (resolveNotificationHref(activeNotification.entity_type, activeNotification.entity_id) ??
      '/notifications')
    : activeAmbient?.href;
  const actionLabel = activeNotification
    ? getNotificationEntityActionLabel(activeNotification.entity_type)
    : (activeAmbient?.actionLabel ?? 'Open');

  const handleDismiss = () => {
    setIsHovered(false);
    if (activeNotification) {
      setQueue((prev) => prev.filter((item) => item.id !== activeNotification.id));
    } else {
      setAmbient(null);
    }
  };

  const handleGotIt = () => {
    setIsHovered(false);
    if (activeNotification) {
      setQueue((prev) => prev.filter((item) => item.id !== activeNotification.id));
      markReadMutation.mutate(activeNotification.id);
    } else {
      setAmbient(null);
    }
  };

  const handleOpen = () => {
    setIsHovered(false);
    if (activeNotification) {
      setQueue((prev) => prev.filter((item) => item.id !== activeNotification.id));
      markReadMutation.mutate(activeNotification.id);
      navigate(href ?? '/notifications');
    } else if (href) {
      setAmbient(null);
      navigate(href);
    } else {
      setAmbient(null);
    }
  };

  const handleMascotClick = () => {
    if (activeNotification) {
      handleOpen();
    } else {
      // Clicking an ambient mascot playfully makes them hop to a new random hiding spot!
      pickFreshSpot();
    }
  };

  const mascotVisibleHeight = spot.mascotSize - spot.clipBottomPx;

  // Thought-bubble dots positioned between the mascot's head and the comic cloud.
  const dot1Left =
    spot.bubbleSide === 'right'
      ? Math.round(spot.mascotLeft + spot.mascotSize * 0.72)
      : Math.round(spot.mascotLeft + spot.mascotSize * 0.14);
  const dot2Left =
    spot.bubbleSide === 'right'
      ? Math.round(spot.bubbleLeft - 6)
      : Math.round(spot.bubbleLeft + spot.bubbleWidth - 8);
  const dot1Top = Math.round(spot.mascotTop + 14);
  const dot2Top = Math.round(Math.min(spot.mascotTop + 4, spot.bubbleTop + 34));

  return (
    <div
      key={activeKey}
      data-mascot-popup="true"
      role="status"
      aria-live={isUrgent ? 'assertive' : 'polite'}
      aria-label={`${coFounderName} thought notification: ${title}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      {/* 1. Peeking Co-Founder Mascot (clipped cleanly at card/button/edge boundary) */}
      <button
        type="button"
        onClick={handleMascotClick}
        aria-label={
          isReal
            ? `${coFounderName} peeking with notification: ${title}`
            : `${coFounderName} peeking — tap to hop to another spot`
        }
        style={{
          left: `${spot.mascotLeft}px`,
          top: `${spot.mascotTop}px`,
          width: `${spot.mascotSize}px`,
          height: `${mascotVisibleHeight}px`,
        }}
        className={cn(
          'pointer-events-auto fixed cursor-pointer overflow-hidden border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          peekAnimationClass(spot.peekDirection),
        )}
      >
        <img
          src={mascotUrl(coFounder, pose)}
          alt={`${coFounderName} mascot`}
          style={{
            width: `${spot.mascotSize}px`,
            height: `${spot.mascotSize}px`,
          }}
          className="mascot-bob pointer-events-none select-none object-contain drop-shadow-[0_6px_12px_rgba(23,42,30,0.24)] transition-transform duration-150 hover:scale-105"
        />
      </button>

      {/* 2. Two cute comic thought-bubble trailing circles */}
      <span
        aria-hidden="true"
        style={{ left: `${dot1Left}px`, top: `${dot1Top}px` }}
        className={cn(
          'thought-dot-1 pointer-events-none fixed h-2.5 w-2.5 rounded-full border bg-card shadow-card',
          isUrgent ? 'border-pill-danger-text/40' : 'border-green-600/25 dark:border-green-400/30',
        )}
      />
      <span
        aria-hidden="true"
        style={{ left: `${dot2Left}px`, top: `${dot2Top}px` }}
        className={cn(
          'thought-dot-2 pointer-events-none fixed h-4 w-4 rounded-full border bg-card shadow-card',
          isUrgent ? 'border-pill-danger-text/40' : 'border-green-600/25 dark:border-green-400/30',
        )}
      />

      {/* 3. Comic Thought Bubble */}
      <div
        style={{
          left: `${spot.bubbleLeft}px`,
          top: `${spot.bubbleTop}px`,
          width: `${spot.bubbleWidth}px`,
        }}
        className={cn(
          'thought-bubble-pop pointer-events-auto fixed rounded-[22px] border bg-card px-3.5 py-2.5 text-card-foreground shadow-float',
          isUrgent
            ? 'border-pill-danger-text/45 ring-2 ring-pill-danger-text/15'
            : 'border-green-600/20 dark:border-green-400/25',
        )}
      >
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 pt-0.5">
            <span className="truncate text-[11px] font-bold uppercase tracking-wide text-green-700 dark:text-green-300">
              {coFounderName}
            </span>
            {activeNotification ? (
              <StatusBadge
                domain="notification_priority"
                status={activeNotification.priority}
                className="px-1.5 py-0 text-[10px]"
              />
            ) : typeMeta ? (
              <span className="text-[11px] text-muted-foreground">{typeMeta.label}</span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss thought bubble"
            className="-mr-1.5 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-0.5 line-clamp-2 text-[13px] font-semibold leading-snug text-foreground">
          {title}
        </p>

        {body ? (
          <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-muted-foreground">
            {body}
          </p>
        ) : null}

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {href ? (
            <button
              type="button"
              onClick={handleOpen}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11.5px] font-semibold text-primary-foreground shadow-sm transition-transform hover:opacity-95 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>{actionLabel}</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}

          {isReal ? (
            <button
              type="button"
              onClick={handleGotIt}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11.5px] font-semibold text-secondary-foreground transition-colors hover:bg-accent active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Got it</span>
            </button>
          ) : null}

          {remainingCount > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQueue([]);
                navigate('/notifications');
              }}
              className="ml-auto inline-flex min-h-[32px] items-center rounded-full px-2 text-[11px] font-semibold text-green-700 hover:underline dark:text-green-300"
            >
              +{remainingCount} more
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
