import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Database,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';

import { StatusBadge } from '@/components/common';
import { IconTile } from '@/components/ui/icon-tile';
import { cn } from '@/lib/utils';
import type { ConfirmDraftTaskInput } from '@/schemas/assistant.schema';
import type { EnrichedAiMessage } from '@/services/assistant.service';
import { SafeMarkdown } from './safe-markdown';
import { TaskDraftCard } from './task-draft-card';

export interface MessageBubbleProps {
  message: EnrichedAiMessage;
  userInitials: string;
  isConfirmingDraft: boolean;
  isSubmittingFeedback: boolean;
  onConfirmDraftTask: (messageId: string, payload: ConfirmDraftTaskInput) => void;
  onSubmitFeedback: (messageId: string, rating: 1 | 5) => void;
}

export function MessageBubble({
  message,
  userInitials,
  isConfirmingDraft,
  isSubmittingFeedback,
  onConfirmDraftTask,
  onSubmitFeedback,
}: MessageBubbleProps) {
  const [sourcesOpen, setSourcesOpen] = React.useState(false);

  if (message.role === 'user') {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-[85%] rounded-md bg-green-900 px-4 py-3 text-body text-white shadow-card dark:bg-green-700 md:max-w-[75%]">
          <p className="whitespace-pre-wrap leading-relaxed">{message.content ?? ''}</p>
        </div>
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-900 text-caption font-semibold text-white shadow-card dark:bg-green-700"
        >
          {userInitials}
        </span>
      </div>
    );
  }

  const meta = message.parsedMetadata;
  const hasTransparency = meta.toolsUsed.length > 0 || meta.sources.length > 0;

  return (
    <div className="flex items-start gap-2.5">
      <IconTile
        tint={meta.guardrailBlocked ? 'amber' : 'green'}
        size="sm"
        className="mt-0.5"
      >
        {meta.guardrailBlocked ? (
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        )}
      </IconTile>

      <div className="min-w-0 flex-1 rounded-md bg-card p-4 shadow-card dark:border dark:border-border">
        <SafeMarkdown content={message.content ?? ''} />

        {meta.taskDraft ? (
          <TaskDraftCard
            draft={meta.taskDraft}
            createdTaskId={meta.createdTaskId}
            createdTaskTitle={meta.createdTaskTitle}
            isConfirming={isConfirmingDraft}
            onConfirm={(payload) => onConfirmDraftTask(message.id, payload)}
          />
        ) : null}

        {/* Footer: Sources & tools checked transparency pill + ai_feedback buttons */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
          {hasTransparency ? (
            <button
              type="button"
              aria-expanded={sourcesOpen}
              onClick={() => setSourcesOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-secondary px-3.5 text-caption font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Sources &amp; tools checked ({meta.toolsUsed.length})
              </span>
              {sourcesOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="text-caption text-faint">Read-only workspace briefing</span>
          )}

          <div className="flex items-center gap-1" role="group" aria-label="Rate assistant answer">
            <button
              type="button"
              disabled={isSubmittingFeedback}
              aria-label="Mark answer helpful"
              aria-pressed={message.userRating === 5}
              onClick={() => onSubmitFeedback(message.id, 5)}
              className={cn(
                'inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                message.userRating === 5
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              <ThumbsUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={isSubmittingFeedback}
              aria-label="Mark answer unhelpful"
              aria-pressed={message.userRating === 1}
              onClick={() => onSubmitFeedback(message.id, 1)}
              className={cn(
                'inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                message.userRating === 1
                  ? 'bg-pill-danger text-pill-danger-text'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              <ThumbsDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Expandable audit transparency drawer */}
        {sourcesOpen && hasTransparency ? (
          <div className="mt-2.5 space-y-2.5 rounded-sm bg-secondary/60 p-3 text-caption">
            {meta.toolsUsed.length > 0 ? (
              <div>
                <p className="font-semibold text-foreground">Logged read-only tool checks</p>
                <ul className="mt-1.5 space-y-1">
                  {meta.toolsUsed.map((tool, idx) => (
                    <li
                      key={`${tool.toolName}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground"
                    >
                      <span>{tool.label}</span>
                      <div className="flex items-center gap-1.5">
                        {typeof tool.itemCount === 'number' ? (
                          <span className="tabular-nums text-faint">
                            {tool.itemCount} item{tool.itemCount === 1 ? '' : 's'}
                          </span>
                        ) : null}
                        <StatusBadge
                          tone={
                            tool.status === 'completed'
                              ? 'completed'
                              : tool.status === 'blocked'
                                ? 'warn'
                                : 'danger'
                          }
                          label={tool.status}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {meta.sources.length > 0 ? (
              <div className="border-t border-border/70 pt-2">
                <p className="font-semibold text-foreground">Referenced workspace links</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {meta.sources.map((src) => (
                    <Link
                      key={src.href}
                      to={src.href}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-card px-3.5 py-1 text-caption font-medium text-foreground shadow-card transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <span className="max-w-[180px] truncate">{src.label}</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            {meta.memoryAppliedCount > 0 ? (
              <p className="border-t border-border/70 pt-2 text-faint">
                {meta.memoryAppliedCount} approved workspace memory item
                {meta.memoryAppliedCount === 1 ? '' : 's'} active.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
