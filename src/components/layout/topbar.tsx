import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Moon, Search, Sun } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { initialsOf } from '@/lib/format';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { pageTitleFor } from './nav-config';

/**
 * Unread notifications count — drives the bell's dot (§9 mobile/desktop).
 * Head-only count query per the shell milestone spec; never blocks the UI
 * (a failed count just means no dot — the bell still navigates).
 */
function useUnreadNotificationCount(userId: string | undefined): number {
  const { data } = useQuery({
    queryKey: ['notifications', 'unread-count', userId],
    queryFn: async (): Promise<number> => {
      if (!userId) return 0;
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_user_id', userId)
        .is('read_at', null);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
    enabled: userId !== undefined,
    staleTime: 30_000,
  });
  return data ?? 0;
}

/**
 * Desktop topbar (≥ md) — DESIGN-SYSTEM.md §9: contextual page title, a
 * disabled search affordance (global search deferred), bell with unread dot,
 * avatar with the account menu. Pages own their headers below md.
 */
export function Topbar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, profile, organization, signOut } = useSession();
  const dark = useTheme((state) => state.dark);
  const toggleTheme = useTheme((state) => state.toggleTheme);
  const unread = useUnreadNotificationCount(user?.id);

  const displayName = profile?.full_name ?? user?.email ?? 'Founder';
  const monogram = initialsOf(profile?.full_name, user?.email);
  const unreadLabel = unread > 0 ? `Notifications — ${unread} unread` : 'Notifications';

  return (
    <header className="sticky top-0 z-20 hidden h-16 items-center gap-2.5 border-b border-border bg-card px-6 backdrop-blur md:flex">
      <h1 className="min-w-0 flex-1 truncate text-h1">{pageTitleFor(pathname)}</h1>

      {/* Global search (⌘K) is deferred — disabled affordance, not a stub. */}
      <button
        type="button"
        disabled
        aria-label="Search (⌘K) — coming soon"
        title="Search (⌘K) — coming soon"
        className="inline-flex h-10 cursor-not-allowed select-none items-center gap-2 rounded-full bg-secondary px-4 text-body text-faint"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
        Search
        <kbd className="rounded-xs bg-card px-1.5 py-0.5 text-caption text-faint ring-1 ring-border">
          ⌘K
        </kbd>
      </button>

      <Button
        variant="secondary"
        size="iconLg"
        className="relative shadow-float"
        aria-label={unreadLabel}
        onClick={() => navigate('/notifications')}
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-card"
          />
        )}
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Account menu"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-900 text-caption font-semibold text-white shadow-card transition-transform duration-150 ease-brand active:scale-[0.97]"
        >
          {monogram}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[248px]">
          <DropdownMenuLabel>
            <p className="truncate text-body font-semibold text-foreground">{displayName}</p>
            {user?.email && <p className="truncate text-meta text-faint">{user.email}</p>}
            {organization?.name && (
              <p className="truncate text-meta text-muted-foreground">{organization.name}</p>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={toggleTheme}>
            {dark ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
            {dark ? 'Switch to light theme' : 'Switch to dark theme'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-pill-danger-text hover:bg-pill-danger"
            onSelect={() => void signOut()}
          >
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
