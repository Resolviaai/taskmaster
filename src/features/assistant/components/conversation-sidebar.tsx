import * as React from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

import { CardListSkeleton, ConfirmDialog, ErrorState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  formatConversationDisplayTitle,
  isConversationArchived,
} from '@/schemas/assistant.schema';
import type { AiConversationRow } from '@/services/assistant.service';

export interface ConversationSidebarProps {
  conversations: readonly AiConversationRow[];
  activeConversationId: string | null;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isBusy: boolean;
  onRetry: () => void;
  onSelect: (conversationId: string) => void;
  onCreateNew: () => void;
  onRename: (conversationId: string, title: string) => Promise<void>;
  onToggleArchive: (
    conversationId: string,
    currentTitle: string | null,
    archive: boolean,
  ) => void;
  onDelete: (conversationId: string) => Promise<void>;
}

export function ConversationSidebar({
  conversations,
  activeConversationId,
  isLoading,
  isError,
  error,
  isBusy,
  onRetry,
  onSelect,
  onCreateNew,
  onRename,
  onToggleArchive,
  onDelete,
}: ConversationSidebarProps) {
  const [showArchived, setShowArchived] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingTitle, setEditingTitle] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState<AiConversationRow | null>(null);

  const activeList = React.useMemo(
    () => conversations.filter((c) => !isConversationArchived(c.title)),
    [conversations],
  );
  const archivedList = React.useMemo(
    () => conversations.filter((c) => isConversationArchived(c.title)),
    [conversations],
  );
  const visibleList = showArchived ? archivedList : activeList;

  const beginEdit = (conv: AiConversationRow) => {
    setEditingId(conv.id);
    setEditingTitle(formatConversationDisplayTitle(conv.title));
  };

  const commitEdit = async (conv: AiConversationRow) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    const finalTitle = isConversationArchived(conv.title) ? `[Archived] ${trimmed}` : trimmed;
    try {
      await onRename(conv.id, finalTitle);
      setEditingId(null);
    } catch {
      // Error toast handled by mutation hook.
    }
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          disabled={isBusy}
          onClick={onCreateNew}
          className="min-h-[44px] flex-1"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New chat</span>
        </Button>
      </div>

      <div className="flex items-center gap-1 rounded-full bg-secondary p-1" role="group" aria-label="Conversation filter">
        <button
          type="button"
          aria-pressed={!showArchived}
          onClick={() => setShowArchived(false)}
          className={cn(
            'min-h-[44px] flex-1 rounded-full px-3 text-caption font-semibold transition-colors',
            !showArchived
              ? 'bg-card text-foreground shadow-card'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          Active ({activeList.length})
        </button>
        <button
          type="button"
          aria-pressed={showArchived}
          onClick={() => setShowArchived(true)}
          className={cn(
            'min-h-[44px] flex-1 rounded-full px-3 text-caption font-semibold transition-colors',
            showArchived
              ? 'bg-card text-foreground shadow-card'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          Archived ({archivedList.length})
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {isLoading ? (
          <CardListSkeleton rows={3} />
        ) : isError ? (
          <ErrorState compact error={error} onRetry={onRetry} />
        ) : visibleList.length === 0 ? (
          <div className="rounded-md bg-secondary/50 px-3.5 py-6 text-center text-meta text-muted-foreground">
            {showArchived
              ? 'No archived conversations.'
              : 'Start a conversation with a quick prompt or your own question.'}
          </div>
        ) : (
          visibleList.map((conv) => {
            const isSelected = conv.id === activeConversationId;
            const archived = isConversationArchived(conv.title);
            const displayTitle = formatConversationDisplayTitle(conv.title);

            if (editingId === conv.id) {
              return (
                <div
                  key={conv.id}
                  className="flex items-center gap-1.5 rounded-md bg-card p-2 shadow-card dark:border dark:border-border"
                >
                  <Input
                    value={editingTitle}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void commitEdit(conv);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    aria-label="Rename conversation"
                    maxLength={120}
                    autoFocus
                    className="h-11 flex-1 px-3 text-[13px]"
                  />
                  <button
                    type="button"
                    aria-label="Save title"
                    onClick={() => void commitEdit(conv)}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel rename"
                    onClick={() => setEditingId(null)}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              );
            }

            return (
              <div
                key={conv.id}
                className={cn(
                  'group flex items-center gap-1 rounded-md p-1 transition-colors',
                  isSelected
                    ? 'bg-accent text-accent-foreground shadow-card'
                    : 'bg-card/60 text-foreground hover:bg-secondary dark:bg-card/40',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(conv.id)}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-sm px-2.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <MessageSquare
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isSelected ? 'text-accent-foreground' : 'text-muted-foreground',
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[13px] font-semibold">{displayTitle}</span>
                </button>

                <div className="flex shrink-0 items-center">
                  <button
                    type="button"
                    aria-label={`Rename "${displayTitle}"`}
                    onClick={() => beginEdit(conv)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={
                      archived ? `Restore "${displayTitle}"` : `Archive "${displayTitle}"`
                    }
                    onClick={() => onToggleArchive(conv.id, conv.title, !archived)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {archived ? (
                      <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete "${displayTitle}"`}
                    onClick={() => setDeleteTarget(conv)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete conversation?"
        description="This permanently removes this assistant chat thread and its tool execution log."
        confirmLabel="Delete chat"
        tone="destructive"
        isLoading={isBusy}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await onDelete(deleteTarget.id);
            setDeleteTarget(null);
          } catch {
            // Error toast handled by mutation hook.
          }
        }}
      />
    </div>
  );
}
