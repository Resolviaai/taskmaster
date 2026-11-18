import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSession } from '@/hooks/use-session';
import {
  useCreateClient,
  useUpdateClient,
  type ClientFormValues,
} from '@/hooks/use-client-mutations';
import type { ClientDetailRow } from '@/hooks/use-client-detail';
import {
  CLIENT_STATUSES,
  isClientStatus,
  type ClientStatus,
} from '@/hooks/use-clients-shared';
import { ResponsiveOverlay } from './centered-modal';
import { CLIENT_STATUS_LABELS } from './client-status';

/**
 * Add/Edit client form (clients.md §4 AddClientSheet): only the name is
 * required — everything else optional for fast capture. Status is selectable
 * on CREATE (default `prospect`) but never edited here in EDIT mode — the
 * dedicated status menu on the detail page owns that write (and its history
 * entry). Renders as a bottom sheet < 1024px and a centered modal ≥ 1024px.
 */

const LABEL_CLASS = 'text-[13px] font-semibold leading-[18px] text-foreground';
const ERROR_CLASS = 'text-caption text-pill-danger-text';
const SELECT_CLASS =
  'h-12 w-full rounded-sm border border-input bg-card px-4 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:bg-secondary disabled:text-disabled';

interface FormState {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  status: ClientStatus;
  paymentTerms: string;
  industry: string;
  source: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  companyName: '',
  email: '',
  phone: '',
  status: 'prospect',
  paymentTerms: '',
  industry: '',
  source: '',
};

function stateFromClient(client: ClientDetailRow): FormState {
  return {
    name: client.name,
    companyName: client.company_name ?? '',
    email: client.email ?? '',
    phone: client.phone ?? '',
    status: isClientStatus(client.status) ? client.status : 'prospect',
    paymentTerms: client.payment_terms ?? '',
    industry: client.industry ?? '',
    source: client.source ?? '',
  };
}

interface FormErrors {
  name?: string;
  email?: string;
}

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  if (form.name.trim().length === 0) errors.name = 'Client name is required.';
  const email = form.email.trim();
  if (email.length > 0 && !/^\S+@\S+\.\S+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  return errors;
}

export interface ClientFormSheetProps {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  /** Edit mode prefill (required in edit mode). */
  client?: ClientDetailRow | null;
}

export function ClientFormSheet({ open, onClose, mode, client }: ClientFormSheetProps) {
  const { user, organization } = useSession();
  const organizationId = organization?.id;

  const create = useCreateClient({ organizationId, userId: user?.id, onSuccess: onClose });
  const update = useUpdateClient({
    organizationId,
    userId: user?.id,
    clientId: client?.id,
    onSuccess: onClose,
  });

  const pending = mode === 'create' ? create.isPending : update.isPending;
  const inlineError = mode === 'create' ? create.inlineError : update.inlineError;

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});

  // Reset exactly on the closed → open transition (a detail refetch while
  // the edit sheet is open must NOT wipe in-progress edits).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setForm(mode === 'edit' && client ? stateFromClient(client) : EMPTY_FORM);
      setErrors({});
      create.dismissInlineError();
      update.dismissInlineError();
    }
    wasOpen.current = open;
  }, [open, mode, client, create.dismissInlineError, update.dismissInlineError]);

  const setField = (field: keyof FormState, value: string): void => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, ...(field === 'name' ? { name: undefined } : {}), ...(field === 'email' ? { email: undefined } : {}) }));
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (nextErrors.name !== undefined || nextErrors.email !== undefined) return;
    const values: ClientFormValues = {
      name: form.name,
      companyName: form.companyName,
      email: form.email,
      phone: form.phone,
      status: form.status,
      paymentTerms: form.paymentTerms,
      industry: form.industry,
      source: form.source,
    };
    if (mode === 'create') {
      create.create(values);
    } else {
      update.update(values);
    }
  };

  return (
    <ResponsiveOverlay open={open} onClose={onClose} label={mode === 'create' ? 'Add client' : 'Edit client'}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div>
          <h2 className="text-h2 text-foreground">
            {mode === 'create' ? 'Add client' : 'Edit client'}
          </h2>
          <p className="text-meta text-muted-foreground">
            {mode === 'create'
              ? 'Fast capture — only the name is required.'
              : 'Update the client details. Status is changed from the client page.'}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="client-name" className={LABEL_CLASS}>
            Name <span aria-hidden="true" className="text-pill-danger-text">*</span>
          </label>
          <Input
            id="client-name"
            value={form.name}
            onChange={(event) => setField('name', event.target.value)}
            placeholder="Acme Studios"
            autoComplete="off"
            aria-invalid={errors.name !== undefined}
            aria-describedby={errors.name !== undefined ? 'client-name-error' : undefined}
          />
          {errors.name !== undefined && (
            <p id="client-name-error" className={ERROR_CLASS}>
              {errors.name}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="client-company" className={LABEL_CLASS}>
            Company name
          </label>
          <Input
            id="client-company"
            value={form.companyName}
            onChange={(event) => setField('companyName', event.target.value)}
            placeholder="Optional"
            autoComplete="off"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="client-email" className={LABEL_CLASS}>
              Email
            </label>
            <Input
              id="client-email"
              type="email"
              inputMode="email"
              value={form.email}
              onChange={(event) => setField('email', event.target.value)}
              placeholder="Optional"
              autoComplete="off"
              aria-invalid={errors.email !== undefined}
              aria-describedby={errors.email !== undefined ? 'client-email-error' : undefined}
            />
            {errors.email !== undefined && (
              <p id="client-email-error" className={ERROR_CLASS}>
                {errors.email}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="client-phone" className={LABEL_CLASS}>
              Phone
            </label>
            <Input
              id="client-phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(event) => setField('phone', event.target.value)}
              placeholder="Optional"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {mode === 'create' && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="client-status" className={LABEL_CLASS}>
                Status
              </label>
              <select
                id="client-status"
                value={form.status}
                onChange={(event) => {
                  const next = event.target.value;
                  setForm((previous) => ({
                    ...previous,
                    status: isClientStatus(next) ? next : previous.status,
                  }));
                }}
                className={SELECT_CLASS}
              >
                {CLIENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {CLIENT_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="client-terms" className={LABEL_CLASS}>
              Payment terms
            </label>
            <Input
              id="client-terms"
              value={form.paymentTerms}
              onChange={(event) => setField('paymentTerms', event.target.value)}
              placeholder={mode === 'create' ? 'Optional — e.g. Net 15' : 'e.g. Net 15'}
              autoComplete="off"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="client-industry" className={LABEL_CLASS}>
              Industry
            </label>
            <Input
              id="client-industry"
              value={form.industry}
              onChange={(event) => setField('industry', event.target.value)}
              placeholder="Optional"
              autoComplete="off"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="client-source" className={LABEL_CLASS}>
              Source
            </label>
            <Input
              id="client-source"
              value={form.source}
              onChange={(event) => setField('source', event.target.value)}
              placeholder="Optional — e.g. Referral"
              autoComplete="off"
            />
          </div>
        </div>

        {inlineError !== null && (
          <div role="alert" className="rounded-sm bg-pill-danger p-3">
            <p className={ERROR_CLASS}>{inlineError}</p>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending
              ? mode === 'create'
                ? 'Adding…'
                : 'Saving…'
              : mode === 'create'
                ? 'Add client'
                : 'Save changes'}
          </Button>
        </div>
      </form>
    </ResponsiveOverlay>
  );
}
