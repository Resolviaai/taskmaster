import { Calendar } from 'lucide-react';

import { useClientProjects } from '@/hooks/use-client-projects';
import { clientsFailureCopy, formatDayLabel } from '@/hooks/use-clients-shared';
import { priorityBadge, projectStatusBadge, StatusPill } from './client-status';
import { EmptyState, SectionError, SectionHeading, SkeletonRows } from './section-primitives';

/**
 * Projects section (clients.md §4): read-only rows for projects linked to
 * this client (`client_id` is nullable — unlinked projects are NOT listed
 * here). Row: name, project status pill (§2.5), due date, priority pill
 * (§2.6). No linking — the Projects module owns project flows.
 */
export function ProjectsSection({
  organizationId,
  clientId,
}: {
  organizationId: string;
  clientId: string;
}) {
  const projects = useClientProjects(organizationId, clientId);

  return (
    <section aria-labelledby="client-projects-heading" className="flex flex-col gap-3">
      <SectionHeading
        id="client-projects-heading"
        title="Projects"
        count={projects.data?.length ?? null}
      />
      {projects.isPending ? (
        <SkeletonRows count={2} />
      ) : projects.isError ? (
        <SectionError
          message={clientsFailureCopy('client-projects')}
          onRetry={() => void projects.refetch()}
        />
      ) : projects.data.length === 0 ? (
        <EmptyState
          title="No projects for this client yet"
          hint="Projects you run for this client will appear here."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {projects.data.map((project) => {
            const priority = priorityBadge(project.priority);
            return (
              <li
                key={project.id}
                className="flex min-h-[44px] items-center gap-3 rounded-md bg-card p-3 shadow-card"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-semibold text-foreground">{project.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-meta text-faint">
                    <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {project.due_date === null
                        ? 'No due date'
                        : `Due ${formatDayLabel(project.due_date)}`}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <StatusPill style={projectStatusBadge(project.status)} />
                  <StatusPill style={priority} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
