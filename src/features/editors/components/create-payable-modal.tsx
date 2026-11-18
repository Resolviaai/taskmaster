import * as React from 'react';

import { ModalSheet, useToast } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { normalizeSupabaseError } from '@/lib/api';
import { COMMON_CURRENCIES } from '@/schemas/finance.schema';
import type { EditorProjectOption, EnrichedEditor } from '@/services/editors.service';
import { useCreateEditorPayable } from '../hooks/use-editors';

const SELECT_CLASS =
  'flex h-12 w-full rounded-sm border border-input bg-card px-3.5 text-body text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export interface CreatePayableModalProps {
  open: boolean;
  onClose: () => void;
  organizationId: string | undefined;
  defaultCurrency: string;
  preselectedEditorId?: string;
  editors: EnrichedEditor[];
  projects: EditorProjectOption[];
  onAddEditor?: () => void;
}

export function CreatePayableModal({
  open,
  onClose,
  organizationId,
  defaultCurrency,
  preselectedEditorId,
  editors,
  projects,
  onAddEditor,
}: CreatePayableModalProps) {
  const toast = useToast();
  const createMut = useCreateEditorPayable(organizationId);

  const [editorId, setEditorId] = React.useState('');
  const [projectId, setProjectId] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [dueDate, setDueDate] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setEditorId(preselectedEditorId || editors[0]?.id || '');
    setProjectId('');
    setDescription('');
    setAmount('');
    setCurrency(defaultCurrency || 'INR');
    setDueDate('');
    setError(null);
  }, [open, preselectedEditorId, editors, defaultCurrency]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await createMut.mutateAsync({
        editor_id: editorId,
        project_id: projectId || null,
        description,
        amount,
        currency,
        due_date: dueDate || null,
      });
      toast.success('Editor payable created.');
      onClose();
    } catch (err) {
      setError(normalizeSupabaseError(err).message);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="New editor payable"
      description="Track money owed to an editor. Record payouts against it to keep Finance reconciled."
      size="md"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={createMut.isPending}
            className="min-h-[44px]"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-payable-form"
            disabled={createMut.isPending || editors.length === 0}
            className="min-h-[44px]"
          >
            {createMut.isPending ? 'Creating…' : 'Create payable'}
          </Button>
        </div>
      }
    >
      <form id="create-payable-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-sm border border-red-600/30 bg-red-100/70 px-3.5 py-2.5 text-meta text-pill-danger-text dark:bg-red-600/15"
          >
            {error}
          </div>
        ) : null}

        {editors.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm bg-amber-100/80 p-3 text-meta text-foreground dark:bg-amber-600/15">
            <span>Add an editor to the roster first before logging a payable.</span>
            {onAddEditor ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onAddEditor}
                className="min-h-[44px] shrink-0"
              >
                Add editor
              </Button>
            ) : null}
          </div>
        ) : null}

        <div>
          <label htmlFor="ep-editor" className="mb-1.5 block text-[13px] font-semibold">
            Editor *
          </label>
          <select
            id="ep-editor"
            required
            value={editorId}
            onChange={(e) => setEditorId(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">Select editor…</option>
            {editors.map((ed) => (
              <option key={ed.id} value={ed.id}>
                {ed.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ep-project" className="mb-1.5 block text-[13px] font-semibold">
            Project (optional)
          </label>
          <select
            id="ep-project"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">No linked project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ep-desc" className="mb-1.5 block text-[13px] font-semibold">
            Work / deliverables description *
          </label>
          <Input
            id="ep-desc"
            required
            placeholder="e.g. 6 YouTube shorts — BlockEdge Nov batch"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="ep-amount" className="mb-1.5 block text-[13px] font-semibold">
              Amount *
            </label>
            <Input
              id="ep-amount"
              type="text"
              inputMode="decimal"
              required
              placeholder="15000"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/,/g, ''))}
              className="tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="ep-currency" className="mb-1.5 block text-[13px] font-semibold">
              Currency
            </label>
            <select
              id="ep-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className={SELECT_CLASS}
            >
              {COMMON_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ep-due" className="mb-1.5 block text-[13px] font-semibold">
              Due date
            </label>
            <Input
              id="ep-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>
      </form>
    </ModalSheet>
  );
}
