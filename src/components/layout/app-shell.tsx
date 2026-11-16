import { Outlet } from 'react-router-dom';

/**
 * TEMPORARY layout-route stub — replaced in place by the AppShell milestone
 * (DESIGN-SYSTEM §9: desktop sidebar + topbar, mobile bottom bar + More
 * sheet, FAB / Quick add).
 */
export function AppShell() {
  return (
    <main className="min-h-dvh bg-background">
      <Outlet />
    </main>
  );
}
