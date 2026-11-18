import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  RefreshCw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';

import {
  CardListSkeleton,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  StatusBadge,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { useSession } from '@/hooks/use-session';
import {
  coFounderOf,
  founderMascotLabel,
  mascotUrl,
  resolveFounderIdentity,
} from '@/lib/mascots';
import { cn } from '@/lib/utils';
import {
  computeNotificationCounts,
  filterNotifications,
  type NotificationFeedFilter,
  type NotificationPreferenceKey,
  type NotificationPreferencesValues,
  type NotificationTab,
  type SendFounderNudgeInput,
} from '@/schemas/notifications.schema';
import type { NotificationRow as NotificationRecord } from '@/services/notifications.service';
import {
  useDismissNotification,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationPreferences,
  useNotificationsList,
  useSendFounderNudge,
  useSyncOverdueReminders,
  useUpsertNotificationPreferences,
} from '@/features/notifications/hooks/use-notifications';
import { NotificationRow } from '@/features/notifications/components/notification-row';
import { triggerMascotPeekPreview } from '@/features/notifications/components/mascot-peek-spots';
import { NotificationPreferencesPanel } from '@/features/notifications/components/preferences-panel';
import { SendNudgeModal } from '@/features/notifications/components/send-nudge-modal';

/** Tracks one-time passive overdue reminder sync per (orgId, userId) per session. */
const AUTO_SYNCED_SESSIONS = new Set<string>();

export function NotificationsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { organization, user, profile, orgMembers } = useSession();

  const organizationId = organization?.id;
  const userId = user?.id;
  const senderName = profile?.full_name ?? user?.email ?? null;
  const currentFounder = resolveFounderIdentity(profile?.full_name, user?.email);
  const coFounderMascot = coFounderOf(currentFounder);
  const coFounderName = founderMascotLabel(coFounderMascot);

  const urlTab: NotificationTab =
    searchParams.get('tab') === 'preferences' ? 'preferences' : 'feed';
  const [activeTab, setActiveTab] = React.useState<NotificationTab>(urlTab);
  const [activeFilter, setActiveFilter] = React.useState<NotificationFeedFilter>('unread');
  const [nudgeModalOpen, setNudgeModalOpen] = React.useState(false);

  React.useEffect(() => {
    setActiveTab(urlTab);
  }, [urlTab]);

  const handleTabChange = React.useCallback(
    (nextTab: NotificationTab) => {
      setActiveTab(nextTab);
      const nextParams = new URLSearchParams(searchParams);
      if (nextTab === 'preferences') {
        nextParams.set('tab', 'preferences');
      } else {
        nextParams.delete('tab');
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const notificationsQuery = useNotificationsList(organizationId, userId);
  const preferencesQuery = useNotificationPreferences(organizationId, userId);

  const markReadMutation = useMarkNotificationRead(organizationId, userId);
  const markAllReadMutation = useMarkAllNotificationsRead(organizationId, userId);
  const dismissMutation = useDismissNotification(organizationId, userId);
  const sendNudgeMutation = useSendFounderNudge(organizationId, userId, senderName);
  const upsertPreferencesMutation = useUpsertNotificationPreferences(organizationId, userId);
  const syncOverdueMutation = useSyncOverdueReminders(organizationId, userId);

  const syncMutateRef = React.useRef(syncOverdueMutation.mutate);
  React.useEffect(() => {
    syncMutateRef.current = syncOverdueMutation.mutate;
  }, [syncOverdueMutation.mutate]);

  // Safe on-page overdue/escalation sync: runs silently once per session per founder.
  React.useEffect(() => {
    if (!organizationId || !userId) return;
    const sessionKey = `${organizationId}:${userId}`;
    if (AUTO_SYNCED_SESSIONS.has(sessionKey)) return;
    AUTO_SYNCED_SESSIONS.add(sessionKey);
    syncMutateRef.current({ silent: true });
  }, [organizationId, userId]);

  const notifications = notificationsQuery.data ?? [];
  const counts = React.useMemo(() => computeNotificationCounts(notifications), [notifications]);
  const filteredNotifications = React.useMemo(
    () => filterNotifications(notifications, activeFilter),
    [notifications, activeFilter],
  );

  const filterChipOptions = React.useMemo<FilterChipOption<NotificationFeedFilter>[]>(
    () => [
      { value: 'unread', label: 'Unread', count: counts.unread },
      { value: 'all', label: 'All', count: counts.all },
      { value: 'urgent_high', label: 'Urgent & High', count: counts.urgent_high },
    ],
    [counts],
  );

  const handleOpenEntity = React.useCallback(
    (notification: NotificationRecord, href: string) => {
      if (notification.read_at === null) {
        markReadMutation.mutate(notification.id);
      }
      navigate(href);
    },
    [markReadMutation, navigate],
  );

  const handleMarkRead = React.useCallback(
    (notificationId: string) => {
      markReadMutation.mutate(notificationId);
    },
    [markReadMutation],
  );

  const handleDismiss = React.useCallback(
    (notificationId: string) => {
      dismissMutation.mutate(notificationId);
    },
    [dismissMutation],
  );

  const handleMarkAllRead = React.useCallback(() => {
    if (counts.unread === 0 || markAllReadMutation.isPending) return;
    markAllReadMutation.mutate();
  }, [counts.unread, markAllReadMutation]);

  const handleCheckOverdue = React.useCallback(() => {
    if (syncOverdueMutation.isPending) return;
    syncOverdueMutation.mutate({ silent: false });
  }, [syncOverdueMutation]);

  const handleSendNudge = React.useCallback(
    async (payload: SendFounderNudgeInput) => {
      await sendNudgeMutation.mutateAsync(payload);
    },
    [sendNudgeMutation],
  );

  const handleTogglePreference = React.useCallback(
    (
      key: NotificationPreferenceKey,
      nextValue: boolean,
      currentValues: NotificationPreferencesValues,
    ) => {
      upsertPreferencesMutation.mutate({
        patch: { [key]: nextValue },
        currentValues,
      });
    },
    [upsertPreferencesMutation],
  );

  if (!organizationId || !userId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Notifications"
          subtitle="Actionable alerts, founder nudges, and reminder preferences."
        />
        <CardListSkeleton rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        subtitle="Actionable alerts, founder nudges, and reminder preferences."
        badge={
          counts.unread > 0 ? (
            <StatusBadge
              tone="solid"
              label={`${counts.unread} unread`}
              className="tabular-nums"
            />
          ) : undefined
        }
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {activeTab === 'feed' && counts.unread > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={markAllReadMutation.isPending}
                onClick={handleMarkAllRead}
                aria-label="Mark all read"
                className="min-h-[44px] min-w-[44px] px-3 sm:px-4"
              >
                <CheckCheck className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {markAllReadMutation.isPending ? 'Marking…' : 'Mark all read'}
                </span>
              </Button>
            ) : null}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => triggerMascotPeekPreview()}
              aria-label={`Preview ${coFounderName} mascot peek`}
              className="min-h-[44px] min-w-[44px] px-3 sm:px-3.5"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Preview peek</span>
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setNudgeModalOpen(true)}
              aria-label="Send nudge"
              className="min-h-[44px] min-w-[44px] px-3 sm:px-4"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="sm:hidden">Nudge</span>
              <span className="hidden sm:inline">Send nudge</span>
            </Button>
          </div>
        }
      />

      {/* Primary module view switcher: Feed vs Preferences */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Notifications sections"
          className="inline-flex rounded-full bg-secondary p-1"
        >
          <button
            type="button"
            role="tab"
            id="notifications-tab-feed"
            aria-selected={activeTab === 'feed'}
            aria-controls="notifications-panel-feed"
            onClick={() => handleTabChange('feed')}
            className={cn(
              'inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors duration-150 ease-brand',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              activeTab === 'feed'
                ? 'bg-card text-foreground shadow-card'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>Feed</span>
            {counts.unread > 0 ? (
              <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold tabular-nums text-accent-foreground">
                {counts.unread}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            role="tab"
            id="notifications-tab-preferences"
            aria-selected={activeTab === 'preferences'}
            aria-controls="notifications-panel-preferences"
            onClick={() => handleTabChange('preferences')}
            className={cn(
              'inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors duration-150 ease-brand',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              activeTab === 'preferences'
                ? 'bg-card text-foreground shadow-card'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Preferences</span>
          </button>
        </div>

        {activeTab === 'feed' ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={syncOverdueMutation.isPending}
            onClick={handleCheckOverdue}
            className="min-h-[44px]"
          >
            <RefreshCw
              className={cn(
                'h-4 w-4',
                syncOverdueMutation.isPending && 'animate-spin motion-reduce:animate-none',
              )}
              aria-hidden="true"
            />
            <span>
              {syncOverdueMutation.isPending ? 'Checking reminders…' : 'Check overdue reminders'}
            </span>
          </Button>
        ) : null}
      </div>

      {/* Feed Panel */}
      {activeTab === 'feed' ? (
        <section
          id="notifications-panel-feed"
          role="tabpanel"
          aria-labelledby="notifications-tab-feed"
          aria-live="polite"
          className="space-y-4"
        >
          <FilterChips
            options={filterChipOptions}
            value={activeFilter}
            onChange={setActiveFilter}
            ariaLabel="Filter notifications"
          />

          {notificationsQuery.isLoading ? (
            <CardListSkeleton rows={4} />
          ) : notificationsQuery.isError ? (
            <ErrorState
              title="Unable to load notifications"
              error={notificationsQuery.error}
              onRetry={() => void notificationsQuery.refetch()}
            />
          ) : filteredNotifications.length === 0 ? (
            activeFilter === 'unread' ? (
              <div className="max-w-4xl rounded-md bg-card p-6 text-center shadow-card sm:p-8">
                <div className="mx-auto flex h-24 w-24 items-end justify-center overflow-hidden rounded-full bg-accent">
                  <img
                    src={mascotUrl(coFounderMascot, '11-happy-done')}
                    alt={`${coFounderName} mascot`}
                    className="h-24 w-24 select-none object-contain drop-shadow-sm"
                  />
                </div>
                <h2 className="mt-4 text-h2 text-foreground">You're all caught up</h2>
                <p className="mx-auto mt-1.5 max-w-md text-meta text-muted-foreground">
                  {counts.all > 0
                    ? `No unread alerts from ${coFounderName} or the workspace right now. Switch to All to review earlier alerts.`
                    : `No unread alerts right now. Run an overdue check or send a quick nudge to ${coFounderName}.`}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {counts.all > 0 ? (
                    <Button
                      variant="tinted"
                      onClick={() => setActiveFilter('all')}
                      className="min-h-[44px]"
                    >
                      View all ({counts.all})
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    disabled={syncOverdueMutation.isPending}
                    onClick={handleCheckOverdue}
                    className="min-h-[44px]"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Check overdue reminders</span>
                  </Button>
                </div>
              </div>
            ) : activeFilter === 'urgent_high' ? (
              <EmptyState
                icon={ShieldAlert}
                iconTint="amber"
                title="No urgent or high-priority alerts"
                description="Critical escalations, overdue commitments, and high-priority nudges will appear here."
                actionLabel="Check overdue reminders"
                onAction={handleCheckOverdue}
              />
            ) : (
              <EmptyState
                icon={Bell}
                iconTint="neutral"
                title="No notifications yet"
                description="Task assignments, overdue escalations, and founder nudges will show up here as your team works."
                actionLabel="Send founder nudge"
                onAction={() => setNudgeModalOpen(true)}
              />
            )
          ) : (
            <div className="max-w-4xl space-y-3" role="feed" aria-label="Notifications feed">
              {filteredNotifications.map((notification) => {
                const isRowBusy =
                  (markReadMutation.isPending && markReadMutation.variables === notification.id) ||
                  (dismissMutation.isPending && dismissMutation.variables === notification.id);

                return (
                  <NotificationRow
                    key={notification.id}
                    notification={notification}
                    mascotFounder={coFounderMascot}
                    onOpenEntity={handleOpenEntity}
                    onMarkRead={handleMarkRead}
                    onDismiss={handleDismiss}
                    isBusy={isRowBusy}
                  />
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section
          id="notifications-panel-preferences"
          role="tabpanel"
          aria-labelledby="notifications-tab-preferences"
        >
          <NotificationPreferencesPanel
            preferences={preferencesQuery.data}
            isLoading={preferencesQuery.isLoading}
            isError={preferencesQuery.isError}
            error={preferencesQuery.error}
            isSaving={upsertPreferencesMutation.isPending}
            onRetry={() => void preferencesQuery.refetch()}
            onToggle={handleTogglePreference}
          />
        </section>
      )}

      <SendNudgeModal
        open={nudgeModalOpen}
        onClose={() => setNudgeModalOpen(false)}
        organizationId={organizationId}
        currentUserId={userId}
        senderFounder={currentFounder}
        orgMembers={orgMembers}
        isSubmitting={sendNudgeMutation.isPending}
        onSubmit={handleSendNudge}
      />
    </div>
  );
}
