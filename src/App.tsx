import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/app-shell';
import { useSession } from '@/hooks/use-session';
import { AuthPage } from '@/pages/auth';
import { DashboardPage } from '@/pages/dashboard';
import { PlaceholderPage } from '@/pages/placeholder';
import { TokenPreview } from '@/pages/token-preview';
import logoMark from '@/assets/brand/logo-mark.png';

/**
 * App entry (docs/design/pages/auth.md §5): boot splash → auth page when
 * signed out → AppShell layout route when signed in.
 *
 * Routes follow DESIGN-SYSTEM §9 (owner-confirmed): Dashboard / Tasks /
 * Clients / Finance are the fixed slots; every "More" module is routed to a
 * placeholder until its wave lands (More itself is a bottom sheet inside the
 * shell, not a route).
 */
const MORE_MODULE_ROUTES = [
  { path: '/projects', title: 'Projects', blurb: 'Active client work, delivery status and deadlines.' },
  { path: '/editors', title: 'Editors', blurb: 'Editor roster, assignments and payables.' },
  { path: '/workflows', title: 'Workflows', blurb: 'Reusable templates and their run instances.' },
  { path: '/inbox', title: 'Shared Inbox', blurb: 'One inbox for every client conversation.' },
  { path: '/resources', title: 'Saved Links & Resources', blurb: 'Team-wide links, docs and references.' },
  { path: '/voice-notes', title: 'Voice Notes', blurb: 'Quick voice memos for the founders.' },
  { path: '/client-sharing', title: 'Client Info-Sharing', blurb: 'What client info was shared, where and when.' },
  { path: '/vault', title: 'Important Details Vault', blurb: 'Sensitive company credentials and key facts.' },
  { path: '/money-goals', title: 'Money Goals', blurb: 'Company revenue targets and progress.' },
  { path: '/team', title: 'Team', blurb: 'People, roles and availability overview.' },
  { path: '/notifications', title: 'Notifications & Reminders', blurb: 'Everything that needs a response or a nudge.' },
  { path: '/availability', title: 'Availability', blurb: 'Who is free, busy or away.' },
  { path: '/knowledge', title: 'Knowledge / SOP Library', blurb: 'Standard operating procedures and how-tos.' },
  { path: '/ai-assistant', title: 'AI Assistant', blurb: 'Ask, summarize and draft — permission-aware.' },
  { path: '/settings', title: 'Settings', blurb: 'Workspace preferences and profile.' },
] as const;

export default function App() {
  const { loading, session } = useSession();

  // Boot: minimal centered splash — never flash the auth form.
  if (loading) {
    return (
      <div
        role="status"
        className="flex min-h-dvh flex-col items-center justify-center bg-background"
      >
        <img
          src={logoMark}
          alt=""
          aria-hidden="true"
          className="h-14 w-14 animate-pulse motion-reduce:animate-none"
        />
        <span className="sr-only">Loading Taskmaster…</span>
      </div>
    );
  }

  if (!session) {
    return <AuthPage />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route
            path="/tasks"
            element={<PlaceholderPage title="Tasks" blurb="Kanban board over the seven task statuses." wave={2} />}
          />
          <Route
            path="/clients"
            element={<PlaceholderPage title="Clients" blurb="Client CRM with the status pipeline." wave={2} />}
          />
          <Route
            path="/finance"
            element={<PlaceholderPage title="Finance" blurb="Accounts, ledger and financial summaries." wave={2} />}
          />
          {MORE_MODULE_ROUTES.map((module) => (
            <Route
              key={module.path}
              path={module.path}
              element={<PlaceholderPage title={module.title} blurb={module.blurb} />}
            />
          ))}
          <Route path="/design-tokens" element={<TokenPreview />} />
          <Route
            path="*"
            element={<PlaceholderPage title="Page not found" blurb="That link doesn't match a module." />}
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
