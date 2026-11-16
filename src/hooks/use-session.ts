import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';

/**
 * Session hook — the single source of "am I signed in, and as whom?".
 *
 * Wiring: one `onAuthStateChange` listener plus an initial `getSession` for
 * boot. When a session appears, the profile row and the founder's membership
 * (+ organization, via one embedded select) are fetched in parallel and never
 * block the session itself — failures are logged and continue with nulls.
 *
 * Plain async state is used instead of react-query on purpose: main.tsx has no
 * QueryClientProvider yet, and the guard must not mount one implicitly.
 */

type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type OrganizationRow = Database['public']['Tables']['organizations']['Row'];

export interface SessionSnapshot {
  /** True until the first session lookup resolves — callers render a splash. */
  loading: boolean;
  session: Session | null;
  user: User | null;
  /** Fetched per signed-in user; null while loading or when the read fails. */
  profile: ProfileRow | null;
  /** The founder's organization (via the membership embed); null when unknown. */
  organization: OrganizationRow | null;
}

export interface UseSessionResult extends SessionSnapshot {
  /** Signs out via Supabase; local state then clears through the listener. */
  signOut: () => Promise<void>;
}

export function useSession(): UseSessionResult {
  const [state, setState] = useState<SessionSnapshot>({
    loading: true,
    session: null,
    user: null,
    profile: null,
    organization: null,
  });

  // Monotonic sequence: a slow fetch for an older session can never overwrite
  // the state of a newer one (sign-out / re-sign-in races).
  const fetchSeq = useRef(0);

  const loadUserData = useCallback(async (userId: string, seq: number): Promise<void> => {
    // One round trip each, in parallel — no waterfalls. Errors never block:
    // profile/organization just stay null.
    const [profileResult, membershipResult] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).single(),
      supabase
        .from('organization_members')
        .select('*, organizations(*)')
        .eq('user_id', userId)
        .single(),
    ]);

    if (seq !== fetchSeq.current) return; // a newer session took over meanwhile

    const profile = profileResult.error ? null : (profileResult.data ?? null);
    const membership = membershipResult.error ? null : (membershipResult.data ?? null);
    const organization = membership?.organizations ?? null;

    // Log only error metadata — never row contents or session data.
    if (profileResult.error) {
      console.error('[use-session] profile fetch failed:', profileResult.error.message);
    }
    if (membershipResult.error) {
      console.error('[use-session] membership fetch failed:', membershipResult.error.message);
    }

    setState((prev) => ({ ...prev, profile, organization }));
  }, []);

  useEffect(() => {
    let cancelled = false;

    /** Applies a session snapshot and triggers user-data fetch when wanted. */
    const apply = (next: Session | null, refetch: boolean): void => {
      if (cancelled) return;
      if (!next) {
        fetchSeq.current += 1; // invalidate any in-flight fetch for the old user
        setState({
          loading: false,
          session: null,
          user: null,
          profile: null,
          organization: null,
        });
        return;
      }
      setState((prev) => ({ ...prev, loading: false, session: next, user: next.user }));
      if (refetch) {
        fetchSeq.current += 1;
        const seq = fetchSeq.current;
        void loadUserData(next.user.id, seq);
      }
    };

    // Boot: resolve the (possibly persisted) session without waiting for an
    // event. On failure, fall through to the auth page instead of hanging the
    // splash forever.
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!cancelled) apply(data.session, true);
      })
      .catch((cause: unknown) => {
        console.error(
          '[use-session] getSession failed:',
          cause instanceof Error ? cause.message : cause,
        );
        if (!cancelled) apply(null, false);
      });

    // Live changes. INITIAL_SESSION is skipped — the lookup above already
    // covered boot; TOKEN_REFRESHED swaps the session object without refetching.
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

  const signOut = useCallback(async (): Promise<void> => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error('[use-session] signOut failed:', error.message);
    }
  }, []);

  return useMemo(() => ({ ...state, signOut }), [state, signOut]);
}
