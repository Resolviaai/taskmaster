import * as React from 'react';
import { MessageSquare, Send, Trash2 } from 'lucide-react';

import { ConfirmDialog, EmptyState, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { initialsOf } from '@/lib/format';
import { createProjectUpdateSchema } from '@/schemas/projects.schema';
import type { ProjectUpdateWithAuthor } from '@/services/projects.service';
import { useCreateProjectUpdate, useDeleteProjectUpdate } from '../hooks/use-projects';
import { formatProjectDateTime } from './project-date-utils';

export interface UpdatesTabProps {
  organizationId: string;
  projectId: string;
  userId: string;
  updates: readonly ProjectUpdateWithAuthor[];
  timeZone: string;
}

export function UpdatesTab({
  organizationId,
  projectId,
  userId,
  updates,
  timeZone,
}: UpdatesTabProps) {
  const toast = useToast();
  const [content, setContent] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<ProjectUpdateWithAuthor | null>(null);

  const createMutation = useCreateProjectUpdate(organizationId, projectId, userId);
  const deleteMutation = useDeleteProjectUpdate(organizationId, projectId);

  const handlePost = async (event?: React.FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setFormError(null);

    const parsed = createProjectUpdateSchema.safeParse({ content });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please write an update before posting.');
      return;
    }

    try {
      await createMutation.mutateAsync({ content: parsed.data.content });
      setContent('');
      toast.success('Project update posted');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to post project update.';
      setFormError(msg);
      toast.error(msg);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteMutation.mutateAsync(deleting.id);
      toast.success('Update removed');
      setDeleting(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete update.');
    }
  };

  return (
    <section aria-label="Project updates" className="space-y-4">
      <div>
        <h2 className="text-h2 text-foreground">
          Updates{' '}
          <span className="font-medium text-muted-foreground tabular-nums">({updates.length})</span>
        </h2>
        <p className="text-meta text-muted-foreground">
          Capture decisions, client feedback, and progress summaries for both founders.
        </p>
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => void handlePost(e)}
        className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
      >
        <label htmlFor="project-update-input" className="sr-only">
          Write a project update
        </label>
        <textarea
          id="project-update-input"
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (formError) setFormError(null);
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && content.trim()) {
              e.preventDefault();
              void handlePost();
            }
          }}
          placeholder="Share a status update, client feedback, or next-step note…"
          className="min-h-[96px] w-full resize-y rounded-sm border border-input bg-background px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
        />

        {formError ? (
          <p role="alert" className="mt-2 text-caption text-red-600 dark:text-pill-danger-text">
            {formError}
          </p>
        ) : null}

        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-caption text-faint">Press Ctrl+Enter to post</span>
          <Button
            type="submit"
            variant="primary"
            disabled={createMutation.isPending || content.trim().length === 0}
            className="min-h-[44px]"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{createMutation.isPending ? 'Posting…' : 'Post update'}</span>
          </Button>
        </div>
      </form>

      {/* Narrative feed */}
      {updates.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          iconTint="teal"
          title="No updates posted yet"
          description="Post the first narrative update above to keep a shared log of progress and decisions."
        />
      ) : (
        <ul className="space-y-3">
          {updates.map((update) => {
            const authorName = update.author?.full_name ?? update.author?.email ?? 'Founder';
            const initials = initialsOf(update.author?.full_name, update.author?.email);

            return (
              <li
                key={update.id}
                className="rounded-md bg-card p-4 shadow-card dark:border dark:border-border md:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-900 text-caption font-bold text-white"
                    >
                      {initials}
                    </span>
                    <div>
                      <p className="text-[14px] font-semibold text-foreground">{authorName}</p>
                      {update.created_at ? (
                        <p className="text-caption text-muted-foreground tabular-nums">
                          {formatProjectDateTime(update.created_at, timeZone)}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeleting(update)}
                    aria-label="Delete project update"
                    className="inline-flex h-11 w-11 -mr-2 -mt-2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <p className="mt-3 text-body leading-relaxed text-foreground whitespace-pre-wrap">
                  {update.content}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleConfirmDelete}
        title="Delete project update?"
        description="This update will be permanently removed from the project feed."
        confirmLabel="Delete update"
        tone="destructive"
        isLoading={deleteMutation.isPending}
      />
    </section>
  );
}
