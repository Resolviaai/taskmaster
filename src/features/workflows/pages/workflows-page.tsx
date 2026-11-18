import * as React from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  FileCode2,
  GitBranch,
  Layers,
  ListChecks,
  Play,
  Plus,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

import {
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  ProgressBar,
  SearchInput,
  StatusBadge,
  useToast,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { IconTile } from '@/components/ui/icon-tile';
import { Skeleton } from '@/components/ui/skeleton';
import { useDashboardDay } from '@/hooks/use-dashboard-day';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import type {
  CreateWorkflowTemplateInput,
  StartWorkflowRunInput,
  WorkflowRunStatus,
  WorkflowTemplateStatus,
} from '@/schemas/workflows.schema';
import { RunDetailView } from '../components/run-detail-view';
import { StartRunModal } from '../components/start-run-modal';
import { TemplateDetailView } from '../components/template-detail-view';
import { TemplateFormModal } from '../components/template-form-modal';
import { formatWorkflowDate } from '../components/workflow-date-utils';
import {
  useCreateWorkflowTemplate,
  usePublishedTemplateVersions,
  useStartWorkflowRun,
  useWorkflowRuns,
  useWorkflowTemplates,
} from '../hooks/use-workflows';

type TopSection = 'runs' | 'templates';
type RunStatusFilter = 'all' | Exclude<WorkflowRunStatus, 'draft'>;
type TemplateStatusFilter = 'all' | WorkflowTemplateStatus;

const RUN_STATUS_ORDER: ReadonlyArray<{ value: RunStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const TEMPLATE_STATUS_ORDER: ReadonlyArray<{ value: TemplateStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
];

function WorkflowsGridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading workflows"
      className="grid grid-cols-1 gap-4 md:grid-cols-2"
    >
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-1 items-center gap-3">
              <Skeleton className="h-10 w-10 shrink-0 rounded-sm" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          <div className="mt-4 space-y-2">
            <Skeleton className="h-2 w-full rounded-full" />
            <div className="flex justify-between pt-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Workflows Management (`/workflows`) — Epic 2B (WF-01 & WF-02).
 * Strictly separates live executions (**Active Runs**) from reusable versioned
 * blueprints (**Templates**). Never writes workflow run tasks to `public.tasks`.
 */
export function WorkflowsPage() {
  const { organization, user, orgMembers } = useSession();
  const orgId = organization?.id;
  const userId = user?.id;
  const toast = useToast();
  const { todayKey, timeZone } = useDashboardDay(organization?.timezone);

  const [searchParams, setSearchParams] = useSearchParams();
  const activeRunId = searchParams.get('run');
  const activeTemplateId = searchParams.get('template');
  const tabParam = searchParams.get('tab');
  const topSection: TopSection =
    activeTemplateId !== null
      ? 'templates'
      : activeRunId !== null
        ? 'runs'
        : tabParam === 'templates'
          ? 'templates'
          : 'runs';

  const [runStatusFilter, setRunStatusFilter] = React.useState<RunStatusFilter>('all');
  const [templateStatusFilter, setTemplateStatusFilter] =
    React.useState<TemplateStatusFilter>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const [newTemplateOpen, setNewTemplateOpen] = React.useState(false);
  const [startRunModal, setStartRunModal] = React.useState<{
    open: boolean;
    versionId: string | null;
  }>({ open: false, versionId: null });

  const runsQuery = useWorkflowRuns(orgId);
  const templatesQuery = useWorkflowTemplates(orgId);
  const publishedVersionsQuery = usePublishedTemplateVersions(orgId);

  const createTemplateMutation = useCreateWorkflowTemplate(orgId, userId);
  const startRunMutation = useStartWorkflowRun(orgId, userId);

  const runs = runsQuery.data ?? [];
  const templates = templatesQuery.data ?? [];
  const publishedVersions = publishedVersionsQuery.data ?? [];

  const switchTopSection = (next: TopSection) => {
    const params = new URLSearchParams();
    params.set('tab', next);
    setSearchParams(params);
    setSearchQuery('');
  };

  const openRunDetail = (runId: string) => {
    const params = new URLSearchParams();
    params.set('tab', 'runs');
    params.set('run', runId);
    setSearchParams(params);
  };

  const openTemplateDetail = (templateId: string) => {
    const params = new URLSearchParams();
    params.set('tab', 'templates');
    params.set('template', templateId);
    setSearchParams(params);
  };

  const closeDetail = (targetTab: TopSection) => {
    const params = new URLSearchParams();
    params.set('tab', targetTab);
    setSearchParams(params);
  };

  const handleCreateTemplate = async (values: CreateWorkflowTemplateInput) => {
    const created = await createTemplateMutation.mutateAsync(values);
    toast.success(`Created template "${created.template.name}" (v1 draft)`);
    openTemplateDetail(created.template.id);
  };

  const handleStartRun = async (values: StartWorkflowRunInput) => {
    const created = await startRunMutation.mutateAsync(values);
    toast.success(`Started run "${created.name}"`);
    openRunDetail(created.id);
  };

  /* ------------------------------------------------------------------------ */
  /* Filtered Lists & Counts                                                  */
  /* ------------------------------------------------------------------------ */

  const searchLower = searchQuery.trim().toLowerCase();

  const searchFilteredRuns = React.useMemo(() => {
    if (!searchLower) return runs;
    return runs.filter((run) =>
      [run.name, run.description ?? '', run.templateName]
        .join(' ')
        .toLowerCase()
        .includes(searchLower),
    );
  }, [runs, searchLower]);

  const runChipOptions: FilterChipOption<RunStatusFilter>[] = React.useMemo(() => {
    const counts: Record<RunStatusFilter, number> = {
      all: searchFilteredRuns.length,
      active: 0,
      paused: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const r of searchFilteredRuns) {
      if (r.status in counts) {
        counts[r.status as Exclude<WorkflowRunStatus, 'draft'>] += 1;
      }
    }
    return RUN_STATUS_ORDER.map((item) => ({
      value: item.value,
      label: item.label,
      count: counts[item.value],
    }));
  }, [searchFilteredRuns]);

  const visibleRuns = React.useMemo(() => {
    if (runStatusFilter === 'all') return searchFilteredRuns;
    return searchFilteredRuns.filter((r) => r.status === runStatusFilter);
  }, [searchFilteredRuns, runStatusFilter]);

  const searchFilteredTemplates = React.useMemo(() => {
    if (!searchLower) return templates;
    return templates.filter((tpl) =>
      [tpl.name, tpl.description ?? '', tpl.category ?? '']
        .join(' ')
        .toLowerCase()
        .includes(searchLower),
    );
  }, [templates, searchLower]);

  const templateChipOptions: FilterChipOption<TemplateStatusFilter>[] = React.useMemo(() => {
    const counts: Record<TemplateStatusFilter, number> = {
      all: searchFilteredTemplates.length,
      active: 0,
      draft: 0,
      archived: 0,
    };
    for (const tpl of searchFilteredTemplates) {
      if (tpl.status in counts) {
        counts[tpl.status as WorkflowTemplateStatus] += 1;
      }
    }
    return TEMPLATE_STATUS_ORDER.map((item) => ({
      value: item.value,
      label: item.label,
      count: counts[item.value],
    }));
  }, [searchFilteredTemplates]);

  const visibleTemplates = React.useMemo(() => {
    if (templateStatusFilter === 'all') return searchFilteredTemplates;
    return searchFilteredTemplates.filter((t) => t.status === templateStatusFilter);
  }, [searchFilteredTemplates, templateStatusFilter]);

  const activeRunsCount = runs.filter((r) => r.status === 'active' || r.status === 'paused').length;

  /* ------------------------------------------------------------------------ */
  /* Workspace Loading & Detail Views                                         */
  /* ------------------------------------------------------------------------ */

  if (!orgId || !userId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Workflows"
          subtitle="Reusable blueprints and live process executions."
        />
        <WorkflowsGridSkeleton />
      </div>
    );
  }

  if (activeRunId) {
    return (
      <RunDetailView
        organizationId={orgId}
        userId={userId}
        runId={activeRunId}
        orgMembers={orgMembers}
        todayKey={todayKey}
        timeZone={timeZone}
        onBack={() => closeDetail('runs')}
      />
    );
  }

  if (activeTemplateId) {
    return (
      <>
        <TemplateDetailView
          organizationId={orgId}
          userId={userId}
          templateId={activeTemplateId}
          timeZone={timeZone}
          onBack={() => closeDetail('templates')}
          onStartRunFromVersion={(versionId) => setStartRunModal({ open: true, versionId })}
        />

        <StartRunModal
          open={startRunModal.open}
          onClose={() => setStartRunModal({ open: false, versionId: null })}
          publishedVersions={publishedVersions}
          preselectedVersionId={startRunModal.versionId}
          isSubmitting={startRunMutation.isPending}
          onStartRun={handleStartRun}
        />
      </>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* Main Directory (Segmented: Active Runs vs Templates)                     */
  /* ------------------------------------------------------------------------ */

  return (
    <div className="space-y-5">
      <PageHeader
        title="Workflows"
        subtitle={
          topSection === 'runs'
            ? 'Live process executions snapshotted from published templates.'
            : 'Versioned SOP blueprints — kept strictly separate from live runs.'
        }
        actions={
          topSection === 'runs' ? (
            <Button
              variant="primary"
              onClick={() => setStartRunModal({ open: true, versionId: null })}
              className="min-h-[44px]"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Start run</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => setNewTemplateOpen(true)}
              className="min-h-[44px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New template</span>
            </Button>
          )
        }
      />

      {/* Top Segmented Toggle: Active Runs vs Templates */}
      <div
        role="group"
        aria-label="Workflow workspace view"
        className="inline-flex w-full rounded-full bg-secondary p-1 sm:w-auto"
      >
        <button
          type="button"
          aria-pressed={topSection === 'runs'}
          onClick={() => switchTopSection('runs')}
          className={cn(
            'inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition-all duration-150 sm:flex-initial',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            topSection === 'runs'
              ? 'bg-lime-300 text-green-900 shadow-card dark:bg-lime-300/20 dark:text-lime-300'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          <span>Active Runs</span>
          <span className="tabular-nums opacity-80">({activeRunsCount})</span>
        </button>

        <button
          type="button"
          aria-pressed={topSection === 'templates'}
          onClick={() => switchTopSection('templates')}
          className={cn(
            'inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition-all duration-150 sm:flex-initial',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            topSection === 'templates'
              ? 'bg-lime-300 text-green-900 shadow-card dark:bg-lime-300/20 dark:text-lime-300'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <FileCode2 className="h-4 w-4" aria-hidden="true" />
          <span>Templates</span>
          <span className="tabular-nums opacity-80">({templates.length})</span>
        </button>
      </div>

      {/* Search & Status Filter Bar */}
      <div className="space-y-3">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder={
            topSection === 'runs'
              ? 'Search runs by name or source template…'
              : 'Search templates by name or category…'
          }
          aria-label={topSection === 'runs' ? 'Search workflow runs' : 'Search workflow templates'}
        />

        {topSection === 'runs' ? (
          <FilterChips
            options={runChipOptions}
            value={runStatusFilter}
            onChange={setRunStatusFilter}
            activeTone="lime"
            ariaLabel="Filter workflow runs by status"
          />
        ) : (
          <FilterChips
            options={templateChipOptions}
            value={templateStatusFilter}
            onChange={setTemplateStatusFilter}
            activeTone="lime"
            ariaLabel="Filter workflow templates by status"
          />
        )}
      </div>

      {/* ==================================================================== */}
      {/* ACTIVE RUNS VIEW                                                     */}
      {/* ==================================================================== */}
      {topSection === 'runs' ? (
        runsQuery.isPending ? (
          <WorkflowsGridSkeleton />
        ) : runsQuery.isError ? (
          <ErrorState
            title="Could not load workflow runs"
            error={runsQuery.error}
            onRetry={() => void runsQuery.refetch()}
          />
        ) : runs.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            iconTint="green"
            title="No workflow runs yet"
            description={
              publishedVersions.length > 0
                ? 'Launch a run from any published template to track stage-by-stage execution.'
                : 'Publish a workflow template first, then start your first live run here.'
            }
            actionLabel={publishedVersions.length > 0 ? 'Start first run' : 'Open Templates'}
            onAction={() => {
              if (publishedVersions.length > 0) {
                setStartRunModal({ open: true, versionId: null });
              } else {
                switchTopSection('templates');
              }
            }}
          />
        ) : visibleRuns.length === 0 ? (
          <EmptyState
            icon={GitBranch}
            iconTint="neutral"
            title="No matching workflow runs"
            description="Try clearing your search or switching the status filter."
            actionLabel="Clear filters"
            onAction={() => {
              setRunStatusFilter('all');
              setSearchQuery('');
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {visibleRuns.map((run) => (
              <button
                key={run.id}
                type="button"
                onClick={() => openRunDetail(run.id)}
                className={cn(
                  'group flex flex-col justify-between rounded-md bg-card p-4 text-left shadow-card transition-all duration-150 ease-brand md:p-5',
                  'hover:-translate-y-0.5 hover:shadow-float active:scale-[0.99] motion-reduce:transform-none',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                  'dark:border dark:border-border',
                )}
              >
                <div className="w-full">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <IconTile
                        tint={run.progress.blocked > 0 ? 'red' : 'green'}
                        size="md"
                      >
                        <GitBranch className="h-5 w-5" aria-hidden="true" />
                      </IconTile>
                      <div className="min-w-0">
                        <h2 className="line-clamp-2 text-[15px] font-semibold text-foreground group-hover:text-green-800 dark:group-hover:text-green-300">
                          {run.name}
                        </h2>
                        <p className="mt-0.5 truncate text-meta text-muted-foreground">
                          {run.templateName}
                          {run.versionNumber ? ` · v${run.versionNumber}` : ''}
                        </p>
                      </div>
                    </div>
                    <StatusBadge domain="workflow_run" status={run.status} className="shrink-0" />
                  </div>

                  <div className="mt-4">
                    <ProgressBar
                      value={run.progress.percentage}
                      label={`${run.completedStageCount} / ${run.stageCount} stages`}
                      meta={`${run.progress.resolved} / ${run.progress.total} tasks`}
                      showPercent
                    />
                  </div>
                </div>

                <div className="mt-4 flex w-full items-center justify-between gap-2 border-t border-border/70 pt-3 text-caption">
                  <div className="flex flex-wrap items-center gap-3 text-muted-foreground tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        Started {formatWorkflowDate(run.started_at ?? run.created_at, timeZone, todayKey)}
                      </span>
                    </span>
                    {run.progress.blocked > 0 ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-pill-danger-text">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{run.progress.blocked} blocked</span>
                      </span>
                    ) : null}
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transform-none"
                    aria-hidden="true"
                  />
                </div>
              </button>
            ))}
          </div>
        )
      ) : /* ==================================================================== */
      /* TEMPLATES VIEW (Reusable Versioned Blueprints)                        */
      /* ==================================================================== */
      templatesQuery.isPending ? (
        <WorkflowsGridSkeleton />
      ) : templatesQuery.isError ? (
        <ErrorState
          title="Could not load workflow templates"
          error={templatesQuery.error}
          onRetry={() => void templatesQuery.refetch()}
        />
      ) : templates.length === 0 ? (
        <EmptyState
          icon={FileCode2}
          iconTint="teal"
          title="No workflow templates yet"
          description="Standardize repeatable processes like Client Onboarding or Video Production as versioned blueprints."
          actionLabel="Create first template"
          onAction={() => setNewTemplateOpen(true)}
        />
      ) : visibleTemplates.length === 0 ? (
        <EmptyState
          icon={FileCode2}
          iconTint="neutral"
          title="No matching templates"
          description="Try clearing your search or switching the status filter."
          actionLabel="Clear filters"
          onAction={() => {
            setTemplateStatusFilter('all');
            setSearchQuery('');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleTemplates.map((tpl) => {
            const publishedVer = tpl.latestPublishedVersion;
            return (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-md bg-card p-4 shadow-card transition-shadow duration-150 hover:shadow-float dark:border dark:border-border md:p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => openTemplateDetail(tpl.id)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                    >
                      <IconTile tint="teal" size="md">
                        <FileCode2 className="h-5 w-5" aria-hidden="true" />
                      </IconTile>
                      <div className="min-w-0">
                        <h2 className="line-clamp-2 text-[15px] font-semibold text-foreground hover:text-green-800 dark:hover:text-green-300">
                          {tpl.name}
                        </h2>
                        <p className="mt-0.5 truncate text-meta text-muted-foreground">
                          {tpl.category ?? 'General workflow'}
                        </p>
                      </div>
                    </button>
                    <StatusBadge domain="workflow_template" status={tpl.status} className="shrink-0" />
                  </div>

                  {tpl.description ? (
                    <p className="mt-3 line-clamp-2 text-meta text-muted-foreground">
                      {tpl.description}
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center gap-3 text-caption text-muted-foreground tabular-nums">
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 font-semibold text-foreground">
                      {publishedVer
                        ? `v${publishedVer.version_number} Published`
                        : tpl.latestVersion
                          ? `v${tpl.latestVersion.version_number} Draft`
                          : 'No versions'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {tpl.stageCount} {tpl.stageCount === 1 ? 'stage' : 'stages'}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {tpl.taskCount} {tpl.taskCount === 1 ? 'task' : 'tasks'}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {tpl.runCount} {tpl.runCount === 1 ? 'run' : 'runs'}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-3">
                  <Button
                    variant="secondary"
                    onClick={() => openTemplateDetail(tpl.id)}
                    className="min-h-[44px] px-4 text-[13px]"
                  >
                    <span>Open builder</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  {publishedVer && tpl.status !== 'archived' ? (
                    <Button
                      variant="tinted"
                      onClick={() =>
                        setStartRunModal({ open: true, versionId: publishedVer.id })
                      }
                      className="min-h-[44px] px-4 text-[13px]"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Start run</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Template Modal */}
      <TemplateFormModal
        open={newTemplateOpen}
        onClose={() => setNewTemplateOpen(false)}
        mode="create"
        isSubmitting={createTemplateMutation.isPending}
        onSubmit={handleCreateTemplate}
      />

      {/* Start Run Modal */}
      <StartRunModal
        open={startRunModal.open}
        onClose={() => setStartRunModal({ open: false, versionId: null })}
        publishedVersions={publishedVersions}
        preselectedVersionId={startRunModal.versionId}
        isSubmitting={startRunMutation.isPending}
        onGoToTemplates={() => switchTopSection('templates')}
        onStartRun={handleStartRun}
      />
    </div>
  );
}
