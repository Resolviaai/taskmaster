import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Lock } from 'lucide-react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  createClientSchema,
  type CreateClientInput,
  type CreateClientPayload,
} from '@/schemas/clients.schema';
import { CLIENT_STATUSES, CLIENT_STATUS_META, type ClientStatus } from '@/schemas/enums';
import type { ClientRow } from '@/services/clients.service';

export interface ClientFormModalProps {
  open: boolean;
  onClose: () => void;
  /** When provided, modal operates in Edit mode; otherwise Add Client mode. */
  client?: ClientRow | null;
  onSubmit: (values: CreateClientPayload) => Promise<void>;
  isSubmitting?: boolean;
}

const SELECT_CLASSES =
  'flex h-12 w-full rounded-sm border border-input bg-card px-4 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

const TEXTAREA_CLASSES =
  'flex min-h-[96px] w-full rounded-sm border border-input bg-card px-4 py-3 text-body text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

function buildDefaults(client?: ClientRow | null): CreateClientInput {
  if (!client) {
    return {
      name: '',
      company_name: '',
      email: '',
      phone: '',
      status: 'prospect',
      industry: '',
      source: '',
      payment_terms: '',
      country: '',
      timezone: '',
      internal_notes: '',
    };
  }
  return {
    name: client.name,
    company_name: client.company_name ?? '',
    email: client.email ?? '',
    phone: client.phone ?? '',
    status: (CLIENT_STATUSES.includes(client.status as ClientStatus)
      ? client.status
      : 'prospect') as ClientStatus,
    industry: client.industry ?? '',
    source: client.source ?? '',
    payment_terms: client.payment_terms ?? '',
    country: client.country ?? '',
    timezone: client.timezone ?? '',
    internal_notes: client.internal_notes ?? '',
  };
}

/**
 * Add / Edit Client ModalSheet (DESIGN-SYSTEM.md §5 & clients.md §4):
 * Fast capture with `name` required and `status='prospect'` ("Pipeline") default.
 */
export function ClientFormModal({
  open,
  onClose,
  client,
  onSubmit,
  isSubmitting = false,
}: ClientFormModalProps) {
  const isEditing = Boolean(client);
  const formId = React.useId();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateClientInput>({
    resolver: zodResolver(createClientSchema),
    defaultValues: buildDefaults(client),
  });

  React.useEffect(() => {
    if (open) {
      reset(buildDefaults(client));
    }
  }, [open, client, reset]);

  const handleFormSubmit = handleSubmit(async (data) => {
    await onSubmit(createClientSchema.parse(data));
  });

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      size="lg"
      title={isEditing ? 'Edit client' : 'Add client'}
      description={
        isEditing
          ? 'Update relationship details, billing terms, or internal notes.'
          : 'Only client name is required — add more details now or anytime later.'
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
            {isSubmitting ? 'Saving…' : isEditing ? 'Save changes' : 'Add client'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleFormSubmit} className="space-y-4" noValidate>
        {/* Primary identity */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor={`${formId}-name`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Client name <span className="text-red-600">*</span>
            </label>
            <Input
              id={`${formId}-name`}
              placeholder="e.g. BlockEdge"
              autoFocus={!isEditing}
              aria-invalid={Boolean(errors.name)}
              {...register('name')}
            />
            {errors.name ? (
              <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                {errors.name.message}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor={`${formId}-company`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Company name
            </label>
            <Input
              id={`${formId}-company`}
              placeholder="e.g. BlockEdge Media LLC"
              {...register('company_name')}
            />
          </div>

          <div>
            <label htmlFor={`${formId}-status`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Status
            </label>
            <select id={`${formId}-status`} className={SELECT_CLASSES} {...register('status')}>
              {CLIENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {CLIENT_STATUS_META[status].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Contact details */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${formId}-email`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Email
            </label>
            <Input
              id={`${formId}-email`}
              type="email"
              placeholder="founder@client.com"
              aria-invalid={Boolean(errors.email)}
              {...register('email')}
            />
            {errors.email ? (
              <p className="mt-1 text-[12px] font-medium text-red-600 dark:text-pill-danger-text">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor={`${formId}-phone`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Phone
            </label>
            <Input
              id={`${formId}-phone`}
              type="tel"
              placeholder="+1 415 555 0199"
              {...register('phone')}
            />
          </div>
        </div>

        {/* Classification & commercial terms */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${formId}-industry`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Industry
            </label>
            <Input
              id={`${formId}-industry`}
              placeholder="e.g. Crypto, Finance, SaaS"
              {...register('industry')}
            />
          </div>

          <div>
            <label htmlFor={`${formId}-source`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Acquisition source
            </label>
            <Input
              id={`${formId}-source`}
              placeholder="e.g. YouTube, Referral, Cold outreach"
              {...register('source')}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor={`${formId}-terms`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Payment terms
            </label>
            <Input
              id={`${formId}-terms`}
              placeholder="e.g. Net 15, 50% upfront / 50% on delivery"
              {...register('payment_terms')}
            />
          </div>
        </div>

        {/* Geography */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${formId}-country`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Country
            </label>
            <Input
              id={`${formId}-country`}
              placeholder="e.g. United States, India"
              {...register('country')}
            />
          </div>

          <div>
            <label htmlFor={`${formId}-timezone`} className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Timezone
            </label>
            <Input
              id={`${formId}-timezone`}
              placeholder="e.g. America/New_York, Asia/Kolkata"
              {...register('timezone')}
            />
          </div>
        </div>

        {/* Internal founder notes */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor={`${formId}-notes`} className="text-[13px] font-semibold text-foreground">
              Internal notes
            </label>
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Internal · Founders only
            </span>
          </div>
          <textarea
            id={`${formId}-notes`}
            placeholder="Delivery preferences, communication nuances, pricing context…"
            className={TEXTAREA_CLASSES}
            {...register('internal_notes')}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
