import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, Moon, Search, Send, Sun } from 'lucide-react';
import { useDashboardUnreadNotifications } from '@/hooks/use-dashboard-notifications';
import { useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { initialsOf } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { openSendNotificationModal } from '@/features/notifications/components/global-send-notification-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { pageTitleFor } from './nav-config';

export interface TopbarProps {
  /** Opens the global ⌘K command palette. */
  onOpenSearch?: () => void;
}

/**
 * Desktop topbar (≥ md) — DESIGN-SYSTEM.md §9: contextual page title (`<p>` so
 * pages own the sole `<h1>`), live global search (⌘K) trigger, bell with shared
 * unread dot, and avatar with the account menu. Pages own their headers below md.
 */
export function Topbar({ onOpenSearch }: TopbarProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, profile, organization, signOut } = useSession();
  const dark = useTheme((state) => state.dark);
  const toggleTheme = useTheme((state) => state.toggleTheme);
  const unreadQuery = useDashboardUnreadNotifications(organization?.id, user?.id);
  const unread = unreadQuery.data ?? 0;

  const displayName = profile?.full_name ?? user?.email ?? 'Founder';
  const monogram = initialsOf(profile?.full_name, user?.email);
  const unreadLabel = unread > 0 ? `Notifications — ${unread} unread` : 'Notifications';
  const isMac =
    typeof navigator !== 'undefined' &&
    /(Mac|iPhone|iPad|iPod)/i.test(
      (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
        ?.platform ??
        navigator.platform ??
        navigator.userAgent ??
        '',
    );
  const shortcutLabel = isMac ? '⌘K' : 'Ctrl+K';

  return (
    <header className="sticky top-0 z-20 hidden h-16 items-center gap-2.5 border-b border-border bg-card px-6 backdrop-blur md:flex">
      <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-muted-foreground">
        <span>{organization?.name ?? 'Resolvia'}</span>
        <span aria-hidden="true" className="mx-1.5 text-faint">
          /
        </span>
        <span className="text-foreground">{pageTitleFor(pathname)}</span>
      </p>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-label={`Search workspace (${shortcutLabel})`}
        title={`Search workspace (${shortcutLabel})`}
        className="inline-flex h-11 select-none items-center gap-2 rounded-full bg-secondary px-4 text-body text-muted-foreground transition-colors duration-150 ease-brand hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98]"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
        <span>Search</span>
        <kbd className="rounded-xs bg-card px-1.5 py-0.5 text-caption text-faint ring-1 ring-border">
          {shortcutLabel}
        </kbd>
      </button>

      <Button
        variant="secondary"
        size="iconLg"
        className="shadow-float"
        aria-label="Send notification to co-founder"
        title="Send notification / nudge to co-founder"
        onClick={openSendNotificationModal}
      >
        <Send className="h-4 w-4" aria-hidden="true" />
      </Button>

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
            className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-destructive ring-2 ring-card"
          />
        )}
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Account menu"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green-900 text-caption font-semibold text-white shadow-card ring-1 ring-white/15 transition-transform duration-150 ease-brand active:scale-[0.97] dark:bg-green-700"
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
