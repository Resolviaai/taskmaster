import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarCheck,
  CheckSquare,
  ExternalLink,
  FolderKanban,
  Mail,
  Phone,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';

import {
  EmptyState,
  ErrorState,
  PageHeader,
  StatGridSkeleton,
  StatusBadge,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { useSession } from '@/hooks/use-session';
import { queryKeys } from '@/lib/api';
import { initialsOf } from '@/lib/format';
import {
  getFounderWorkloads,
  type FounderWorkloadSummary,
} from '@/features/team/services/team.service';

/**
 * Two-Founder Peer Workspace Team Overview (`/team` — Epic 3F / TM-01).
 *
 * Strictly adheres to `BUILD-BRIEF.md` §2:
 * - Displays ONLY active peer founders (`orgMembers`).
 * - ZERO invite buttons, ZERO add-member forms, ZERO role-admin controls.
 */
export function TeamPage() {
  const { organization, user, orgMembers } = useSession();
  const orgId = organization?.id;
  const memberIds = orgMembers.map((m) => m.id);

  const workloadQuery = useQuery<Record<string, FounderWorkloadSummary>, Error>({
    queryKey: [...queryKeys.team.founders(orgId ?? 'unknown'), memberIds.join(',')],
    enabled: Boolean(orgId && memberIds.length > 0),
    queryFn: () => getFounderWorkloads(orgId!, memberIds),
  });

  const workloads = workloadQuery.data ?? {};

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team"
        subtitle="Peer founder workload, active projects, and live availability."
        actions={
          <Link
            to="/availability"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
            <span>Availability</span>
          </Link>
        }
      />

      {workloadQuery.isLoading || !orgId ? (
        <StatGridSkeleton count={4} />
      ) : workloadQuery.isError ? (
        <ErrorState
          title="Could not load founder workload"
          error={workloadQuery.error}
          onRetry={() => void workloadQuery.refetch()}
        />
      ) : orgMembers.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          iconTint="teal"
          title="No founder profiles loaded"
          description="Refresh your session or update your profile in Settings."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {orgMembers.map((member) => {
            const summary = workloads[member.id];
            const isMe = member.id === user?.id;
            const displayName = member.full_name || member.email || 'Founder';
            const availability = summary?.liveAvailability ?? 'available';

            return (
              <Card key={member.id} className="space-y-4">
                {/* Identity header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      aria-hidden="true"
                      className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-sm bg-primary text-[15px] font-bold text-primary-foreground shadow-sm dark:border dark:border-white/10"
                    >
                      {initialsOf(member.full_name, member.email)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-[16px] font-bold text-foreground">
                          {displayName}
                        </h2>
                        <Badge variant="success">Founder</Badge>
                        {isMe ? (
                          <span className="text-[12px] font-medium text-muted-foreground">
                            You
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-meta text-muted-foreground">
                        {member.email || 'No email on profile'}
                      </p>
                    </div>
                  </div>

                  <StatusBadge domain="availability" status={availability} className="shrink-0" />
                </div>

                {/* Active unavailable reason if any */}
                {availability === 'unavailable' && summary?.activeBlockReason ? (
                  <div className="rounded-sm bg-pill-danger/60 px-3 py-2 text-[12px] font-medium text-pill-danger-text dark:bg-pill-danger">
                    Unavailable now: {summary.activeBlockReason}
                  </div>
                ) : null}

                {/* 3 workload stat tiles */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-sm bg-secondary/40 border border-border/50 p-3">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="text-[12px] font-semibold">Open tasks</span>
                    </div>
                    <p className="mt-1 text-stat font-mono tabular-nums text-foreground">
                      {summary?.openTaskCount ?? 0}
                    </p>
                  </div>

                  <div className="rounded-sm bg-secondary/40 border border-border/50 p-3">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 ${(summary?.overdueTaskCount ?? 0) > 0 ? 'text-red-600 dark:text-pill-danger-text' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="text-[12px] font-semibold">Overdue</span>
                    </div>
                    <p
                      className={`mt-1 text-stat font-mono tabular-nums ${(summary?.overdueTaskCount ?? 0) > 0 ? 'text-red-600 dark:text-pill-danger-text' : 'text-foreground'}`}
                    >
                      {summary?.overdueTaskCount ?? 0}
                    </p>
                  </div>

                  <div className="rounded-sm bg-secondary/40 border border-border/50 p-3">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="text-[12px] font-semibold">Active projects</span>
                    </div>
                    <p className="mt-1 text-stat font-mono tabular-nums text-foreground">
                      {summary?.activeProjects.length ?? 0}
                    </p>
                  </div>
                </div>

                {/* Assigned active projects */}
                <div className="border-t border-border pt-3">
                  <p className="mb-2 text-[12px] font-semibold text-muted-foreground">
                    Assigned active projects
                  </p>
                  {summary && summary.activeProjects.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {summary.activeProjects.map((proj) => (
                        <Link
                          key={proj.id}
                          to={`/projects/${proj.id}`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[12px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span>{proj.name}</span>
                          <ExternalLink className="h-3 w-3 text-faint" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-meta text-faint">No active projects assigned right now.</p>
                  )}
                </div>

                {/* Direct contact links */}
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  {member.email ? (
                    <a
                      href={`mailto:${member.email}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>Email</span>
                    </a>
                  ) : null}
                  {member.phone ? (
                    <a
                      href={`tel:${member.phone}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      <span>Call</span>
                    </a>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Workspace governance note (peer co-founder access model) */}
      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <IconTile tint="green" size="md">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </IconTile>
          <div>
            <h2 className="text-[15px] font-bold text-foreground">
              {organization?.name ?? 'Resolvia'} · Private two-founder workspace
            </h2>
            <p className="mt-0.5 text-meta text-muted-foreground">
              Access is enforced at the system level for the two allowlisted co-founders sharing full peer permissions.
            </p>
          </div>
        </div>

        <Link
          to="/settings"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-secondary px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Workspace settings
        </Link>
      </Card>
    </div>
  );
}
