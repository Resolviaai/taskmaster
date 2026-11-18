import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Check, Folder, Plus, Star } from 'lucide-react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  createResourceSchema,
  type CreateResourceInput,
  type CreateResourcePayload,
} from '@/schemas/resources.schema';
import {
  RESOURCE_TYPES,
  RESOURCE_TYPE_META,
  type ResourceType,
} from '@/schemas/enums';
import type {
  ResourceCategoryWithCount,
  ResourceCollectionWithCount,
  ResourceWithRelations,
} from '@/services/resources.service';

export interface ResourceFormModalProps {
  open: boolean;
  onClose: () => void;
  resource?: ResourceWithRelations | null;
  categories: readonly ResourceCategoryWithCount[];
  collections: readonly ResourceCollectionWithCount[];
  onSubmit: (values: CreateResourcePayload) => Promise<void>;
  onQuickCreateCategory: (name: string) => Promise<string | null>;
  isSubmitting?: boolean;
}

const SELECT_CLASSES =
  'flex h-12 w-full rounded-sm border border-input bg-card px-4 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASSES =
  'flex min-h-[84px] w-full rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

function buildDefaults(resource?: ResourceWithRelations | null): CreateResourceInput {
  if (!resource) {
    return {
      title: '',
      url: '',
      description: '',
      resource_type: 'link',
      notes: '',
      is_favorite: false,
      category_ids: [],
      collection_ids: [],
    };
  }
  return {
    title: resource.title,
    url: resource.url ?? '',
    description: resource.description ?? '',
    resource_type: (RESOURCE_TYPES.includes(resource.resource_type as ResourceType)
      ? resource.resource_type
      : 'link') as ResourceType,
    notes: resource.notes ?? '',
    is_favorite: Boolean(resource.is_favorite),
    category_ids: resource.categoryIds,
    collection_ids: resource.collectionIds,
  };
}

/**
 * Add / Edit Resource ModalSheet with strict http/https URL validation,
 * category/collection multi-select chips, and quick inline category creation.
 */
export function ResourceFormModal({
  open,
  onClose,
  resource,
  categories,
  collections,
  onSubmit,
  onQuickCreateCategory,
  isSubmitting = false,
}: ResourceFormModalProps) {
  const isEditing = Boolean(resource);
  const formId = React.useId();

  const [newCategoryName, setNewCategoryName] = React.useState('');
  const [addingCategory, setAddingCategory] = React.useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CreateResourceInput>({
    resolver: zodResolver(createResourceSchema),
    defaultValues: buildDefaults(resource),
  });

  const selectedCategoryIds = watch('category_ids') ?? [];
  const selectedCollectionIds = watch('collection_ids') ?? [];
  const isFavorite = watch('is_favorite') ?? false;

  React.useEffect(() => {
    if (open) {
      reset(buildDefaults(resource));
      setNewCategoryName('');
    }
  }, [open, resource, reset]);

  const toggleId = (field: 'category_ids' | 'collection_ids', id: string) => {
    const current = field === 'category_ids' ? selectedCategoryIds : selectedCollectionIds;
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];
    setValue(field, next, { shouldDirty: true });
  };

  const handleQuickAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setAddingCategory(true);
    try {
      const createdId = await onQuickCreateCategory(trimmed);
      if (createdId && !selectedCategoryIds.includes(createdId)) {
        setValue('category_ids', [...selectedCategoryIds, createdId], { shouldDirty: true });
      }
      setNewCategoryName('');
    } finally {
      setAddingCategory(false);
    }
  };

  const handleFormSubmit = handleSubmit(async (data) => {
    await onSubmit(createResourceSchema.parse(data));
  });

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      size="lg"
      title={isEditing ? 'Edit resource' : 'Save link or resource'}
      description={
        isEditing
          ? 'Update details, categories, or collections for this resource.'
          : 'Save a reference link, template, video, or tool for both founders.'
      }
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={isSubmitting}
            className="min-h-[44px]"
          >
            {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Save resource'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleFormSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor={`${formId}-title`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Title <span className="text-red-600">*</span>
          </label>
          <Input
            id={`${formId}-title`}
            placeholder="e.g. Q4 Video Editing Inspiration Board"
            autoFocus={!isEditing}
            aria-invalid={Boolean(errors.title)}
            {...register('title')}
          />
          {errors.title ? (
            <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
              {errors.title.message}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
          <div>
            <label htmlFor={`${formId}-url`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              URL (http:// or https://)
            </label>
            <Input
              id={`${formId}-url`}
              type="url"
              placeholder="https://example.com/brief"
              aria-invalid={Boolean(errors.url)}
              {...register('url')}
            />
            {errors.url ? (
              <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                {errors.url.message}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor={`${formId}-type`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Type
            </label>
            <select id={`${formId}-type`} className={SELECT_CLASSES} {...register('resource_type')}>
              {RESOURCE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {RESOURCE_TYPE_META[type].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor={`${formId}-desc`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Description
          </label>
          <textarea
            id={`${formId}-desc`}
            placeholder="Short summary of what this resource is useful for…"
            className={TEXTAREA_CLASSES}
            {...register('description')}
          />
        </div>

        <div>
          <label htmlFor={`${formId}-notes`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Founder notes
          </label>
          <textarea
            id={`${formId}-notes`}
            placeholder="Key timestamps, credentials pointer, or how we use it…"
            className={TEXTAREA_CLASSES}
            {...register('notes')}
          />
        </div>

        {/* Categories selector + quick create */}
        <div className="space-y-2">
          <span className="block text-[13px] font-semibold text-foreground">Categories</span>
          {categories.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const selected = selectedCategoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleId('category_ids', cat.id)}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selected
                        ? 'bg-lime-300 text-green-900 dark:bg-lime-300/20 dark:text-lime-300'
                        : 'bg-secondary text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {selected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-[12px] text-muted-foreground">No categories yet — create one below.</p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Input
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name (e.g. Production)"
              aria-label="New category name"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleQuickAddCategory();
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={addingCategory || newCategoryName.trim().length === 0}
              onClick={() => void handleQuickAddCategory()}
              className="min-h-[48px] shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </Button>
          </div>
        </div>

        {/* Collections selector */}
        {collections.length > 0 ? (
          <div className="space-y-2">
            <span className="block text-[13px] font-semibold text-foreground">Collections</span>
            <div className="flex flex-wrap gap-2">
              {collections.map((col) => {
                const selected = selectedCollectionIds.includes(col.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleId('collection_ids', col.id)}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selected
                        ? 'bg-accent text-accent-foreground ring-1 ring-green-500'
                        : 'bg-secondary text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Folder className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{col.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Favorite toggle */}
        <button
          type="button"
          aria-pressed={isFavorite}
          onClick={() => setValue('is_favorite', !isFavorite, { shouldDirty: true })}
          className={cn(
            'flex min-h-[48px] w-full items-center justify-between rounded-sm border px-4 py-2.5 text-left transition-colors',
            isFavorite
              ? 'border-amber-600/40 bg-pill-warn/60 text-foreground dark:bg-pill-warn'
              : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
          )}
        >
          <span className="inline-flex items-center gap-2 text-[14px] font-semibold">
            <Star
              className={cn(
                'h-4 w-4',
                isFavorite && 'fill-amber-600 text-amber-600 dark:fill-pill-warn-text dark:text-pill-warn-text',
              )}
              aria-hidden="true"
            />
            Pin to favorites
          </span>
          <span className="text-[12px] font-semibold">
            {isFavorite ? 'Favorited' : 'Off'}
          </span>
        </button>
      </form>
    </ModalSheet>
  );
}
