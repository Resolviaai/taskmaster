import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Compass } from 'lucide-react';

import { EmptyState } from '@/components/common';
import { ErrorBoundary } from '@/components/common/error-boundary';
import { AppShell } from '@/components/layout/app-shell';
import { useSession } from '@/hooks/use-session';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { AuthPage } from '@/pages/auth';
import { DashboardPage } from '@/pages/dashboard';
import logoMark from '@/assets/brand/logo-mark.png';

/* ========================================================================== */
/* Route-Level Code Splitting (All 18 Modules + Settings + Token Preview)     */
/* ========================================================================== */

const TasksPage = lazyWithRetry(() =>
  import('@/features/tasks/pages/tasks-page').then((m) => ({ default: m.TasksPage })),
);
const ClientsPage = lazyWithRetry(() =>
  import('@/features/clients/pages/clients-page').then((m) => ({ default: m.ClientsPage })),
);
const ClientDetailPage = lazyWithRetry(() =>
  import('@/features/clients/pages/client-detail-page').then((m) => ({
    default: m.ClientDetailPage,
  })),
);
const FinancePage = lazyWithRetry(() =>
  import('@/features/finance/pages/finance-page').then((m) => ({ default: m.FinancePage })),
);
const ProjectsPage = lazyWithRetry(() =>
  import('@/features/projects/pages/projects-page').then((m) => ({ default: m.ProjectsPage })),
);
const ProjectDetailPage = lazyWithRetry(() =>
  import('@/features/projects/pages/project-detail-page').then((m) => ({
    default: m.ProjectDetailPage,
  })),
);
const InboxPage = lazyWithRetry(() =>
  import('@/features/inbox/pages/inbox-page').then((m) => ({ default: m.InboxPage })),
);
const WorkflowsPage = lazyWithRetry(() =>
  import('@/features/workflows/pages/workflows-page').then((m) => ({ default: m.WorkflowsPage })),
);
const EditorsPage = lazyWithRetry(() =>
  import('@/features/editors/pages/editors-page').then((m) => ({ default: m.EditorsPage })),
);
const ClientSharingPage = lazyWithRetry(() =>
  import('@/features/client-sharing/pages/client-sharing-page').then((m) => ({
    default: m.ClientSharingPage,
  })),
);
const NotificationsPage = lazyWithRetry(() =>
  import('@/features/notifications/pages/notifications-page').then((m) => ({
    default: m.NotificationsPage,
  })),
);
const ResourcesPage = lazyWithRetry(() =>
  import('@/features/resources/pages/resources-page').then((m) => ({ default: m.ResourcesPage })),
);
const VoiceNotesPage = lazyWithRetry(() =>
  import('@/features/voice-notes/pages/voice-notes-page').then((m) => ({
    default: m.VoiceNotesPage,
  })),
);
const MoneyGoalsPage = lazyWithRetry(() =>
  import('@/features/money-goals/pages/money-goals-page').then((m) => ({
    default: m.MoneyGoalsPage,
  })),
);
const VaultPage = lazyWithRetry(() =>
  import('@/features/vault/pages/vault-page').then((m) => ({ default: m.VaultPage })),
);
const KnowledgePage = lazyWithRetry(() =>
  import('@/features/knowledge/pages/knowledge-page').then((m) => ({ default: m.KnowledgePage })),
);
const KnowledgeDetailPage = lazyWithRetry(() =>
  import('@/features/knowledge/pages/knowledge-detail-page').then((m) => ({
    default: m.KnowledgeDetailPage,
  })),
);
const TeamPage = lazyWithRetry(() =>
  import('@/features/team/pages/team-page').then((m) => ({ default: m.TeamPage })),
);
const AvailabilityPage = lazyWithRetry(() =>
  import('@/features/availability/pages/availability-page').then((m) => ({
    default: m.AvailabilityPage,
  })),
);
const AiAssistantPage = lazyWithRetry(() =>
  import('@/features/assistant/pages/assistant-page').then((m) => ({
    default: m.AiAssistantPage,
  })),
);
const SettingsPage = lazyWithRetry(() =>
  import('@/features/settings/pages/settings-page').then((m) => ({ default: m.SettingsPage })),
);
const ExamPrepPage = lazyWithRetry(() =>
  import('@/features/exam-prep/pages/exam-prep-page').then((m) => ({ default: m.ExamPrepPage })),
);
const TokenPreview = lazyWithRetry(() =>
  import('@/pages/token-preview').then((m) => ({ default: m.TokenPreview })),
);

function NotFoundView() {
  return (
    <EmptyState
      icon={Compass}
      iconTint="neutral"
      title="Page not found"
      description="That link doesn't match an active module in Taskmaster."
      action={
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 text-[14px] font-semibold text-primary-foreground shadow-card transition-all duration-150 ease-brand hover:shadow-float"
        >
          Back to Dashboard
        </Link>
      }
    />
  );
}

/**
 * App entry (docs/design/pages/auth.md §5): boot splash → auth page when
 * signed out → AppShell layout route with all 18 operational modules + Settings.
 */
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
    return (
      <ErrorBoundary>
        <AuthPage />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />

            {/* Wave 1 — Core Work & CRM */}
            <Route path="/exam-prep" element={<ExamPrepPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/tasks/:id" element={<TasksPage />} />
            <Route path="/clients" element={<ClientsPage />} />
            <Route path="/clients/:id" element={<ClientDetailPage />} />
            <Route path="/finance" element={<FinancePage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/:id" element={<ProjectDetailPage />} />

            {/* Wave 2 — Operations & Communication */}
            <Route path="/inbox" element={<InboxPage />} />
            <Route path="/workflows" element={<WorkflowsPage />} />
            <Route path="/editors" element={<EditorsPage />} />
            <Route path="/client-sharing" element={<ClientSharingPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />

            {/* Wave 3 — Knowledge, Assets, Goals, Ops & AI */}
            <Route path="/resources" element={<ResourcesPage />} />
            <Route path="/voice-notes" element={<VoiceNotesPage />} />
            <Route path="/money-goals" element={<MoneyGoalsPage />} />
            <Route path="/vault" element={<VaultPage />} />
            <Route path="/knowledge" element={<KnowledgePage />} />
            <Route path="/knowledge/:id" element={<KnowledgeDetailPage />} />
            <Route path="/team" element={<TeamPage />} />
            <Route path="/availability" element={<AvailabilityPage />} />
            <Route path="/ai-assistant" element={<AiAssistantPage />} />
            <Route path="/settings" element={<SettingsPage />} />

            {/* Internal design token reference */}
            <Route path="/design-tokens" element={<TokenPreview />} />

            {/* Fallback */}
            <Route path="*" element={<NotFoundView />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
