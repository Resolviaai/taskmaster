import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/components/common';
import { normalizeSupabaseError, nowIso, queryKeys } from '@/lib/api';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferencesValues,
  type SendFounderNudgeInput,
  type UpdateNotificationPreferencesInput,
} from '@/schemas/notifications.schema';
import {
  dismissNotification,
  getNotificationPreferences,
  listNotifications,
  listNudgeEntityOptions,
  markAllNotificationsRead,
  markNotificationRead,
  sendFounderNudge,
  syncOverdueEscalationReminders,
  upsertNotificationPreferences,
  type EscalationSyncResult,
  type NotificationPreferencesRow,
  type NotificationRow,
  type NudgeEntityOptions,
} from '@/services/notifications.service';

/* ========================================================================== */
/* Shared Invalidation Helper                                                 */
/* ========================================================================== */

function invalidateNotificationCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  organizationId: string | undefined,
  userId: string | undefined,
): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
  if (organizationId && userId) {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.notifications.unreadCount(organizationId, userId),
    });
  }
  void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
}

/* ========================================================================== */
/* Queries                                                                    */
/* ========================================================================== */

export function useNotificationsList(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  return useQuery<NotificationRow[], Error>({
    queryKey: queryKeys.notifications.list(
      organizationId ?? 'unknown',
      userId ?? 'unknown',
    ),
    enabled: Boolean(organizationId && userId),
    staleTime: 20_000,
    queryFn: () => {
      if (!organizationId || !userId) {
        throw new Error('Workspace session is not ready yet.');
      }
      return listNotifications(organizationId, userId, 100);
    },
  });
}

export function useNotificationPreferences(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  return useQuery<NotificationPreferencesRow | null, Error>({
    queryKey: queryKeys.notifications.preferences(
      organizationId ?? 'unknown',
      userId ?? 'unknown',
    ),
    enabled: Boolean(organizationId && userId),
    staleTime: 60_000,
    queryFn: () => {
      if (!organizationId || !userId) {
        throw new Error('Workspace session is not ready yet.');
      }
      return getNotificationPreferences(organizationId, userId);
    },
  });
}

export function useNudgeEntityOptions(
  organizationId: string | undefined,
  enabled: boolean,
) {
  return useQuery<NudgeEntityOptions, Error>({
    queryKey: ['notifications', 'nudge-entities', organizationId ?? 'unknown'] as const,
    enabled: Boolean(organizationId && enabled),
    staleTime: 30_000,
    queryFn: () => {
      if (!organizationId) {
        throw new Error('Workspace session is not ready yet.');
      }
      return listNudgeEntityOptions(organizationId);
    },
  });
}

/* ========================================================================== */
/* Optimistic Mutations                                                       */
/* ========================================================================== */

interface ListMutationContext {
  previousList?: NotificationRow[];
  previousUnread?: number;
}

export function useMarkNotificationRead(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<NotificationRow, Error, string, ListMutationContext>({
    mutationFn: (notificationId: string) => {
      if (!organizationId || !userId) {
        throw new Error('Workspace session is not ready yet.');
      }
      return markNotificationRead(organizationId, userId, notificationId);
    },
    onMutate: async (notificationId) => {
      if (!organizationId || !userId) return {};
      const listKey = queryKeys.notifications.list(organizationId, userId);
      const unreadKey = queryKeys.notifications.unreadCount(organizationId, userId);

      await Promise.all([
        queryClient.cancelQueries({ queryKey: listKey }),
        queryClient.cancelQueries({ queryKey: unreadKey }),
      ]);

      const previousList = queryClient.getQueryData<NotificationRow[]>(listKey);
      const previousUnread = queryClient.getQueryData<number>(unreadKey);

      let wasUnread = false;
      const readAt = nowIso();

      if (previousList) {
        queryClient.setQueryData<NotificationRow[]>(
          listKey,
          previousList.map((row) => {
            if (row.id !== notificationId) return row;
            if (row.read_at === null) wasUnread = true;
            return { ...row, read_at: row.read_at ?? readAt };
          }),
        );
      }

      if (wasUnread && typeof previousUnread === 'number') {
        queryClient.setQueryData<number>(unreadKey, Math.max(0, previousUnread - 1));
      }

      return { previousList, previousUnread };
    },
    onError: (err, _id, ctx) => {
      if (organizationId && userId) {
        if (ctx?.previousList !== undefined) {
          queryClient.setQueryData(
            queryKeys.notifications.list(organizationId, userId),
            ctx.previousList,
          );
        }
        if (ctx?.previousUnread !== undefined) {
          queryClient.setQueryData(
            queryKeys.notifications.unreadCount(organizationId, userId),
            ctx.previousUnread,
          );
        }
      }
      toast.error({
        title: 'Could not mark notification read',
        description: normalizeSupabaseError(err).message,
      });
    },
    onSettled: () => {
      invalidateNotificationCaches(queryClient, organizationId, userId);
    },
  });
}

export function useMarkAllNotificationsRead(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<{ updatedCount: number }, Error, void, ListMutationContext>({
    mutationFn: () => {
      if (!organizationId || !userId) {
        throw new Error('Workspace session is not ready yet.');
      }
      return markAllNotificationsRead(organizationId, userId);
    },
    onMutate: async () => {
      if (!organizationId || !userId) return {};
      const listKey = queryKeys.notifications.list(organizationId, userId);
      const unreadKey = queryKeys.notifications.unreadCount(organizationId, userId);

      await Promise.all([
        queryClient.cancelQueries({ queryKey: listKey }),
        queryClient.cancelQueries({ queryKey: unreadKey }),
      ]);

      const previousList = queryClient.getQueryData<NotificationRow[]>(listKey);
      const previousUnread = queryClient.getQueryData<number>(unreadKey);
      const readAt = nowIso();

      if (previousList) {
        queryClient.setQueryData<NotificationRow[]>(
          listKey,
          previousList.map((row) => (row.read_at ? row : { ...row, read_at: readAt })),
        );
      }
      queryClient.setQueryData<number>(unreadKey, 0);

      return { previousList, previousUnread };
    },
    onSuccess: (result) => {
      if (result.updatedCount > 0) {
        toast.success(
          result.updatedCount === 1
            ? '1 notification marked as read'
            : `${result.updatedCount} notifications marked as read`,
        );
      }
    },
    onError: (err, _vars, ctx) => {
      if (organizationId && userId) {
        if (ctx?.previousList !== undefined) {
          queryClient.setQueryData(
            queryKeys.notifications.list(organizationId, userId),
            ctx.previousList,
          );
        }
        if (ctx?.previousUnread !== undefined) {
          queryClient.setQueryData(
            queryKeys.notifications.unreadCount(organizationId, userId),
            ctx.previousUnread,
          );
        }
      }
      toast.error({
        title: 'Could not mark all notifications read',
        description: normalizeSupabaseError(err).message,
      });
    },
    onSettled: () => {
      invalidateNotificationCaches(queryClient, organizationId, userId);
    },
  });
}

export function useDismissNotification(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<void, Error, string, ListMutationContext>({
    mutationFn: (notificationId: string) => {
      if (!organizationId || !userId) {
        throw new Error('Workspace session is not ready yet.');
      }
      return dismissNotification(organizationId, userId, notificationId);
    },
    onMutate: async (notificationId) => {
      if (!organizationId || !userId) return {};
      const listKey = queryKeys.notifications.list(organizationId, userId);
      const unreadKey = queryKeys.notifications.unreadCount(organizationId, userId);

      await Promise.all([
        queryClient.cancelQueries({ queryKey: listKey }),
        queryClient.cancelQueries({ queryKey: unreadKey }),
      ]);

      const previousList = queryClient.getQueryData<NotificationRow[]>(listKey);
      const previousUnread = queryClient.getQueryData<number>(unreadKey);

      const target = previousList?.find((row) => row.id === notificationId);
      if (previousList) {
        queryClient.setQueryData<NotificationRow[]>(
          listKey,
          previousList.filter((row) => row.id !== notificationId),
        );
      }
      if (target && target.read_at === null && typeof previousUnread === 'number') {
        queryClient.setQueryData<number>(unreadKey, Math.max(0, previousUnread - 1));
      }

      return { previousList, previousUnread };
    },
    onError: (err, _id, ctx) => {
      if (organizationId && userId) {
        if (ctx?.previousList !== undefined) {
          queryClient.setQueryData(
            queryKeys.notifications.list(organizationId, userId),
            ctx.previousList,
          );
        }
        if (ctx?.previousUnread !== undefined) {
          queryClient.setQueryData(
            queryKeys.notifications.unreadCount(organizationId, userId),
            ctx.previousUnread,
          );
        }
      }
      toast.error({
        title: 'Could not dismiss notification',
        description: normalizeSupabaseError(err).message,
      });
    },
    onSettled: () => {
      invalidateNotificationCaches(queryClient, organizationId, userId);
    },
  });
}

export function useSendFounderNudge(
  organizationId: string | undefined,
  userId: string | undefined,
  senderName: string | null,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<void, Error, SendFounderNudgeInput>({
    mutationFn: (input) => {
      if (!organizationId) {
        throw new Error('Workspace session is not ready yet.');
      }
      return sendFounderNudge(organizationId, senderName, input);
    },
    onSuccess: (_void, vars) => {
      const isSelf = vars.recipient_user_id === userId;
      toast.success(isSelf ? 'Reminder saved to your feed' : 'Founder nudge sent');
    },
    onError: (err) => {
      toast.error({
        title: 'Could not send nudge',
        description: normalizeSupabaseError(err).message,
      });
    },
    onSettled: () => {
      invalidateNotificationCaches(queryClient, organizationId, userId);
    },
  });
}

interface PreferencesMutationContext {
  previous?: NotificationPreferencesRow | null;
}

export function useUpsertNotificationPreferences(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<
    NotificationPreferencesRow,
    Error,
    {
      patch: UpdateNotificationPreferencesInput;
      currentValues: NotificationPreferencesValues;
    },
    PreferencesMutationContext
  >({
    mutationFn: ({ patch, currentValues }) => {
      if (!organizationId || !userId) {
        throw new Error('Workspace session is not ready yet.');
      }
      return upsertNotificationPreferences(organizationId, userId, patch, currentValues);
    },
    onMutate: async ({ patch, currentValues }) => {
      if (!organizationId || !userId) return {};
      const key = queryKeys.notifications.preferences(organizationId, userId);
      await queryClient.cancelQueries({ queryKey: key });

      const previous = queryClient.getQueryData<NotificationPreferencesRow | null>(key);
      const now = nowIso();
      const optimistic: NotificationPreferencesRow = {
        id: previous?.id ?? 'optimistic-preferences',
        organization_id: organizationId,
        user_id: userId,
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        ...currentValues,
        ...patch,
        created_at: previous?.created_at ?? now,
        updated_at: now,
      };
      queryClient.setQueryData<NotificationPreferencesRow | null>(key, optimistic);

      return { previous };
    },
    onSuccess: (saved) => {
      if (organizationId && userId) {
        queryClient.setQueryData<NotificationPreferencesRow | null>(
          queryKeys.notifications.preferences(organizationId, userId),
          saved,
        );
      }
      toast.success('Notification preference saved');
    },
    onError: (err, _vars, ctx) => {
      if (organizationId && userId && ctx?.previous !== undefined) {
        queryClient.setQueryData(
          queryKeys.notifications.preferences(organizationId, userId),
          ctx.previous,
        );
      }
      toast.error({
        title: 'Could not update preference',
        description: normalizeSupabaseError(err).message,
      });
    },
    onSettled: () => {
      if (organizationId && userId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.notifications.preferences(organizationId, userId),
        });
      }
    },
  });
}

export function useSyncOverdueReminders(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation<EscalationSyncResult, Error, { silent?: boolean } | void>({
    mutationFn: () => {
      if (!organizationId || !userId) {
        throw new Error('Workspace session is not ready yet.');
      }
      return syncOverdueEscalationReminders(organizationId, userId);
    },
    onSuccess: (result, vars) => {
      const silent = Boolean(vars && vars.silent);
      if (result.createdCount > 0) {
        invalidateNotificationCaches(queryClient, organizationId, userId);
        if (!silent) {
          toast.success(
            result.createdCount === 1
              ? '1 overdue or escalated reminder surfaced'
              : `${result.createdCount} overdue or escalated reminders surfaced`,
          );
        }
        return;
      }

      if (!silent) {
        if (result.skippedDisabled) {
          toast.info({
            title: 'Due reminders are paused',
            description: 'Enable "Due & escalation reminders" in Preferences to run checks.',
          });
        } else if (result.skippedDuplicateCount > 0) {
          toast.info({
            title: 'Already up to date',
            description: `${result.skippedDuplicateCount} recent reminder${result.skippedDuplicateCount === 1 ? '' : 's'} already surfaced within the last 24 hours.`,
          });
        } else {
          toast.info('All clear — no overdue or escalated tasks to surface.');
        }
      }
    },
    onError: (err, vars) => {
      if (vars && vars.silent) return;
      toast.error({
        title: 'Could not check overdue reminders',
        description: normalizeSupabaseError(err).message,
      });
    },
  });
}
