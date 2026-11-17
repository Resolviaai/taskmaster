import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { MobileTabBar, MoreSheet, QuickAddFab } from './mobile-nav';

/**
 * AppShell — the signed-in layout route (DESIGN-SYSTEM.md §9/§10).
 *
 * Owns every navigation surface so pages never re-implement chrome:
 * - Desktop ≥ md: 260px sidebar (nav + Quick add + theme), topbar
 *   (title · search affordance · bell · avatar).
 * - Mobile < md: bottom tab bar (Home · Tasks · Clients · Finance · More),
 *   FAB on Dashboard/Tasks, More bottom sheet (via ui-store, openable from
 *   page headers too).
 *
 * The content column is shell-owned (`max-w-[1200px]`, the shell contract) —
 * pages fill it and must not add their own max-width.
 */
export function AppShell() {
  const { pathname } = useLocation();

  // Route changes reset scroll — the shell, not pages, owns the viewport.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh bg-background">
      <Sidebar />

      <div className="flex min-h-dvh flex-col md:pl-[260px]">
        <Topbar />
        <main className="flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0">
          <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 py-4 sm:py-6">
            <Outlet />
          </div>
        </main>
      </div>

      <MobileTabBar />
      <QuickAddFab />
      <MoreSheet />
    </div>
  );
}
