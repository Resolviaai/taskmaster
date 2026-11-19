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
 * IMPORTANT (Supabase v2 GoTrue lock safety):
 * Never call `supabase.from(...)` synchronously inside `onAuthStateChange` —
 * GoTrue holds its `navigator.locks` auth lock while invoking subscribers,
 * which can deadlock `getSession()` on sign-in or token refresh across devices.
 * Instead, `onAuthStateChange` only updates React auth state, and a separate
 * `useEffect` keyed by `userId` loads `profiles` + `organizations` outside the lock.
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
  /** Signs out THIS device only (`scope: 'local'`) so laptop & mobile sessions stay independent. */
  signOut: () => Promise<void>;
  /** Re-fetches the signed-in founder's profile, organization, and orgMembers without flashing the boot splash. */
  refreshProfile: () => Promise<void>;
}

const PROFILE_COLUMNS = 'id,full_name,email,avatar_url,phone,created_at,updated_at';
const BOOT_SAFETY_TIMEOUT_MS = 10_000;
const LOAD_USER_MAX_ATTEMPTS = 3;
const RESUME_IDLE_MS = 90_000;
const RESUME_SETTLE_MS = 500;

function refetchErroredQueries(): void {
  void queryClient.refetchQueries({
    predicate: (query) => query.state.status === 'error',
  });
}

export const SessionContext = React.createContext<UseSessionResult | null>(null);

function sortProfiles(rows: ProfileRow[]): ProfileRow[] {
  return [...rows].sort((a, b) => {
    const labelA = (a.full_name ?? a.email ?? a.id).toLowerCase();
    const labelB = (b.full_name ?? b.email ?? b.id).toLowerCase();
    return labelA.localeCompare(labelB);
  });
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = React.useState(false);
  const [session, setSession] = React.useState<Session | null>(null);
  const [dataLoading, setDataLoading] = React.useState(false);
  const [profile, setProfile] = React.useState<ProfileRow | null>(null);
  const [organization, setOrganization] = React.useState<OrganizationRow | null>(null);
  const [orgMembers, setOrgMembers] = React.useState<ProfileRow[]>([]);

  const fetchSeq = React.useRef(0);
  const loadedForUserRef = React.useRef<string | null>(null);

  const user = session?.user ?? null;
  const userId = user?.id ?? null;

  const loadUserData = React.useCallback(async (targetUserId: string, seq: number): Promise<void> => {
    for (let attempt = 1; attempt <= LOAD_USER_MAX_ATTEMPTS; attempt++) {
      try {
        const [profileResult, membershipResult] = await Promise.all([
          supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', targetUserId).maybeSingle(),
          supabase
            .from('organization_members')
            .select('organization_id,status,organizations(*)')
            .eq('user_id', targetUserId)
            .eq('status', 'active')
            .limit(1)
            .maybeSingle(),
        ]);

        if (seq !== fetchSeq.current) return;

        // Transient failure during cold boot / mobile wake: retry before settling with null org.
        if ((profileResult.error || membershipResult.error) && attempt < LOAD_USER_MAX_ATTEMPTS) {
          await new Promise((resolve) => window.setTimeout(resolve, attempt === 1 ? 500 : 1500));
          if (seq !== fetchSeq.current) return;
          continue;
        }

        const nextProfile: ProfileRow | null = profileResult.error
          ? null
          : ((profileResult.data as ProfileRow | null) ?? null);
        const membership = membershipResult.error ? null : (membershipResult.data ?? null);
        const rawOrg = membership?.organizations ?? null;
        let nextOrg: OrganizationRow | null = Array.isArray(rawOrg)
          ? ((rawOrg[0] as OrganizationRow | undefined) ?? null)
          : (rawOrg as OrganizationRow | null);

        // Auto-heal orphaned founder accounts if RPC is available
        if (!nextOrg && attempt === 1 && targetUserId) {
          try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const { data: repairData, error: repairError } = await (supabase.rpc as any)(
              'ensure_founder_membership',
            );
            if (!repairError && (repairData as { success?: boolean })?.success) {
              const retryMembership = await supabase
                .from('organization_members')
                .select('organization_id,status,organizations(*)')
                .eq('user_id', targetUserId)
                .eq('status', 'active')
                .limit(1)
                .maybeSingle();

              if (!retryMembership.error && retryMembership.data) {
                const retryRawOrg = retryMembership.data.organizations ?? null;
                nextOrg = Array.isArray(retryRawOrg)
                  ? ((retryRawOrg[0] as OrganizationRow | undefined) ?? null)
                  : (retryRawOrg as OrganizationRow | null);
              }
            }
          } catch {
            // Best effort; silently continue if RPC is not present yet
          }
        }

        if (profileResult.error) {
          console.error('[session-provider] profile fetch failed:', profileResult.error.message);
        }
        if (membershipResult.error) {
          console.error('[session-provider] membership fetch failed:', membershipResult.error.message);
        }

        let nextMembers: ProfileRow[] = nextProfile ? [nextProfile] : [];

        if (nextOrg) {
          const membersResult = await supabase
            .from('organization_members')
            .select('user_id')
            .eq('organization_id', nextOrg.id)
            .eq('status', 'active');

          if (seq !== fetchSeq.current) return;

          if (membersResult.error) {
            console.error('[session-provider] org members fetch failed:', membersResult.error.message);
          } else {
            const memberIds = Array.from(
              new Set([
                ...(membersResult.data ?? []).map((row) => row.user_id),
                ...(nextProfile ? [nextProfile.id] : []),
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
                nextMembers = sortProfiles(profilesResult.data as ProfileRow[]);
              }
            }
          }
        }

        loadedForUserRef.current = nextOrg ? targetUserId : null;
        setProfile(nextProfile);
        setOrganization(nextOrg);
        setOrgMembers(nextMembers);
        setDataLoading(false);
        return;
      } catch (cause: unknown) {
        if (seq !== fetchSeq.current) return;
        if (attempt < LOAD_USER_MAX_ATTEMPTS) {
          await new Promise((resolve) => window.setTimeout(resolve, attempt === 1 ? 500 : 1500));
          if (seq !== fetchSeq.current) return;
          continue;
        }
        console.error(
          '[session-provider] user data fetch failed:',
          cause instanceof Error ? cause.message : 'unknown',
        );
        loadedForUserRef.current = null;
        setDataLoading(false);
      }
    }
  }, []);

  // 1. Auth session bootstrap + listener (NEVER performs DB queries inside the callback).
  React.useEffect(() => {
    let cancelled = false;

    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) {
        setAuthReady(true);
      }
    }, BOOT_SAFETY_TIMEOUT_MS);

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (cancelled) return;
        window.clearTimeout(safetyTimer);
        if (error) {
          console.error('[session-provider] getSession error:', error.message);
        }
        setSession(data.session ?? null);
        setAuthReady(true);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        window.clearTimeout(safetyTimer);
        console.error(
          '[session-provider] getSession failed:',
          cause instanceof Error ? cause.message : 'unknown',
        );
        setSession(null);
        setAuthReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      if (cancelled) return;
      window.clearTimeout(safetyTimer);
      setSession(next ?? null);
      setAuthReady(true);

      // Once a fresh JWT lands, automatically heal any queries that failed
      // during an expired-token race — deferred outside GoTrue's auth lock.
      if ((event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && next?.user) {
        window.setTimeout(() => {
          if (!cancelled) {
            refetchErroredQueries();
          }
        }, 0);
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, []);

  // 2. Fetch profile + org + orgMembers outside the GoTrue auth lock whenever userId changes.
  React.useEffect(() => {
    if (!authReady) return;

    if (!userId) {
      fetchSeq.current += 1;
      loadedForUserRef.current = null;
      setProfile(null);
      setOrganization(null);
      setOrgMembers([]);
      setDataLoading(false);
      return;
    }

    // Token refreshes keep the same userId — never flash splash when org is already loaded.
    const alreadyLoaded = loadedForUserRef.current === userId;
    if (!alreadyLoaded) {
      setDataLoading(true);
    }

    fetchSeq.current += 1;
    const seq = fetchSeq.current;
    void loadUserData(userId, seq);
  }, [authReady, userId, loadUserData]);

  // 3. Gentle recovery after network reconnect or returning from long mobile/tab sleep.
  React.useEffect(() => {
    if (!authReady || !userId) return;

    let hiddenAt: number | null = null;
    let settleTimer: number | null = null;

    const scheduleRecovery = (refreshStale: boolean) => {
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        if (loadedForUserRef.current !== userId) {
          fetchSeq.current += 1;
          void loadUserData(userId, fetchSeq.current);
        }
        refetchErroredQueries();
        if (refreshStale) {
          void queryClient.refetchQueries({ type: 'active', stale: true });
        }
      }, RESUME_SETTLE_MS);
    };

    const handleOnline = () => scheduleRecovery(true);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      const idleDuration = hiddenAt !== null ? Date.now() - hiddenAt : 0;
      hiddenAt = null;
      if (idleDuration >= RESUME_IDLE_MS || loadedForUserRef.current !== userId) {
        scheduleRecovery(idleDuration >= RESUME_IDLE_MS);
      } else {
        // Always heal any errored queries quietly on return
        scheduleRecovery(false);
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [authReady, userId, loadUserData]);

  // Sign out locally so signing out on laptop never kicks out mobile (and vice versa).
  const signOut = React.useCallback(async (): Promise<void> => {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      console.error('[session-provider] signOut failed:', error.message);
    }
    queryClient.clear();
  }, []);

  const refreshProfile = React.useCallback(async (): Promise<void> => {
    if (!userId) return;
    fetchSeq.current += 1;
    const seq = fetchSeq.current;
    await loadUserData(userId, seq);
  }, [userId, loadUserData]);

  const loading = !authReady || (Boolean(userId) && dataLoading);

  const value = React.useMemo<UseSessionResult>(
    () => ({
      loading,
      session,
      user,
      profile,
      organization,
      orgMembers,
      signOut,
      refreshProfile,
    }),
    [loading, session, user, profile, organization, orgMembers, signOut, refreshProfile],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
