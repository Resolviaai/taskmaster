import { useContext } from 'react';

import {
  SessionContext,
  type OrganizationRow,
  type ProfileRow,
  type SessionSnapshot,
  type UseSessionResult,
} from '@/providers/session-provider';

export type { OrganizationRow, ProfileRow, SessionSnapshot, UseSessionResult };

/**
 * Returns the shared auth + workspace session state from `<SessionProvider>`.
 * Single subscription and single profile/org/orgMembers fetch for the whole app.
 */
export function useSession(): UseSessionResult {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession() must be called inside <SessionProvider>.');
  }
  return ctx;
}
