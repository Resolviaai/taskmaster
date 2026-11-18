import * as React from 'react';
import {
  Archive,
  ArchiveRestore,
  Brain,
  Check,
  Pencil,
  Plus,
  X,
} from 'lucide-react';

import {
  CardListSkeleton,
  EmptyState,
  ErrorState,
  FilterChips,
  ModalSheet,
  StatusBadge,
  type FilterChipOption,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Input } from '@/components/ui/input';
import {
  AI_MEMORY_TYPE_LABELS,
  createMemoryItemSchema,
  type AiMemoryType,
  type CreateMemoryItemInput,
  type UpdateMemoryItemInput,
} from '@/schemas/assistant.schema';
import type { AiMemoryItemRow } from '@/services/assistant.service';

export interface WorkspaceMemoryPanelProps {
  items: readonly AiMemoryItemRow[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isMutating: boolean;
  onRetry: () => void;
  onCreate: (input: CreateMemoryItemInput) => Promise<void>;
  onUpdate: (memoryId: string, patch: UpdateMemoryItemInput) => Promise<void>;
  onToggleActive: (memoryId: string, activate: boolean, restoreType?: AiMemoryType) => void;
}

const ACTIVE_MEMORY_TYPES: readonly AiMemoryType[] = [
  'general',
  'client',
  'process',
  'finance',
  'preference',
];

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[104px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

type MemoryFilter = 'active' | 'inactive';

/**
 * Approved Workspace Memory tab (`ai_memory_items`):
 * Founders curate operational facts/preferences the assistant keeps in mind.
 * Supports add, inline edit, and deactivate/reactivate (`memory_type = 'archived'`).
 */
export function WorkspaceMemoryPanel({
  items,
  isLoading,
  isError,
  error,
  isMutating,
  onRetry,
  onCreate,
  onUpdate,
  onToggleActive,
}: WorkspaceMemoryPanelProps) {
  const idPrefix = React.useId();
  const contentInputId = `${idPrefix}-content`;
  const categorySelectId = `${idPrefix}-category`;
  const sourceInputId = `${idPrefix}-source`;

  const [filter, setFilter] = React.useState<MemoryFilter>('active');
  const [addModalOpen, setAddModalOpen] = React.useState(false);
  const [newContent, setNewContent] = React.useState('');
  const [newType, setNewType] = React.useState<AiMemoryType>('general');
  const [newSource, setNewSource] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editContent, setEditContent] = React.useState('');
  const [editType, setEditType] = React.useState<AiMemoryType>('general');

  const activeItems = React.useMemo(
    () => items.filter((item) => item.memory_type !== 'archived'),
    [items],
  );
  const inactiveItems = React.useMemo(
    () => items.filter((item) => item.memory_type === 'archived'),
    [items],
  );
  const visibleItems = filter === 'active' ? activeItems : inactiveItems;

  const chipOptions: FilterChipOption<MemoryFilter>[] = [
    { value: 'active', label: 'Active facts', count: activeItems.length },
    { value: 'inactive', label: 'Deactivated', count: inactiveItems.length },
  ];

  const handleCreateSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const candidate: CreateMemoryItemInput = {
      content: newContent,
      memory_type: newType,
      source: newSource.trim() || null,
    };
    const parsed = createMemoryItemSchema.safeParse(candidate);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please enter a valid memory item.');
      return;
    }
    setFormError(null);
    try {
      await onCreate(candidate);
      setNewContent('');
      setNewType('general');
      setNewSource('');
      setAddModalOpen(false);
    } catch {
      // Error toast handled by mutation hook.
    }
  };

  const beginEdit = (item: AiMemoryItemRow) => {
    setEditingId(item.id);
    setEditContent(item.content);
    const currentType = (item.memory_type as AiMemoryType | null) ?? 'general';
    setEditType(currentType === 'archived' ? 'general' : currentType);
  };

  const saveEdit = async (memoryId: string) => {
    if (editContent.trim().length < 3) return;
    try {
      await onUpdate(memoryId, {
        content: editContent.trim(),
        memory_type: editType,
      });
      setEditingId(null);
    } catch {
      // Error toast handled by mutation hook.
    }
  };

  if (isLoading) {
    return <CardListSkeleton rows={4} />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Unable to load workspace memory"
        error={error}
        onRetry={onRetry}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips
          options={chipOptions}
          value={filter}
          onChange={setFilter}
          ariaLabel="Filter workspace memory"
        />

        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setFormError(null);
            setAddModalOpen(true);
          }}
          className="min-h-[44px]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add memory fact</span>
        </Button>
      </div>

      {visibleItems.length === 0 ? (
        <EmptyState
          icon={Brain}
          iconTint="green"
          title={
            filter === 'active' ? 'No approved workspace memory yet' : 'No deactivated memory items'
          }
          description={
            filter === 'active'
              ? 'Save recurring rules, client preferences, or operating principles that the assistant should factor into briefings. Never store passwords or Vault secrets here.'
              : 'Deactivated workspace memory items appear here and can be restored anytime.'
          }
          actionLabel={filter === 'active' ? 'Add memory fact' : undefined}
          onAction={filter === 'active' ? () => setAddModalOpen(true) : undefined}
        />
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const isArchived = item.memory_type === 'archived';
            const typeKey = (item.memory_type as AiMemoryType | null) ?? 'general';
            const typeLabel = AI_MEMORY_TYPE_LABELS[typeKey] ?? 'General';

            if (editingId === item.id) {
              return (
                <Card key={item.id} className="space-y-3 dark:border dark:border-border">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    maxLength={1000}
                    className={TEXTAREA_CLASS}
                    aria-label="Edit workspace memory fact"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as AiMemoryType)}
                      className="h-11 rounded-sm border border-input bg-card px-3 text-[13px] text-foreground"
                      aria-label="Memory category"
                    >
                      {ACTIVE_MEMORY_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {AI_MEMORY_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditingId(null)}
                        className="min-h-[44px]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Cancel</span>
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={isMutating || editContent.trim().length < 3}
                        onClick={() => void saveEdit(item.id)}
                        className="min-h-[44px]"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Save</span>
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            }

            return (
              <Card
                key={item.id}
                className="flex flex-col gap-3 dark:border dark:border-border"
              >
                <div className="flex items-start gap-3">
                  <IconTile tint={isArchived ? 'neutral' : 'green'} size="sm">
                    <Brain className="h-4 w-4" aria-hidden="true" />
                  </IconTile>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        tone={isArchived ? 'muted' : 'info'}
                        label={typeLabel}
                      />
                      {item.source ? (
                        <span className="text-caption text-faint">Source: {item.source}</span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-body leading-relaxed text-foreground">
                      {item.content}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-2.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => beginEdit(item)}
                    className="min-h-[44px]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => onToggleActive(item.id, isArchived, 'general')}
                    className="min-h-[44px]"
                  >
                    {isArchived ? (
                      <>
                        <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                        <span>Reactivate</span>
                      </>
                    ) : (
                      <>
                        <Archive className="h-4 w-4" aria-hidden="true" />
                        <span>Deactivate</span>
                      </>
                    )}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ModalSheet
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add workspace memory fact"
        description="Approved context the AI Assistant keeps in mind across briefings. Never add passwords or Vault credentials."
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setAddModalOpen(false)}
              className="min-h-[44px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-ai-memory-form"
              variant="primary"
              disabled={isMutating}
              className="min-h-[44px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{isMutating ? 'Saving…' : 'Save memory'}</span>
            </Button>
          </div>
        }
      >
        <form id="add-ai-memory-form" onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label
              htmlFor={contentInputId}
              className="mb-1.5 block text-[13px] font-semibold text-foreground"
            >
              Workspace fact or operating rule
            </label>
            <textarea
              id={contentInputId}
              value={newContent}
              onChange={(e) => {
                setNewContent(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g. BlockEdge prefers sample cuts delivered in 16:9 and 9:16 before Friday 6 PM IST."
              maxLength={1000}
              autoFocus
              className={TEXTAREA_CLASS}
            />
            {formError ? (
              <p role="alert" className="mt-1 text-caption text-pill-danger-text">
                {formError}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={categorySelectId}
                className="mb-1.5 block text-[13px] font-semibold text-foreground"
              >
                Category
              </label>
              <select
                id={categorySelectId}
                value={newType}
                onChange={(e) => setNewType(e.target.value as AiMemoryType)}
                className={SELECT_CLASS}
              >
                {ACTIVE_MEMORY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {AI_MEMORY_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={sourceInputId}
                className="mb-1.5 block text-[13px] font-semibold text-foreground"
              >
                Source <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Input
                id={sourceInputId}
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                placeholder="e.g. Founder agreement"
                maxLength={120}
              />
            </div>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
