import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { dashboardKeys, logQueryError } from './use-dashboard-shared';

/**
 * Unread-notification count for the Dashboard bell
 * (dashboard.md §4 AppHeader: dot when `notifications.read_at IS NULL` > 0).
 * Per-recipient RLS plus an explicit organization_id scope. A failure degrades
 * the bell to "no dot" (logged) — a badge must not block the header; the
 * Notifications page itself shows its own full error state.
 */
export function useDashboardUnreadNotifications(
  organizationId: string | undefined,
  userId: string | undefined,
) {
  return useQuery<number, Error>({
    queryKey: dashboardKeys.unreadNotifications(organizationId ?? 'unknown', userId ?? 'unknown'),
    enabled: organizationId !== undefined && userId !== undefined,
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
