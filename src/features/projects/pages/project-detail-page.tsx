import * as React from 'react';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';

import {
  DetailSkeleton,
  ErrorState,
  FilterChips,
  PageHeader,
  PriorityPill,
  ProgressBar,
  StatusBadge,
  useToast,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import { useSession } from '@/hooks/use-session';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PROJECT_STATUS_META } from '@/schemas/enums';
import {
  PROJECT_STATUSES,
  isDateOverdue,
  type CreateProjectInput,
  type ProjectStatus,
} from '@/schemas/projects.schema';
import { DeliverablesTab } from '../components/deliverables-tab';
import { MilestonesTab } from '../components/milestones-tab';
import { formatProjectDate, formatProjectDateTime } from '../components/project-date-utils';
import { ProjectFormModal } from '../components/project-form-modal';
import { StatusHistoryTab } from '../components/status-history-tab';
import { UpdatesTab } from '../components/updates-tab';
import {
  useChangeProjectStatus,
  useProjectClients,
  useProjectDetail,
  useProjectFounders,
  useSyncProjectMembers,
  useUpdateProject,
} from '../hooks/use-projects';

type DetailTab = 'deliverables' | 'milestones' | 'updates' | 'history';

/**
 * Project Detail (`/projects/:id`) — Epic 1D User Story P-02.
 * Overview header with live status switcher, priority, due date, assigned founders,
 * edit modal, animated deliverable progress bar, and Deliverables / Milestones /
 * Updates / Status History tabs.
 */
export function ProjectDetailPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const { organization, user } = useSession();
  const orgId = organization?.id;
  const userId = user?.id;
  const toast = useToast();
  const { todayKey, timeZone } = useDashboardDay(organization?.timezone);

  const [activeTab, setActiveTab] = React.useState<DetailTab>('deliverables');
  const [editModalOpen, setEditModalOpen] = React.useState(false);

  const detailQuery = useProjectDetail(orgId, projectId);
  const clientsQuery = useProjectClients(orgId);
  const foundersQuery = useProjectFounders(orgId);

  const updateProjectMutation = useUpdateProject(orgId, projectId, userId);
  const changeStatusMutation = useChangeProjectStatus(orgId, projectId, userId);
  const syncMembersMutation = useSyncProjectMembers(orgId, projectId);

  const detail = detailQuery.data;
  const clients = clientsQuery.data ?? [];
  const founders = foundersQuery.data ?? [];

  const assignedUserIds = React.useMemo(
    () => (detail ? detail.members.map((m) => m.user_id) : []),
    [detail],
  );

  const tabOptions: FilterChipOption<DetailTab>[] = React.useMemo(
    () => [
      {
        value: 'deliverables',
        label: 'Deliverables',
        count: detail?.deliverables.length ?? 0,
      },
      {
        value: 'milestones',
        label: 'Milestones',
        count: detail?.milestones.length ?? 0,
      },
      {
        value: 'updates',
        label: 'Updates',
        count: detail?.updates.length ?? 0,
      },
      {
        value: 'history',
        label: 'Status history',
        count: detail?.statusHistory.length ?? 0,
      },
    ],
    [detail],
  );

  if (!orgId || !projectId || detailQuery.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader title="Project" backTo="/projects" backLabel="Back to projects" />
        <DetailSkeleton />
      </div>
    );
  }

  if (detailQuery.isError || !detail) {
    return (
      <div className="space-y-5">
        <PageHeader title="Project" backTo="/projects" backLabel="Back to projects" />
        <ErrorState
          title="Unable to load project"
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const { project, client, deliverables, milestones, updates, statusHistory, progress } = detail;
  const currentStatus = project.status as ProjectStatus;
  const clientDisplay = client ? client.company_name || client.name : null;
  const monogram = initialsOf(clientDisplay ?? project.name);
  const overdue = isDateOverdue(project.due_date, project.status, todayKey);
  const completedMilestones = milestones.filter((m) => m.status === 'completed').length;
  const deliverableNoun = progress.total === 1 ? 'deliverable' : 'deliverables';

  const handleStatusChange = async (nextStatus: ProjectStatus) => {
    if (nextStatus === currentStatus) return;
    try {
      await changeStatusMutation.mutateAsync({
        oldStatus: currentStatus,
        nextStatus,
      });
      toast.success(`Project moved to ${PROJECT_STATUS_META[nextStatus].label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to change project status.');
    }
  };

  const handleToggleFounder = async (founderId: string) => {
    const exists = assignedUserIds.includes(founderId);
    const nextIds = exists
      ? assignedUserIds.filter((id) => id !== founderId)
      : [...assignedUserIds, founderId];

    try {
      await syncMembersMutation.mutateAsync(nextIds);
      toast.success(exists ? 'Removed founder from project' : 'Assigned founder to project');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update assigned founders.');
    }
  };

  const handleEditSubmit = async (values: CreateProjectInput) => {
    await updateProjectMutation.mutateAsync({
      input: values,
      previousStatus: project.status,
    });
    toast.success('Project details saved');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={project.name}
        subtitle={clientDisplay ?? 'Internal project'}
        backTo="/projects"
        backLabel="Back to projects"
        actions={
          <Button
            variant="secondary"
            onClick={() => setEditModalOpen(true)}
            className="min-h-[44px]"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Edit</span>
          </Button>
        }
      />

      {/* Project Overview Hero Card */}
      <section
        aria-label="Project overview"
        className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3.5">
            <div
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm bg-green-900 text-[16px] font-bold tracking-tight text-white dark:border dark:border-white/10"
            >
              {monogram}
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge domain="project" status={currentStatus} />
                <PriorityPill priority={project.priority} />
                {client ? (
                  <Link
                    to={`/clients/${client.id}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-secondary px-3.5 text-caption font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{clientDisplay}</span>
                  </Link>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-caption">
                {project.start_date ? (
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground tabular-nums">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Started {formatProjectDate(project.start_date, timeZone, todayKey)}</span>
                  </span>
                ) : null}

                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 tabular-nums',
                    overdue
                      ? 'font-semibold text-red-600 dark:text-pill-danger-text'
                      : 'text-muted-foreground',
                  )}
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {project.due_date
                      ? overdue
                        ? `Overdue · Due ${formatProjectDate(project.due_date, timeZone, todayKey)}`
                        : `Due ${formatProjectDate(project.due_date, timeZone, todayKey)}`
                      : 'No due date set'}
                  </span>
                </span>

                {project.completed_at ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-green-700 dark:text-green-300 tabular-nums">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Completed {formatProjectDateTime(project.completed_at, timeZone)}</span>
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Quick Status Switcher */}
          <div className="flex items-center gap-2 sm:self-start">
            <label
              htmlFor="project-status-switcher"
              className="text-caption font-semibold text-muted-foreground"
            >
              Status
            </label>
            <select
              id="project-status-switcher"
              value={currentStatus}
              disabled={changeStatusMutation.isPending}
              onChange={(e) => void handleStatusChange(e.target.value as ProjectStatus)}
              className="h-11 rounded-full border border-input bg-background px-4 text-[13px] font-semibold text-foreground transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
            >
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PROJECT_STATUS_META[status].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {project.description ? (
          <p className="mt-4 max-w-3xl text-body leading-relaxed text-muted-foreground whitespace-pre-wrap">
            {project.description}
          </p>
        ) : null}

        {/* Overall Deliverable Progress Bar */}
        <div className="mt-5 rounded-md bg-background/70 p-4 dark:bg-secondary/60">
          <ProgressBar
            value={progress.percentage}
            label="Overall deliverable progress"
            meta={
              progress.total > 0
                ? `${progress.delivered} / ${progress.total} ${deliverableNoun}`
                : '0 deliverables'
            }
            showPercent
            ariaLabel={`Overall deliverable progress: ${progress.delivered} of ${progress.total} delivered (${progress.percentage}%)`}
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
            <div className="flex flex-wrap items-center gap-4 text-caption text-muted-foreground tabular-nums">
              <span>
                <strong className="font-semibold text-foreground">{progress.delivered}</strong>{' '}
                delivered
              </span>
              <span>
                <strong className="font-semibold text-foreground">
                  {deliverables.filter((d) => d.status === 'review').length}
                </strong>{' '}
                in review
              </span>
              <span>
                <strong className="font-semibold text-foreground">
                  {completedMilestones}/{milestones.length}
                </strong>{' '}
                milestones done
              </span>
            </div>

            {/* Assigned Founders Toggle Strip */}
            {founders.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-caption font-medium text-muted-foreground">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Founders:</span>
                </span>
                {founders.map((founder) => {
                  const assigned = assignedUserIds.includes(founder.id);
                  const displayName = founder.full_name ?? founder.email ?? 'Founder';
                  const firstName = displayName.split(' ')[0] ?? displayName;
                  return (
                    <button
                      key={founder.id}
                      type="button"
                      aria-pressed={assigned}
                      disabled={syncMembersMutation.isPending}
                      onClick={() => void handleToggleFounder(founder.id)}
                      className={cn(
                        'inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition-colors',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
                        assigned
                          ? 'border-green-500 bg-accent text-accent-foreground'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-green-900 text-[10px] font-bold text-white">
                        {initialsOf(founder.full_name, founder.email)}
                      </span>
                      <span>{firstName}</span>
                      {assigned ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Detail Section Tabs */}
      <FilterChips
        options={tabOptions}
        value={activeTab}
        onChange={setActiveTab}
        activeTone="lime"
        ariaLabel="Project sections"
      />

      {/* Active Tab Content */}
      <div>
        {activeTab === 'deliverables' ? (
          <DeliverablesTab
            organizationId={orgId}
            projectId={project.id}
            deliverables={deliverables}
            todayKey={todayKey}
            timeZone={timeZone}
          />
        ) : activeTab === 'milestones' ? (
          <MilestonesTab
            organizationId={orgId}
            projectId={project.id}
            milestones={milestones}
            todayKey={todayKey}
            timeZone={timeZone}
          />
        ) : activeTab === 'updates' ? (
          userId ? (
            <UpdatesTab
              organizationId={orgId}
              projectId={project.id}
              userId={userId}
              updates={updates}
              timeZone={timeZone}
            />
          ) : null
        ) : (
          <StatusHistoryTab entries={statusHistory} timeZone={timeZone} />
        )}
      </div>

      {/* Edit Project Modal */}
      <ProjectFormModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        mode="edit"
        initialProject={project}
        initialMemberIds={assignedUserIds}
        clients={clients}
        founders={founders}
        isSubmitting={updateProjectMutation.isPending}
        onSubmit={handleEditSubmit}
      />
    </div>
  );
}
