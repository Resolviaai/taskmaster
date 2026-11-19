import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { WifiOff } from 'lucide-react';

import { DetailSkeleton } from '@/components/common';
import { ErrorBoundary } from '@/components/common/error-boundary';
import { GlobalSendNotificationDialog } from '@/features/notifications/components/global-send-notification-dialog';
import { MascotNotificationCenter } from '@/features/notifications/components/mascot-notification-popup';
import { CommandPalette } from '@/features/search';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { MobileTabBar, MoreSheet, QuickAddFab } from './mobile-nav';

function RouteLoadingFallback() {
  return (
    <div className="space-y-4 py-2" aria-label="Loading module">
      <DetailSkeleton />
    </div>
  );
}

/**
 * AppShell — the signed-in layout route (DESIGN-SYSTEM.md §9/§10).
 *
 * Owns every navigation surface so pages never re-implement chrome:
 * - Desktop ≥ md: 260px sidebar (nav + Quick add + theme), topbar
 *   (title · live ⌘K search · bell · avatar).
 * - Mobile < md: bottom tab bar (Home · Tasks · Clients · Finance · More),
 *   FAB on Dashboard/Tasks, More bottom sheet (via ui-store, openable from
 *   page headers too).
 * - Global ⌘K CommandPalette, offline status banner, route ErrorBoundary & Suspense.
 */
export function AppShell() {
  const { pathname } = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  );

  // Route changes reset scroll — the shell, not pages, owns the viewport.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  // Listen for browser connectivity changes to surface a clear offline banner.
  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return (
    <div className="min-h-dvh bg-background">
      <Sidebar />

      <div className="flex min-h-dvh flex-col md:pl-[260px]">
        <Topbar onOpenSearch={() => setSearchOpen(true)} />
        <main className="flex-1 pb-[calc(9.5rem+env(safe-area-inset-bottom))] md:pb-0">
          {isOffline ? (
            <div
              role="status"
              aria-live="polite"
              className="border-b border-border bg-pill-warn px-4 py-2.5 text-center text-[13px] font-semibold text-pill-warn-text"
            >
              <span className="inline-flex items-center justify-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>You are offline. Changes cannot be saved until your connection returns.</span>
              </span>
            </div>
          ) : null}

          <div className="mx-auto w-full max-w-[1200px] px-4 py-4 sm:px-6 sm:py-6">
            <ErrorBoundary resetKey={pathname}>
              <Suspense fallback={<RouteLoadingFallback />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <MascotNotificationCenter />
      <GlobalSendNotificationDialog />
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
      <MobileTabBar />
      <QuickAddFab />
      <MoreSheet onOpenSearch={() => setSearchOpen(true)} />
    </div>
  );
}
