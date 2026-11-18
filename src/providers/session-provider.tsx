import * as React from 'react';
import type { Session, User } from '@supabase/supabase-js';

import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';

/**
 * Single shared SessionProvider context — replaces per-component auth
 * listeners and eliminates duplicate profile/organization fetches + the
 * "Workspace unavailable" flash on initial mount/sign-in.
 *
 * `loading` stays true until BOTH the Supabase session AND the founder's
 * profile, organization, and active orgMembers settle.
 */

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type OrganizationRow = Database['public']['Tables']['organizations']['Row'];

export interface SessionSnapshot {
  /** True until session AND (when signed in) profile + organization settle. */
  loading: boolean;
  session: Session | null;
  user: User | null;
  /** Signed-in founder's profile; null when signed out or if fetch failed. */
  profile: ProfileRow | null;
  /** Active organization for the signed-in founder; null when unknown. */
  organization: OrganizationRow | null;
  /** All active org members' profiles (fetched once for zero-query founder name resolution). */
  orgMembers: ProfileRow[];
}

export interface UseSessionResult extends SessionSnapshot {
  /** Signs out via Supabase and clears cached query state. */
  signOut: () => Promise<void>;
  /** Re-fetches the signed-in founder's profile, organization, and orgMembers without flashing the boot splash. */
  refreshProfile: () => Promise<void>;
}

const INITIAL_STATE: SessionSnapshot = {
  loading: true,
  session: null,
  user: null,
  profile: null,
  organization: null,
  orgMembers: [],
};

const PROFILE_COLUMNS = 'id,full_name,email,avatar_url,phone,created_at,updated_at';

export const SessionContext = React.createContext<UseSessionResult | null>(null);

function sortProfiles(rows: ProfileRow[]): ProfileRow[] {
  return [...rows].sort((a, b) => {
    const labelA = (a.full_name ?? a.email ?? a.id).toLowerCase();
    const labelB = (b.full_name ?? b.email ?? b.id).toLowerCase();
    return labelA.localeCompare(labelB);
  });
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<SessionSnapshot>(INITIAL_STATE);

  // Monotonic sequence prevents stale async responses from overwriting newer sessions.
  const fetchSeq = React.useRef(0);
  const currentUserIdRef = React.useRef<string | null>(null);
  const loadedOrgForUserRef = React.useRef<string | null>(null);

  const loadUserData = React.useCallback(async (userId: string, seq: number): Promise<void> => {
    try {
      const [profileResult, membershipResult] = await Promise.all([
        supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle(),
        supabase
          .from('organization_members')
          .select('organization_id,status,organizations(*)')
          .eq('user_id', userId)
          .eq('status', 'active')
          .limit(1)
          .maybeSingle(),
      ]);

      if (seq !== fetchSeq.current) return;

      const profile: ProfileRow | null = profileResult.error
        ? null
        : ((profileResult.data as ProfileRow | null) ?? null);
      const membership = membershipResult.error ? null : (membershipResult.data ?? null);
      const rawOrg = membership?.organizations ?? null;
      const organization: OrganizationRow | null = Array.isArray(rawOrg)
        ? ((rawOrg[0] as OrganizationRow | undefined) ?? null)
        : (rawOrg as OrganizationRow | null);

      if (profileResult.error) {
        console.error('[session-provider] profile fetch failed:', profileResult.error.message);
      }
      if (membershipResult.error) {
        console.error('[session-provider] membership fetch failed:', membershipResult.error.message);
      }

      let orgMembers: ProfileRow[] = profile ? [profile] : [];

      if (organization) {
        const membersResult = await supabase
          .from('organization_members')
          .select('user_id')
          .eq('organization_id', organization.id)
          .eq('status', 'active');

        if (seq !== fetchSeq.current) return;

        if (membersResult.error) {
          console.error('[session-provider] org members fetch failed:', membersResult.error.message);
        } else {
          const memberIds = Array.from(
            new Set([
              ...(membersResult.data ?? []).map((row) => row.user_id),
              ...(profile ? [profile.id] : []),
            ]),
          );

          if (memberIds.length > 0) {
            const profilesResult = await supabase
              .from('profiles')
              .select(PROFILE_COLUMNS)
              .in('id', memberIds);

            if (seq !== fetchSeq.current) return;

            if (profilesResult.error) {
              console.error(
                '[session-provider] org member profiles fetch failed:',
                profilesResult.error.message,
              );
            } else if (profilesResult.data && profilesResult.data.length > 0) {
              orgMembers = sortProfiles(profilesResult.data as ProfileRow[]);
            }
          }
        }
      }

      loadedOrgForUserRef.current = organization ? userId : null;
      setState((prev) => ({
        ...prev,
        loading: false,
        profile,
        organization,
        orgMembers,
      }));
    } catch (cause: unknown) {
      if (seq !== fetchSeq.current) return;
      console.error(
        '[session-provider] user data fetch failed:',
        cause instanceof Error ? cause.message : 'unknown',
      );
      loadedOrgForUserRef.current = null;
      setState((prev) => ({
        ...prev,
        loading: false,
        profile: prev.profile,
        organization: prev.organization,
        orgMembers: prev.orgMembers,
      }));
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;

    const apply = (next: Session | null, refetch: boolean): void => {
      if (cancelled) return;

      if (!next) {
        fetchSeq.current += 1;
        currentUserIdRef.current = null;
        loadedOrgForUserRef.current = null;
        setState({
          loading: false,
          session: null,
          user: null,
          profile: null,
          organization: null,
          orgMembers: [],
        });
        return;
      }

      currentUserIdRef.current = next.user.id;
      const alreadyLoadedForUser = loadedOrgForUserRef.current === next.user.id;

      if (!refetch) {
        // TOKEN_REFRESHED: swap session without refetching or showing splash.
        setState((prev) => ({
          ...prev,
          loading: alreadyLoadedForUser ? false : prev.loading,
          session: next,
          user: next.user,
        }));
        return;
      }

      // Hold loading=true until profile + organization settle when booting or switching accounts.
      setState((prev) => ({
        ...prev,
        loading: alreadyLoadedForUser ? false : true,
        session: next,
        user: next.user,
      }));

      fetchSeq.current += 1;
      const seq = fetchSeq.current;
      void loadUserData(next.user.id, seq);
    };

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!cancelled) apply(data.session, true);
      })
      .catch((cause: unknown) => {
        console.error(
          '[session-provider] getSession failed:',
          cause instanceof Error ? cause.message : 'unknown',
        );
        if (!cancelled) apply(null, false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'INITIAL_SESSION') return;
      apply(next, event !== 'TOKEN_REFRESHED');
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [loadUserData]);

  const signOut = React.useCallback(async (): Promise<void> => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('[session-provider] signOut failed:', error.message);
    }
    queryClient.clear();
  }, []);

  const refreshProfile = React.useCallback(async (): Promise<void> => {
    const userId = currentUserIdRef.current;
    if (!userId) return;
    fetchSeq.current += 1;
    const seq = fetchSeq.current;
    await loadUserData(userId, seq);
  }, [loadUserData]);

  const value = React.useMemo<UseSessionResult>(
    () => ({
      ...state,
      signOut,
      refreshProfile,
    }),
    [state, signOut, refreshProfile],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
