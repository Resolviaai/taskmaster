import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { logQueryError } from './use-dashboard-shared';

/**
 * Shared unread-notification count for both Desktop Topbar and Mobile Dashboard
 * bell (dashboard.md §4 AppHeader: dot when `notifications.read_at IS NULL` > 0).
 *
 * Uses the canonical `queryKeys.notifications.unreadCount(orgId, userId)` key
 * so both surfaces share one cached query and invalidate together whenever the
 * Notifications module marks items read.
 */
export function useDashboardUnreadNotifications(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  return useQuery<number, Error>({
    queryKey: queryKeys.notifications.unreadCount(
      organizationId ?? 'unknown',
      userId ?? 'unknown',
    ),
    enabled: organizationId !== undefined && userId !== undefined,
    staleTime: 30_000,
    queryFn: async () => {
      if (!organizationId || !userId) throw new Error('Organization or user not loaded yet.');
      try {
        const { count, error } = await supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', organizationId)
          .eq('recipient_user_id', userId)
          .is('read_at', null);
        if (error) throw error;
        return count ?? 0;
      } catch (cause) {
        throw logQueryError('unread-notifications', cause);
      }
    },
  });
}
