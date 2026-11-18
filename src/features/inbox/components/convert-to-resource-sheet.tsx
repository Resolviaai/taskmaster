import * as React from 'react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  RESOURCE_TYPES,
  RESOURCE_TYPE_META,
  type ResourceType,
} from '@/schemas/enums';
import {
  convertInboxToResourceSchema,
  type ConvertInboxToResourceInput,
} from '@/schemas/inbox.schema';
import type { InboxItemRow, ResourceCategoryRow } from '@/services/inbox.service';

export interface ConvertToResourceSheetProps {
  open: boolean;
  onClose: () => void;
  item: InboxItemRow | null;
  categories: readonly ResourceCategoryRow[];
  isSubmitting: boolean;
  onConvert: (input: ConvertInboxToResourceInput) => Promise<void>;
}

const SELECT_CLASSES =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export function ConvertToResourceSheet({
  open,
  onClose,
  item,
  categories,
  isSubmitting,
  onConvert,
}: ConvertToResourceSheetProps) {
  const [title, setTitle] = React.useState('');
  const [url, setUrl] = React.useState('');
  const [resourceType, setResourceType] = React.useState<ResourceType>('link');
  const [description, setDescription] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [isFavorite, setIsFavorite] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !item) return;
    setTitle(item.title);
    setUrl(item.source_url ?? '');
    setResourceType(item.source_url ? 'link' : 'note');
    setDescription(item.sender ? `Shared by ${item.sender}` : '');
    setNotes(item.content ?? '');
    setCategoryId('');
    setIsFavorite(false);
    setErrorMsg(null);
  }, [open, item]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setErrorMsg(null);

    const payload: ConvertInboxToResourceInput = {
      inbox_item_id: item.id,
      title,
      url,
      resource_type: resourceType,
      description,
      notes,
      category_id: categoryId || null,
      is_favorite: isFavorite,
    };

    const parsed = convertInboxToResourceSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please review the resource fields.');
      return;
    }

    try {
      await onConvert(payload);
      onClose();
    } catch {
      // Toast surfaced by hook
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Convert to Saved Resource"
      description="Saves this reference into Resources, records provenance, and marks the inbox item completed."
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="convert-to-resource-form"
            variant="primary"
            disabled={isSubmitting || !title.trim()}
          >
            {isSubmitting ? 'Saving…' : 'Save Resource'}
          </Button>
        </div>
      }
    >
      <form
        id="convert-to-resource-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4"
      >
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {errorMsg}
          </div>
        ) : null}

        <div>
          <label htmlFor="conv-res-title" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Resource title
          </label>
          <Input
            id="conv-res-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
          />
        </div>

        <div>
          <label htmlFor="conv-res-url" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            URL (optional, http:// or https://)
          </label>
          <Input
            id="conv-res-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="conv-res-type" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Type
            </label>
            <select
              id="conv-res-type"
              value={resourceType}
              onChange={(e) => setResourceType(e.target.value as ResourceType)}
              className={SELECT_CLASSES}
            >
              {RESOURCE_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {RESOURCE_TYPE_META[rt].label}
                </option>
              ))}
            </select>
          </div>

          {categories.length > 0 ? (
            <div>
              <label htmlFor="conv-res-cat" className="mb-1.5 block text-[13px] font-semibold text-foreground">
                Category (optional)
              </label>
              <select
                id="conv-res-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={SELECT_CLASSES}
              >
                <option value="">No category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        <div>
          <label htmlFor="conv-res-desc" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Short description (optional)
          </label>
          <Input
            id="conv-res-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
          />
        </div>

        <div>
          <label htmlFor="conv-res-notes" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Notes
          </label>
          <textarea
            id="conv-res-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-sm border border-input bg-card px-3.5 py-2.5 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-sm border border-border bg-secondary/50 px-3.5 py-2">
          <input
            type="checkbox"
            checked={isFavorite}
            onChange={(e) => setIsFavorite(e.target.checked)}
            className="h-5 w-5 rounded border-input accent-green-700"
          />
          <span className="text-[14px] font-semibold text-foreground">
            Mark as favorite resource
          </span>
        </label>
      </form>
    </ModalSheet>
  );
}
