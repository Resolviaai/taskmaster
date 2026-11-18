import { ArrowRight, History } from 'lucide-react';

import { EmptyState, StatusBadge } from '@/components/common';
import { initialsOf } from '@/lib/format';
import type { ProjectStatusHistoryWithActor } from '@/services/projects.service';
import { formatProjectDateTime } from './project-date-utils';

export interface StatusHistoryTabProps {
  entries: readonly ProjectStatusHistoryWithActor[];
  timeZone: string;
}

/**
 * Append-only audit timeline of `project_status_history` rows.
 * RLS enforces SELECT + INSERT only (never editable or deletable).
 */
export function StatusHistoryTab({ entries, timeZone }: StatusHistoryTabProps) {
  return (
    <section aria-label="Project status history" className="space-y-4">
      <div>
        <h2 className="text-h2 text-foreground">
          Status history{' '}
          <span className="font-medium text-muted-foreground tabular-nums">({entries.length})</span>
        </h2>
        <p className="text-meta text-muted-foreground">
          Immutable audit log of every lifecycle status change on this project.
        </p>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={History}
          iconTint="neutral"
          title="No status transitions recorded"
          description="Status changes are recorded automatically whenever the project moves stages."
        />
      ) : (
        <ol className="relative space-y-3 before:absolute before:bottom-4 before:left-[19px] before:top-4 before:w-px before:bg-border">
          {entries.map((entry) => {
            const actorName = entry.actor?.full_name ?? entry.actor?.email ?? 'Founder';
            const initials = initialsOf(entry.actor?.full_name, entry.actor?.email);

            return (
              <li key={entry.id} className="relative flex items-start gap-3.5 pl-0">
                <span
                  aria-hidden="true"
                  className="relative z-10 mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-background bg-accent text-caption font-bold text-accent-foreground"
                >
                  {initials}
                </span>

                <div className="min-w-0 flex-1 rounded-md bg-card p-4 shadow-card dark:border dark:border-border">
                  <div className="flex flex-wrap items-center gap-2">
                    {entry.old_status ? (
                      <>
                        <StatusBadge domain="project" status={entry.old_status} />
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <StatusBadge domain="project" status={entry.new_status} />
                      </>
                    ) : (
                      <>
                        <span className="text-meta font-medium text-muted-foreground">
                          Project created as
                        </span>
                        <StatusBadge domain="project" status={entry.new_status} />
                      </>
                    )}
                  </div>

                  <p className="mt-2 text-caption text-muted-foreground tabular-nums">
                    Changed by <span className="font-semibold text-foreground">{actorName}</span>
                    {entry.created_at ? (
                      <> · {formatProjectDateTime(entry.created_at, timeZone)}</>
                    ) : null}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
