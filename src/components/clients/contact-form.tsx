import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSession } from '@/hooks/use-session';
import {
  useAddClientContact,
  type ClientContactFormValues,
} from '@/hooks/use-client-contacts';
import { ResponsiveOverlay } from './centered-modal';

/**
 * Add-contact form (clients.md §4): name required, email / phone /
 * designation optional, is_primary checkbox. Add-only in v1 — no edit or
 * delete of contacts. Bottom sheet < 1024px, centered modal ≥ 1024px.
 */

const LABEL_CLASS = 'text-[13px] font-semibold leading-[18px] text-foreground';
const ERROR_CLASS = 'text-caption text-pill-danger-text';

interface FormState {
  name: string;
  email: string;
  phone: string;
  designation: string;
  isPrimary: boolean;
}

const EMPTY_FORM: FormState = { name: '', email: '', phone: '', designation: '', isPrimary: false };

interface FormErrors {
  name?: string;
  email?: string;
}

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  if (form.name.trim().length === 0) errors.name = 'Contact name is required.';
  const email = form.email.trim();
  if (email.length > 0 && !/^\S+@\S+\.\S+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  return errors;
}

export interface ContactFormSheetProps {
  open: boolean;
  onClose: () => void;
  clientId: string;
  clientName: string;
}

export function ContactFormSheet({ open, onClose, clientId, clientName }: ContactFormSheetProps) {
  const { user, organization } = useSession();
  const add = useAddClientContact({
    organizationId: organization?.id,
    clientId,
    onSuccess: onClose,
  });

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});

  // Reset exactly on the closed → open transition.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setForm(EMPTY_FORM);
      setErrors({});
      add.dismissInlineError();
    }
    wasOpen.current = open;
  }, [open, add.dismissInlineError]);

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (nextErrors.name !== undefined || nextErrors.email !== undefined) return;
    const values: ClientContactFormValues = {
      name: form.name,
      email: form.email,
      phone: form.phone,
      designation: form.designation,
      isPrimary: form.isPrimary,
    };
    add.add(values);
  };

  return (
    <ResponsiveOverlay
      open={open}
      onClose={onClose}
      label={`Add contact for ${clientName}`}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div>
          <h2 className="text-h2 text-foreground">Add contact</h2>
          <p className="text-meta text-muted-foreground">Who you talk to at {clientName}.</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="contact-name" className={LABEL_CLASS}>
            Name <span aria-hidden="true" className="text-pill-danger-text">*</span>
          </label>
          <Input
            id="contact-name"
            value={form.name}
            onChange={(event) => {
              setForm((previous) => ({ ...previous, name: event.target.value }));
              setErrors((previous) => ({ ...previous, name: undefined }));
            }}
            placeholder="e.g. Priya Sharma"
            autoComplete="off"
            aria-invalid={errors.name !== undefined}
            aria-describedby={errors.name !== undefined ? 'contact-name-error' : undefined}
          />
          {errors.name !== undefined && (
            <p id="contact-name-error" className={ERROR_CLASS}>
              {errors.name}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-email" className={LABEL_CLASS}>
              Email
            </label>
            <Input
              id="contact-email"
              type="email"
              inputMode="email"
              value={form.email}
              onChange={(event) => {
                setForm((previous) => ({ ...previous, email: event.target.value }));
                setErrors((previous) => ({ ...previous, email: undefined }));
              }}
              placeholder="Optional"
              autoComplete="off"
              aria-invalid={errors.email !== undefined}
              aria-describedby={errors.email !== undefined ? 'contact-email-error' : undefined}
            />
            {errors.email !== undefined && (
              <p id="contact-email-error" className={ERROR_CLASS}>
                {errors.email}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-phone" className={LABEL_CLASS}>
              Phone
            </label>
            <Input
              id="contact-phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(event) => setForm((previous) => ({ ...previous, phone: event.target.value }))}
              placeholder="Optional"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="contact-designation" className={LABEL_CLASS}>
            Designation
          </label>
          <Input
            id="contact-designation"
            value={form.designation}
            onChange={(event) =>
              setForm((previous) => ({ ...previous, designation: event.target.value }))
            }
            placeholder="Optional — e.g. Content lead"
            autoComplete="off"
          />
        </div>

        <label className="flex min-h-[44px] items-center gap-3 rounded-sm">
          <input
            type="checkbox"
            checked={form.isPrimary}
            onChange={(event) =>
              setForm((previous) => ({ ...previous, isPrimary: event.target.checked }))
            }
            className="h-5 w-5 rounded-xs border-border accent-primary"
          />
          <span className="text-body text-foreground">Primary contact</span>
        </label>

        {add.inlineError !== null && (
          <div role="alert" className="rounded-sm bg-pill-danger p-3">
            <p className={ERROR_CLASS}>{add.inlineError}</p>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={add.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={add.isPending}>
            {add.isPending ? 'Adding…' : 'Add contact'}
          </Button>
        </div>
      </form>
    </ResponsiveOverlay>
  );
}
