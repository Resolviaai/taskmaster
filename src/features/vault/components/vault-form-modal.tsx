import * as React from 'react';
import { ShieldAlert } from 'lucide-react';

import { ModalSheet, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppError } from '@/lib/api';
import { VAULT_SENSITIVITY_META } from '@/schemas/enums';
import {
  VAULT_SENSITIVITIES,
  createVaultItemSchema,
  type CreateVaultItemInput,
  type VaultSensitivity,
} from '@/schemas/vault.schema';
import type { VaultItemRow } from '@/services/vault.service';

export interface VaultFormModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialItem?: VaultItemRow | null;
  isSubmitting: boolean;
  onSubmit: (input: CreateVaultItemInput) => Promise<void>;
}

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[140px] w-full resize-y rounded-sm border border-input bg-card px-4 py-3 font-mono text-[13px] text-foreground placeholder:font-sans placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const CATEGORY_SUGGESTIONS = [
  'Tax & GST',
  'Banking & Payouts',
  'Entity & Legal',
  'Vendor Accounts',
  'Critical Links',
] as const;

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

function fromDateInput(val: string): string | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(`${trimmed}T23:59:59.000Z`);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toISOString();
}

export function VaultFormModal({
  open,
  onClose,
  mode,
  initialItem,
  isSubmitting,
  onSubmit,
}: VaultFormModalProps) {
  const toast = useToast();
  const [title, setTitle] = React.useState('');
  const [category, setCategory] = React.useState('');
  const [sensitivity, setSensitivity] = React.useState<VaultSensitivity>('confidential');
  const [expiresDate, setExpiresDate] = React.useState('');
  const [content, setContent] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const formId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialItem) {
      setTitle(initialItem.title);
      setCategory(initialItem.category ?? '');
      setSensitivity((initialItem.sensitivity as VaultSensitivity) ?? 'normal');
      setExpiresDate(toDateInput(initialItem.expires_at));
      setContent(initialItem.content ?? '');
    } else {
      setTitle('');
      setCategory('');
      setSensitivity('confidential');
      setExpiresDate('');
      setContent('');
    }
    setErrorMsg(null);
  }, [open, mode, initialItem]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload: CreateVaultItemInput = {
      title,
      category: category || null,
      sensitivity,
      expires_at: fromDateInput(expiresDate),
      content,
    };

    const parsed = createVaultItemSchema.safeParse(payload);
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
            : 'Unable to save vault item.';
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Add vault record' : 'Edit vault record'}
      description={
        mode === 'create'
          ? 'Every creation is versioned (v1) and logged in the audit trail.'
          : 'Saving creates an immutable new version snapshot and records an update log.'
      }
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting} className="min-h-[44px]">
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={isSubmitting} className="min-h-[44px]">
            {isSubmitting ? 'Saving…' : mode === 'create' ? 'Save to vault' : 'Save new version'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <div className="flex items-start gap-2.5 rounded-sm bg-pill-warn px-3.5 py-2.5 text-caption text-pill-warn-text">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Operational details only (GST, bank details, entity IDs). Never paste raw passwords or
            API keys here.
          </span>
        </div>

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
            placeholder="e.g., Resolvia GSTIN & PAN Registration"
            autoFocus
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${formId}-category`} className="block text-[13px] font-semibold text-foreground">
              Category
            </label>
            <Input
              id={`${formId}-category`}
              list={`${formId}-cat-list`}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g., Tax & GST"
            />
            <datalist id={`${formId}-cat-list`}>
              {CATEGORY_SUGGESTIONS.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${formId}-sensitivity`} className="block text-[13px] font-semibold text-foreground">
              Sensitivity
            </label>
            <select
              id={`${formId}-sensitivity`}
              value={sensitivity}
              onChange={(e) => setSensitivity(e.target.value as VaultSensitivity)}
              className={SELECT_CLASS}
            >
              {VAULT_SENSITIVITIES.map((level) => (
                <option key={level} value={level}>
                  {VAULT_SENSITIVITY_META[level].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-expires`} className="block text-[13px] font-semibold text-foreground">
            Expiration date <span className="font-normal text-muted-foreground">(optional — vault items are never deleted)</span>
          </label>
          <Input
            id={`${formId}-expires`}
            type="date"
            value={expiresDate}
            onChange={(e) => setExpiresDate(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${formId}-content`} className="block text-[13px] font-semibold text-foreground">
            Operational details <span className="text-red-600">*</span>
          </label>
          <textarea
            id={`${formId}-content`}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="GSTIN, IFSC, registered address, or critical operational reference…"
            className={TEXTAREA_CLASS}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
