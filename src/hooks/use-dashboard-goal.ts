import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';
import { dashboardKeys, logQueryError } from './use-dashboard-shared';

/** Row shape of the get_active_money_goal RPC (progress computed in SQL). */
export type ActiveMoneyGoal =
  Database['public']['Functions']['get_active_money_goal']['Returns'][number];

/**
 * The single active money goal (earliest target date first), via the
 * `get_active_money_goal` SQL RPC. `progress_percent` is computed in SQL —
 * rendered as-is (bar width + % text), never recomputed in JS. An empty
 * result is the legitimate "no active goal" empty state; an RPC failure is
 * an error state (never rendered as "no goal").
 */
export function useDashboardActiveGoal(organizationId: string | undefined) {
  return useQuery<ActiveMoneyGoal | null, Error>({
    queryKey: dashboardKeys.activeGoal(organizationId ?? 'unknown'),
    enabled: organizationId !== undefined,
    queryFn: async () => {
      if (!organizationId) throw new Error('Organization is not loaded yet.');
      try {
        const { data, error } = await supabase.rpc('get_active_money_goal', {
          p_organization_id: organizationId,
        });
        if (error) throw error;
        return data?.[0] ?? null;
      } catch (cause) {
        throw logQueryError('active-goal', cause);
      }
    },
  });
}
