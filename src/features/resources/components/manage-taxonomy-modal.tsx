import * as React from 'react';
import { FolderPlus, Plus, Tag, Trash2 } from 'lucide-react';

import { ConfirmDialog, ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type {
  ResourceCategoryWithCount,
  ResourceCollectionWithCount,
} from '@/services/resources.service';

export interface ManageTaxonomyModalProps {
  open: boolean;
  onClose: () => void;
  categories: readonly ResourceCategoryWithCount[];
  collections: readonly ResourceCollectionWithCount[];
  onCreateCategory: (name: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onCreateCollection: (name: string, description: string | null) => Promise<void>;
  onDeleteCollection: (id: string) => Promise<void>;
  isMutating?: boolean;
}

/**
 * ModalSheet for creating and removing `resource_categories` and
 * `resource_collections` cleanly in one place.
 */
export function ManageTaxonomyModal({
  open,
  onClose,
  categories,
  collections,
  onCreateCategory,
  onDeleteCategory,
  onCreateCollection,
  onDeleteCollection,
  isMutating = false,
}: ManageTaxonomyModalProps) {
  const [activeTab, setActiveTab] = React.useState<'collections' | 'categories'>('collections');
  const [catName, setCatName] = React.useState('');
  const [colName, setColName] = React.useState('');
  const [colDesc, setColDesc] = React.useState('');
  const [pendingDelete, setPendingDelete] = React.useState<
    { kind: 'category' | 'collection'; id: string; name: string } | null
  >(null);

  const handleAddCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = catName.trim();
    if (!trimmed) return;
    await onCreateCategory(trimmed);
    setCatName('');
  };

  const handleAddCollection = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = colName.trim();
    if (!trimmed) return;
    await onCreateCollection(trimmed, colDesc.trim() ? colDesc.trim() : null);
    setColName('');
    setColDesc('');
  };

  return (
    <>
      <ModalSheet
        open={open}
        onClose={onClose}
        size="lg"
        title="Manage collections & categories"
        description="Organize shared resources into curated collections and reusable tags."
      >
        <div className="space-y-4">
          {/* Segmented switcher */}
          <div className="grid grid-cols-2 gap-2 rounded-full bg-secondary p-1">
            {(['collections', 'categories'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  'min-h-[44px] rounded-full text-[13px] font-semibold transition-colors',
                  activeTab === tab
                    ? 'bg-card text-foreground shadow-card'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab === 'collections'
                  ? `Collections (${collections.length})`
                  : `Categories (${categories.length})`}
              </button>
            ))}
          </div>

          {activeTab === 'collections' ? (
            <div className="space-y-4">
              <form onSubmit={handleAddCollection} className="space-y-2.5 rounded-sm bg-secondary/50 p-3.5">
                <Input
                  value={colName}
                  onChange={(e) => setColName(e.target.value)}
                  placeholder="Collection name (e.g. Q4 Research, Client Onboarding)"
                  aria-label="Collection name"
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={colDesc}
                    onChange={(e) => setColDesc(e.target.value)}
                    placeholder="Optional short description"
                    aria-label="Collection description"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isMutating || colName.trim().length === 0}
                    className="min-h-[48px] shrink-0"
                  >
                    <FolderPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Create</span>
                  </Button>
                </div>
              </form>

              {collections.length === 0 ? (
                <p className="py-4 text-center text-meta text-muted-foreground">
                  No collections yet. Create one above to group related links.
                </p>
              ) : (
                <ul className="space-y-2">
                  {collections.map((col) => (
                    <li
                      key={col.id}
                      className="flex items-center justify-between gap-3 rounded-sm border border-border bg-card px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-foreground">
                          {col.name}
                          <span className="ml-1.5 text-[12px] font-medium tabular-nums text-muted-foreground">
                            ({col.activeResourceCount})
                          </span>
                        </p>
                        {col.description ? (
                          <p className="truncate text-[12px] text-muted-foreground">
                            {col.description}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() =>
                          setPendingDelete({ kind: 'collection', id: col.id, name: col.name })
                        }
                        aria-label={`Delete collection ${col.name}`}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-pill-danger/60 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-pill-danger-text"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleAddCategory} className="flex gap-2 rounded-sm bg-secondary/50 p-3.5">
                <Input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category name (e.g. Production, Finance, Design)"
                  aria-label="Category name"
                />
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isMutating || catName.trim().length === 0}
                  className="min-h-[48px] shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add</span>
                </Button>
              </form>

              {categories.length === 0 ? (
                <p className="py-4 text-center text-meta text-muted-foreground">
                  No categories yet. Add a tag above to classify resources.
                </p>
              ) : (
                <ul className="space-y-2">
                  {categories.map((cat) => (
                    <li
                      key={cat.id}
                      className="flex items-center justify-between gap-3 rounded-sm border border-border bg-card px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Tag className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="truncate text-[14px] font-semibold text-foreground">
                          {cat.name}
                        </span>
                        <span className="text-[12px] font-medium tabular-nums text-muted-foreground">
                          ({cat.activeResourceCount})
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() =>
                          setPendingDelete({ kind: 'category', id: cat.id, name: cat.name })
                        }
                        aria-label={`Delete category ${cat.name}`}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-pill-danger/60 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-pill-danger-text"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        tone="destructive"
        title={
          pendingDelete
            ? `Delete ${pendingDelete.kind} "${pendingDelete.name}"?`
            : 'Delete item?'
        }
        description="Resources themselves will not be deleted — only this grouping label will be removed."
        confirmLabel="Delete"
        isLoading={isMutating}
        onConfirm={async () => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === 'category') {
            await onDeleteCategory(pendingDelete.id);
          } else {
            await onDeleteCollection(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
      />
    </>
  );
}
