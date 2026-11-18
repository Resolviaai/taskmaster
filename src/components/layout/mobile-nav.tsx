import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Moon, Plus, Search, Sun } from 'lucide-react';
import { useUiStore } from '@/stores/ui-store';
import { useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { FIXED_SLOTS, MORE_SHEET_GROUPS, MORE_SLOT } from './nav-config';

/**
 * Mobile chrome (< md) — DESIGN-SYSTEM.md §9: bottom tab bar (5 slots), FAB on
 * Dashboard + Tasks, and the More bottom sheet. Hidden ≥ md where the sidebar
 * takes over.
 */

/** Shared pill language for the active slot (§9 + reference): full rounded green-900 capsule. */
function slotPillClass(active: boolean): string {
  return cn(
    'flex h-9 w-14 items-center justify-center rounded-full transition-colors duration-150 ease-brand',
    active ? 'bg-primary text-primary-foreground shadow-brand' : 'text-foreground/75',
  );
}

/** Full-height tap target wrapper (≥ 44px) around each slot glyph. */
const slotTargetClass =
  'flex h-full w-full items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

function isFixedSlotPathname(pathname: string): boolean {
  if (pathname === '/') return true;
  return FIXED_SLOTS.some(
    (slot) => slot.path !== '/' && (pathname === slot.path || pathname.startsWith(`${slot.path}/`)),
  );
}

export function MobileTabBar() {
  const { pathname } = useLocation();
  const moreOpen = useUiStore((state) => state.moreOpen);
  const openMore = useUiStore((state) => state.openMore);
  const isMoreRoute = !isFixedSlotPathname(pathname);
  const isMoreActive = moreOpen || isMoreRoute;

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-safe md:hidden"
    >
      <ul className="mx-auto flex h-16 max-w-lg items-stretch justify-around px-1">
        {FIXED_SLOTS.map((slot) => (
          <li key={slot.path} className="flex min-w-[44px] flex-1 items-center justify-center">
            <NavLink to={slot.path} end={slot.path === '/'} aria-label={slot.label} className={slotTargetClass}>
              {({ isActive }) => (
                <span className={slotPillClass(isActive && !moreOpen)}>
                  <slot.icon className="h-6 w-6" aria-hidden="true" />
                </span>
              )}
            </NavLink>
          </li>
        ))}
        <li className="flex min-w-[44px] flex-1 items-center justify-center">
          <button
            type="button"
            onClick={openMore}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            aria-current={isMoreRoute ? 'page' : undefined}
            aria-label={MORE_SLOT.label}
            className={slotTargetClass}
          >
            <span className={slotPillClass(isMoreActive)}>
              <MORE_SLOT.icon className="h-6 w-6" aria-hidden="true" />
            </span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

/** FAB paths per §9 — quick capture lives on Dashboard and Tasks only. */
const FAB_PATHS = new Set<string>(['/', '/tasks']);

export function QuickAddFab() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (!FAB_PATHS.has(pathname)) return null;

  return (
    <Button
      variant="fab"
      size="fab"
      aria-label="Quick add"
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 md:hidden"
      onClick={() => navigate('/tasks?quick-add=1')}
    >
      <Plus className="h-6 w-6" aria-hidden="true" />
    </Button>
  );
}

export interface MoreSheetProps {
  /** Opens the global CommandPalette search from mobile. */
  onOpenSearch?: () => void;
}

export function MoreSheet({ onOpenSearch }: MoreSheetProps = {}) {
  const { pathname } = useLocation();
  const moreOpen = useUiStore((state) => state.moreOpen);
  const closeMore = useUiStore((state) => state.closeMore);
  const dark = useTheme((state) => state.dark);
  const toggleTheme = useTheme((state) => state.toggleTheme);
  const { signOut } = useSession();

  return (
    <BottomSheet
      open={moreOpen}
      onClose={closeMore}
      label="More modules"
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="h-11 flex-1" onClick={toggleTheme}>
            {dark ? (
              <Sun className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Moon className="h-5 w-5" aria-hidden="true" />
            )}
            {dark ? 'Light mode' : 'Dark mode'}
          </Button>
          <Button
            variant="secondary"
            className="h-11 flex-1 text-pill-danger-text"
            onClick={() => void signOut()}
          >
            <LogOut className="h-5 w-5" aria-hidden="true" />
            Sign out
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {onOpenSearch ? (
          <button
            type="button"
            onClick={() => {
              closeMore();
              onOpenSearch();
            }}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-full border border-input bg-secondary px-4 text-left text-body text-muted-foreground transition-colors duration-150 ease-brand hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Search className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
            <span>Search workspace</span>
          </button>
        ) : null}
        {MORE_SHEET_GROUPS.map((group) => (
          <section key={group.label}>
            <p className="mb-2 text-caption text-faint">{group.label}</p>
            <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
              {group.items.map((item) => {
                const isActive =
                  pathname === item.path || pathname.startsWith(`${item.path}/`);
                return (
                  <li key={item.path}>
                    <Link
                      to={item.path}
                      onClick={closeMore}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 rounded-md px-1 py-2 text-center transition-colors duration-150 ease-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                        isActive
                          ? 'bg-accent text-accent-foreground'
                          : 'hover:bg-secondary',
                      )}
                    >
                      <IconTile size="sm" tint={isActive ? 'green' : 'neutral'}>
                        <item.icon className="h-5 w-5" aria-hidden="true" />
                      </IconTile>
                      <span
                        className={cn(
                          'text-[12px] leading-4',
                          isActive ? 'font-semibold text-accent-foreground' : 'font-medium text-foreground',
                        )}
                      >
                        {item.label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </BottomSheet>
  );
}
