import * as React from 'react';
import { Folder, Plus, Tag, Trash2 } from 'lucide-react';

import { ConfirmDialog, ModalSheet, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  createKnowledgeCategorySchema,
  createKnowledgeTagSchema,
} from '@/schemas/knowledge.schema';
import type { KnowledgeCategoryRow, KnowledgeTagRow } from '@/services/knowledge.service';
import {
  useCreateKnowledgeCategory,
  useCreateKnowledgeTag,
  useDeleteKnowledgeCategory,
  useDeleteKnowledgeTag,
} from '../hooks/use-knowledge';

export interface TaxonomyManagerModalProps {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  organizationName?: string;
  categories: readonly KnowledgeCategoryRow[];
  tags: readonly KnowledgeTagRow[];
}

export function TaxonomyManagerModal({
  open,
  onClose,
  organizationId,
  organizationName,
  categories,
  tags,
}: TaxonomyManagerModalProps) {
  const toast = useToast();
  const [catName, setCatName] = React.useState('');
  const [tagName, setTagName] = React.useState('');
  const [deletingCat, setDeletingCat] = React.useState<KnowledgeCategoryRow | null>(null);
  const [deletingTag, setDeletingTag] = React.useState<KnowledgeTagRow | null>(null);

  const createCatMutation = useCreateKnowledgeCategory(organizationId);
  const deleteCatMutation = useDeleteKnowledgeCategory(organizationId);
  const createTagMutation = useCreateKnowledgeTag(organizationId);
  const deleteTagMutation = useDeleteKnowledgeTag(organizationId);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createKnowledgeCategorySchema.safeParse({ name: catName });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Invalid category name.');
      return;
    }
    try {
      await createCatMutation.mutateAsync({ name: parsed.data.name });
      setCatName('');
      toast.success(`Added category "${parsed.data.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create category.');
    }
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createKnowledgeTagSchema.safeParse({ name: tagName });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Invalid tag name.');
      return;
    }
    try {
      await createTagMutation.mutateAsync({ name: parsed.data.name });
      setTagName('');
      toast.success(`Added tag "#${parsed.data.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create tag.');
    }
  };

  return (
    <>
      <ModalSheet
        open={open}
        onClose={onClose}
        title="Categories & tags"
        description={`Organize ${organizationName ?? 'workspace'} SOPs and internal guides cleanly.`}
        size="lg"
        footer={
          <div className="flex justify-end">
            <Button variant="primary" onClick={onClose} className="min-h-[44px]">
              Done
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          {/* Categories */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
              <Folder className="h-4 w-4 text-green-700 dark:text-green-300" aria-hidden="true" />
              <span>Categories ({categories.length})</span>
            </h3>

            <form onSubmit={(e) => void handleAddCategory(e)} className="flex gap-2">
              <Input
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="New category (e.g., Video QA, Sales)"
                aria-label="New category name"
              />
              <Button
                type="submit"
                variant="tinted"
                disabled={createCatMutation.isPending || catName.trim().length === 0}
                className="min-h-[44px] shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add</span>
              </Button>
            </form>

            {categories.length === 0 ? (
              <p className="text-caption text-faint">No categories created yet.</p>
            ) : (
              <ul className="space-y-2">
                {categories.map((cat) => (
                  <li
                    key={cat.id}
                    className="flex items-center justify-between gap-2 rounded-sm bg-secondary px-3.5 py-2"
                  >
                    <span className="text-body font-medium text-foreground">{cat.name}</span>
                    <button
                      type="button"
                      onClick={() => setDeletingCat(cat)}
                      aria-label={`Delete category ${cat.name}`}
                      className="inline-flex h-11 w-11 -mr-1.5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Tags */}
          <section className="space-y-3 border-t border-border pt-5">
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
              <Tag className="h-4 w-4 text-teal-600 dark:text-pill-info-text" aria-hidden="true" />
              <span>Tags ({tags.length})</span>
            </h3>

            <form onSubmit={(e) => void handleAddTag(e)} className="flex gap-2">
              <Input
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                placeholder="New tag (e.g., onboarding, checklist)"
                aria-label="New tag name"
              />
              <Button
                type="submit"
                variant="tinted"
                disabled={createTagMutation.isPending || tagName.trim().length === 0}
                className="min-h-[44px] shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add</span>
              </Button>
            </form>

            {tags.length === 0 ? (
              <p className="text-caption text-faint">No tags created yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-secondary pl-3.5 pr-1 text-[13px] font-semibold text-foreground"
                  >
                    <span>#{tag.name}</span>
                    <button
                      type="button"
                      onClick={() => setDeletingTag(tag)}
                      aria-label={`Delete tag ${tag.name}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-pill-danger hover:text-pill-danger-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deletingCat)}
        onClose={() => setDeletingCat(null)}
        onConfirm={async () => {
          if (!deletingCat) return;
          try {
            await deleteCatMutation.mutateAsync(deletingCat.id);
            toast.success(`Deleted category "${deletingCat.name}"`);
            setDeletingCat(null);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Unable to delete category.');
          }
        }}
        title="Delete category?"
        description={
          deletingCat
            ? `Documents in "${deletingCat.name}" will remain intact and move to Uncategorized.`
            : undefined
        }
        confirmLabel="Delete category"
        tone="destructive"
        isLoading={deleteCatMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(deletingTag)}
        onClose={() => setDeletingTag(null)}
        onConfirm={async () => {
          if (!deletingTag) return;
          try {
            await deleteTagMutation.mutateAsync(deletingTag.id);
            toast.success(`Deleted tag "#${deletingTag.name}"`);
            setDeletingTag(null);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Unable to delete tag.');
          }
        }}
        title="Delete tag?"
        description={
          deletingTag
            ? `"#${deletingTag.name}" will be detached from all SOP documents.`
            : undefined
        }
        confirmLabel="Delete tag"
        tone="destructive"
        isLoading={deleteTagMutation.isPending}
      />
    </>
  );
}
