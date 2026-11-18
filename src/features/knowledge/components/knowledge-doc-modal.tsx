import * as React from 'react';
import { Check, Eye, Pencil } from 'lucide-react';

import { ModalSheet, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { KNOWLEDGE_DOCUMENT_STATUS_META } from '@/schemas/enums';
import {
  KNOWLEDGE_DOCUMENT_STATUSES,
  createKnowledgeDocumentSchema,
  type CreateKnowledgeDocumentInput,
  type KnowledgeDocumentStatus,
} from '@/schemas/knowledge.schema';
import type {
  KnowledgeCategoryRow,
  KnowledgeDocumentRow,
  KnowledgeTagRow,
} from '@/services/knowledge.service';
import { SafeMarkdown } from '../utils/safe-markdown';

export interface KnowledgeDocModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialDoc?: KnowledgeDocumentRow | null;
  initialTagIds?: string[];
  categories: readonly KnowledgeCategoryRow[];
  tags: readonly KnowledgeTagRow[];
  isSubmitting: boolean;
  onSubmit: (values: CreateKnowledgeDocumentInput) => Promise<void>;
}

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export function KnowledgeDocModal({
  open,
  onClose,
  mode,
  initialDoc,
  initialTagIds,
  categories,
  tags,
  isSubmitting,
  onSubmit,
}: KnowledgeDocModalProps) {
  const toast = useToast();
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [status, setStatus] = React.useState<KnowledgeDocumentStatus>('draft');
  const [selectedTagIds, setSelectedTagIds] = React.useState<string[]>([]);
  const [content, setContent] = React.useState('');
  const [editorMode, setEditorMode] = React.useState<'write' | 'preview'>('write');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const formId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialDoc) {
      setTitle(initialDoc.title);
      setDescription(initialDoc.description ?? '');
      setCategoryId(initialDoc.category_id ?? '');
      setStatus((initialDoc.status as KnowledgeDocumentStatus) ?? 'draft');
      setSelectedTagIds(initialTagIds ?? []);
      setContent(initialDoc.content ?? '');
    } else {
      setTitle('');
      setDescription('');
      setCategoryId('');
      setStatus('draft');
      setSelectedTagIds([]);
      setContent('');
    }
    setEditorMode('write');
    setErrorMsg(null);
  }, [open, mode, initialDoc, initialTagIds]);

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);

    const payload: CreateKnowledgeDocumentInput = {
      title,
      description: description || null,
      category_id: categoryId || null,
      status,
      tag_ids: selectedTagIds,
      content,
    };

    const parsed = createKnowledgeDocumentSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please review the form fields.');
      return;
    }

    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      const msg =
        err instanceof AppError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to save SOP document.';
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'New SOP document' : 'Edit SOP document'}
      description={
        mode === 'create'
          ? 'Author in Markdown — saves initial version v1.'
          : 'Saving creates a new revision snapshot in version history.'
      }
      size="xl"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting} className="min-h-[44px]">
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting} className="min-h-[44px]">
            {isSubmitting ? 'Saving…' : mode === 'create' ? 'Create SOP' : 'Save new revision'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-title`} className="block text-[13px] font-semibold text-foreground">
            Title <span className="text-red-600">*</span>
          </label>
          <Input
            id={`${formId}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Video QA & Export Checklist"
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-summary`} className="block text-[13px] font-semibold text-foreground">
            Short summary <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Input
            id={`${formId}-summary`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="One-line summary shown in the Knowledge directory…"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-cat`} className="block text-[13px] font-semibold text-foreground">
              Category
            </label>
            <select
              id={`${formId}-cat`}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">Uncategorized</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${formId}-status`} className="block text-[13px] font-semibold text-foreground">
              Status
            </label>
            <select
              id={`${formId}-status`}
              value={status}
              onChange={(e) => setStatus(e.target.value as KnowledgeDocumentStatus)}
              className={SELECT_CLASS}
            >
              {KNOWLEDGE_DOCUMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {KNOWLEDGE_DOCUMENT_STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Tags Multi-Select */}
        {tags.length > 0 ? (
          <div className="space-y-2">
            <span className="block text-[13px] font-semibold text-foreground">Tags</span>
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => {
                const selected = selectedTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleTag(tag.id)}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selected
                        ? 'border-green-500 bg-accent text-accent-foreground'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span>#{tag.name}</span>
                    {selected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Markdown Write / Preview Editor */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${formId}-content`} className="text-[13px] font-semibold text-foreground">
              Content (Markdown)
            </label>
            <div role="group" aria-label="Editor view mode" className="inline-flex rounded-full bg-secondary p-0.5">
              <button
                type="button"
                aria-pressed={editorMode === 'write'}
                onClick={() => setEditorMode('write')}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-caption font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  editorMode === 'write'
                    ? 'bg-card text-foreground shadow-card'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Write</span>
              </button>
              <button
                type="button"
                aria-pressed={editorMode === 'preview'}
                onClick={() => setEditorMode('preview')}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-caption font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  editorMode === 'preview'
                    ? 'bg-card text-foreground shadow-card'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Preview</span>
              </button>
            </div>
          </div>

          {editorMode === 'write' ? (
            <textarea
              id={`${formId}-content`}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={'# Step-by-step SOP\n\n- Check audio levels (-14 LUFS)\n- Export 1080p H.264 MP4\n- Upload to client Drive folder'}
              className="min-h-[220px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 font-mono text-[13px] leading-relaxed text-foreground placeholder:font-sans placeholder:text-faint transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            />
          ) : (
            <div className="min-h-[220px] rounded-sm border border-border bg-background/70 p-4">
              <SafeMarkdown content={content} />
            </div>
          )}
        </div>
      </form>
    </ModalSheet>
  );
}
