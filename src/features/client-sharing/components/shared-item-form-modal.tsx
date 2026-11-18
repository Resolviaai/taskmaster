import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  SHARED_INFORMATION_TYPES,
  createSharedItemSchema,
  type CreateSharedItemInput,
  type CreateSharedItemPayload,
} from '@/schemas/client-sharing.schema';
import {
  CLIENT_SHARED_ITEM_STATUSES,
  CLIENT_SHARED_ITEM_STATUS_META,
  type ClientSharedItemStatus,
} from '@/schemas/enums';
import type {
  SharedItemWithContext,
  SharingClientOption,
} from '@/services/client-sharing.service';

export interface SharedItemFormModalProps {
  open: boolean;
  onClose: () => void;
  clients: readonly SharingClientOption[];
  item?: SharedItemWithContext | null;
  defaultClientId?: string;
  onSubmit: (values: CreateSharedItemPayload) => Promise<void>;
  isSubmitting?: boolean;
}

const SELECT_CLASSES =
  'flex h-12 w-full rounded-sm border border-input bg-card px-4 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

const TEXTAREA_CLASSES =
  'flex min-h-[96px] w-full rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

function buildDefaults(
  item: SharedItemWithContext | null | undefined,
  defaultClientId?: string,
): CreateSharedItemInput {
  if (!item) {
    return {
      client_id: defaultClientId ?? '',
      title: '',
      description: '',
      information_type: 'Deliverable',
      current_version: 'v1.0',
      status: 'pending',
    };
  }
  return {
    client_id: item.client_id,
    title: item.title,
    description: item.description ?? '',
    information_type: item.information_type ?? '',
    current_version: item.current_version ?? '',
    status: (CLIENT_SHARED_ITEM_STATUSES.includes(item.status as ClientSharedItemStatus)
      ? item.status
      : 'pending') as ClientSharedItemStatus,
  };
}

/**
 * Create / Edit `client_shared_items` ModalSheet.
 */
export function SharedItemFormModal({
  open,
  onClose,
  clients,
  item,
  defaultClientId,
  onSubmit,
  isSubmitting = false,
}: SharedItemFormModalProps) {
  const isEditing = Boolean(item);
  const formId = React.useId();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateSharedItemInput>({
    resolver: zodResolver(createSharedItemSchema),
    defaultValues: buildDefaults(item, defaultClientId),
  });

  React.useEffect(() => {
    if (open) {
      reset(buildDefaults(item, defaultClientId));
    }
  }, [open, item, defaultClientId, reset]);

  const handleFormSubmit = handleSubmit(async (data) => {
    await onSubmit(createSharedItemSchema.parse(data));
  });

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      size="lg"
      title={isEditing ? 'Edit shared item' : 'Track client item'}
      description={
        isEditing
          ? 'Update item metadata, version, or lifecycle status.'
          : 'Register a deliverable, sample, proposal, or brief promised to a client.'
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
            disabled={isSubmitting || clients.length === 0}
            className="min-h-[44px]"
          >
            {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Create item'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleFormSubmit} className="space-y-4" noValidate>
        {clients.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm bg-amber-100/80 p-3 text-meta text-foreground dark:bg-amber-600/15">
            <span>Add a client in CRM first before tracking shared items.</span>
            <Link
              to="/clients"
              onClick={onClose}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-card px-4 text-[13px] font-semibold text-foreground shadow-card transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Go to Clients
            </Link>
          </div>
        ) : null}

        <div>
          <label htmlFor={`${formId}-client`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Client <span className="text-red-600">*</span>
          </label>
          <select
            id={`${formId}-client`}
            className={SELECT_CLASSES}
            disabled={clients.length === 0}
            aria-invalid={Boolean(errors.client_id)}
            {...register('client_id')}
          >
            <option value="">
              {clients.length === 0 ? 'Add a client in CRM first' : 'Select a client…'}
            </option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.company_name ? ` — ${c.company_name}` : ''}
              </option>
            ))}
          </select>
          {errors.client_id ? (
            <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
              {errors.client_id.message}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor={`${formId}-title`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Item title <span className="text-red-600">*</span>
          </label>
          <Input
            id={`${formId}-title`}
            placeholder="e.g. Crypto sample cut, Q4 pricing deck"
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor={`${formId}-type`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Information type
            </label>
            <select id={`${formId}-type`} className={SELECT_CLASSES} {...register('information_type')}>
              <option value="">Select type…</option>
              {SHARED_INFORMATION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${formId}-version`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Current version
            </label>
            <Input
              id={`${formId}-version`}
              placeholder="e.g. v1.0"
              {...register('current_version')}
            />
          </div>

          <div>
            <label htmlFor={`${formId}-status`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Status
            </label>
            <select id={`${formId}-status`} className={SELECT_CLASSES} {...register('status')}>
              {CLIENT_SHARED_ITEM_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {CLIENT_SHARED_ITEM_STATUS_META[status].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor={`${formId}-desc`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Description / scope notes
          </label>
          <textarea
            id={`${formId}-desc`}
            placeholder="What is included, specific promises, or delivery constraints…"
            className={TEXTAREA_CLASSES}
            {...register('description')}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
