import { Calendar, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { PriorityPill, ProgressBar, StatusBadge } from '@/components/common';
import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/utils';
import { isDateOverdue } from '@/schemas/projects.schema';
import type { FounderProfile, ProjectWithMeta } from '@/services/projects.service';
import { formatProjectDate } from './project-date-utils';

export interface ProjectCardProps {
  project: ProjectWithMeta;
  foundersById: ReadonlyMap<string, FounderProfile>;
  todayKey: string;
  timeZone: string;
}

/**
 * Project directory card (DESIGN-SYSTEM.md §7–§8 & reference Screen 3):
 * dark forest-green monogram tile, title + client caption, status badge,
 * deliverable progress bar (`8 / 12 deliverables · 67%`), priority pill,
 * overdue-aware due date, and assigned founder avatars.
 */
export function ProjectCard({ project, foundersById, todayKey, timeZone }: ProjectCardProps) {
  const clientDisplay = project.client
    ? project.client.company_name || project.client.name
    : null;
  const monogram = initialsOf(clientDisplay ?? project.name);
  const overdue = isDateOverdue(project.due_date, project.status, todayKey);
  const dueLabel = project.due_date
    ? formatProjectDate(project.due_date, timeZone, todayKey)
    : 'No due date';

  const { delivered, total, percentage } = project.progress;
  const deliverableNoun = total === 1 ? 'deliverable' : 'deliverables';

  const assignedFounders = project.member_user_ids
    .map((id) => foundersById.get(id))
    .filter((f): f is FounderProfile => f !== undefined);

  return (
    <Link
      to={`/projects/${project.id}`}
      className={cn(
        'group flex flex-col justify-between rounded-md border border-border/70 bg-card p-4 text-card-foreground shadow-card transition-all duration-150 ease-brand md:p-5',
        'hover:-translate-y-0.5 hover:border-border hover:shadow-float active:scale-[0.99] motion-reduce:transform-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        'dark:border-white/10 dark:hover:border-white/20',
      )}
    >
      <div>
        {/* Top identity row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-primary text-[15px] font-bold tracking-tight text-primary-foreground shadow-sm dark:border dark:border-white/10"
            >
              {monogram}
            </div>
            <div className="min-w-0">
              <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground group-hover:text-primary">
                {project.name}
              </h2>
              <p className="mt-0.5 truncate text-meta text-muted-foreground">
                {clientDisplay ?? 'Internal project'}
              </p>
            </div>
          </div>

          <StatusBadge domain="project" status={project.status} className="shrink-0" />
        </div>

        {/* Deliverable progress bar */}
        <div className="mt-4">
          {total > 0 ? (
            <ProgressBar
              value={percentage}
              label="Deliverables"
              meta={`${delivered} / ${total} ${deliverableNoun}`}
              showPercent
              ariaLabel={`${project.name} deliverables progress: ${delivered} of ${total} delivered (${percentage}%)`}
            />
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-caption">
                <span className="font-medium text-muted-foreground">Deliverables</span>
                <span className="font-medium text-faint">No deliverables yet</span>
              </div>
              <div
                aria-hidden="true"
                className="h-2 w-full rounded-full bg-secondary"
              />
            </div>
          )}
        </div>
      </div>

      {/* Footer metadata row */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <PriorityPill priority={project.priority} />
          <span
            className={cn(
              'inline-flex items-center gap-1.5 text-caption tabular-nums',
              overdue
                ? 'font-semibold text-red-600 dark:text-pill-danger-text'
                : 'font-medium text-muted-foreground',
            )}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{overdue ? `Overdue · ${dueLabel}` : dueLabel}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {assignedFounders.length > 0 ? (
            <div className="flex -space-x-1.5" aria-label="Assigned founders">
              {assignedFounders.map((founder) => (
                <span
                  key={founder.id}
                  title={founder.full_name ?? founder.email ?? 'Founder'}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-card bg-accent text-[11px] font-bold text-accent-foreground"
                >
                  {initialsOf(founder.full_name, founder.email)}
                </span>
              ))}
            </div>
          ) : null}
          <ChevronRight
            className="h-4 w-4 text-faint transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transform-none"
            aria-hidden="true"
          />
        </div>
      </div>
    </Link>
  );
}
