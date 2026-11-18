import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS } from '@/hooks/use-tasks-shared';
import { useCreateQuickTask } from '@/hooks/use-task-detail';
import { Field, TaskDateTimeInput, TaskSelect } from './task-form-fields';

/**
 * QuickAddSheet (tasks.md §4) — minimal capture: title (required, autofocus),
 * optional due date+time, priority (default medium) and a clearable
 * "assign to me" toggle (default on, owner preference for §9.5).
 *
 * Opens when the URL carries `?quick-add=1` (the shell FAB and the sidebar's
 * Quick add both navigate there — the page clears the param). Creates with
 * status 'todo', task_type 'general', sort_order 0, created_by/updated_by =
 * the current founder.
 */
export interface QuickAddSheetProps {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  userId: string;
  timeZone: string;
  currentUserFullName: string | null;
  currentUserEmail: string | null;
}

export function QuickAddSheet({
  open,
  onClose,
  organizationId,
  userId,
  timeZone,
  currentUserFullName,
  currentUserEmail,
}: QuickAddSheetProps) {
  const create = useCreateQuickTask({ organizationId, userId, timeZone });
  const [title, setTitle] = useState('');
  const [dueWall, setDueWall] = useState('');
  const [priority, setPriority] = useState<string>('medium');
  const [assignSelf, setAssignSelf] = useState(true);
  const [awaitingCreate, setAwaitingCreate] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  // Fresh form every time the sheet opens.
  useEffect(() => {
    if (!open) return;
    setTitle('');
    setDueWall('');
    setPriority('medium');
    setAssignSelf(true);
    create.dismissError();
    const focusTimer = window.setTimeout(() => titleInputRef.current?.focus(), 60);
    return () => window.clearTimeout(focusTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Close only once the create settles successfully — failures stay visible.
  useEffect(() => {
    if (!awaitingCreate) return;
    if (create.creating) return;
    setAwaitingCreate(false);
    if (create.error === null) onClose();
  }, [awaitingCreate, create.creating, create.error, onClose]);

  const firstName = (currentUserFullName?.trim() || currentUserEmail?.split('@')[0] || '')
    .split(/\s+/)[0] ?? '';

  const submit = (): void => {
    const trimmed = title.trim();
    if (trimmed.length === 0) return;
    setAwaitingCreate(true);
    create.create({
      title: trimmed,
      priority,
      dueWall: dueWall.length === 0 ? null : dueWall,
      assignSelf,
    });
  };

  return (
    <BottomSheet open={open} onClose={onClose} label="Quick add task" footer={
      <div className="flex gap-2">
        <Button variant="secondary" className="h-11 flex-1" onClick={onClose} disabled={create.creating}>
          Cancel
        </Button>
        <Button
          className="h-11 flex-1"
          onClick={submit}
          disabled={title.trim().length === 0 || create.creating}
        >
          {create.creating ? 'Adding…' : 'Add task'}
        </Button>
      </div>
    }>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label="Title" htmlFor="quick-add-title">
          <Input
            id="quick-add-title"
            ref={titleInputRef}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="What needs doing?"
            autoComplete="off"
          />
        </Field>

        <Field label="Due (optional)" htmlFor="quick-add-due" hint="Times are read in the workspace timezone.">
          <TaskDateTimeInput
            id="quick-add-due"
            value={dueWall}
            onChange={(event) => setDueWall(event.target.value)}
          />
        </Field>

        <Field label="Priority" htmlFor="quick-add-priority">
          <TaskSelect
            id="quick-add-priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          >
            {TASK_PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {TASK_PRIORITY_LABELS[value] ?? value}
              </option>
            ))}
          </TaskSelect>
        </Field>

        <button
          type="button"
          role="switch"
          aria-checked={assignSelf}
          onClick={() => setAssignSelf((prev) => !prev)}
          className={cn(
            'flex min-h-[44px] items-center gap-2 rounded-sm border px-3 text-left text-body transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            assignSelf ? 'border-green-500 bg-accent text-accent-foreground' : 'border-input bg-card text-foreground',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
              assignSelf ? 'border-primary bg-primary text-primary-foreground' : 'border-faint',
            )}
          >
            {assignSelf && <Check className="h-3 w-3" />}
          </span>
          {assignSelf ? `Assigned to ${firstName.length > 0 ? firstName : 'you'}` : 'Assign to me'}
        </button>

        {create.error !== null && (
          <p role="alert" className="text-meta font-medium text-pill-danger-text">
            {create.error}
          </p>
        )}
      </form>
    </BottomSheet>
  );
}
