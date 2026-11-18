import * as React from 'react';
import { Calendar, UserCheck } from 'lucide-react';

import { ModalSheet, PriorityPill } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  TASK_TYPES,
  TASK_TYPE_META,
  type TaskPriority,
  type TaskType,
} from '@/schemas/enums';
import {
  convertVoiceNoteToTaskSchema,
  type ConvertVoiceNoteToTaskInput,
} from '@/schemas/voice-notes.schema';
import type { FounderMember } from '@/services/tasks.service';
import {
  buildTaskDescriptionFromVoiceNote,
  type EnrichedVoiceNote,
} from '@/features/voice-notes/utils/voice-notes-helpers';
import {
  datetimeLocalValueToIso,
  isoToDatetimeLocalValue,
} from '@/features/tasks/utils/task-helpers';

export interface ConvertVoiceNoteToTaskSheetProps {
  open: boolean;
  onClose: () => void;
  entry: EnrichedVoiceNote | null;
  currentUserId: string | null;
  founders: readonly FounderMember[];
  isSubmitting: boolean;
  onConvert: (input: ConvertVoiceNoteToTaskInput) => Promise<void>;
}

function buildPresetDatetime(daysAhead: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, minute, 0, 0);
  return isoToDatetimeLocalValue(d.toISOString());
}

export function ConvertVoiceNoteToTaskSheet({
  open,
  onClose,
  entry,
  currentUserId,
  founders,
  isSubmitting,
  onConvert,
}: ConvertVoiceNoteToTaskSheetProps) {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [priority, setPriority] = React.useState<TaskPriority>('medium');
  const [taskType, setTaskType] = React.useState<TaskType>('general');
  const [dueLocal, setDueLocal] = React.useState('');
  const [estimatedMinutes, setEstimatedMinutes] = React.useState('');
  const [assigneeIds, setAssigneeIds] = React.useState<string[]>([]);
  const [isPromised, setIsPromised] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !entry) return;
    setTitle(entry.note.title ?? 'Follow up on voice note');
    setDescription(
      buildTaskDescriptionFromVoiceNote(
        entry.note,
        entry.recorder?.fullName ?? entry.recorder?.email ?? null,
      ),
    );
    setPriority('medium');
    setTaskType('general');
    setDueLocal('');
    setEstimatedMinutes('');
    setAssigneeIds(currentUserId ? [currentUserId] : []);
    setIsPromised(false);
    setErrorMsg(null);
  }, [open, entry, currentUserId]);

  const toggleAssignee = (uid: string) => {
    setAssigneeIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entry) return;
    setErrorMsg(null);

    const payload: ConvertVoiceNoteToTaskInput = {
      voice_note_id: entry.note.id,
      title,
      description,
      priority,
      task_type: taskType,
      due_at: datetimeLocalValueToIso(dueLocal),
      estimated_minutes: estimatedMinutes ? Number(estimatedMinutes) : null,
      assignee_ids: assigneeIds,
      is_promised_commitment: isPromised,
    };

    const parsed = convertVoiceNoteToTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Review the task fields.');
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
      title="Convert voice note to task"
      description="Creates a tracked task while keeping the original audio memo intact."
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="vn-convert-task-form"
            variant="primary"
            disabled={isSubmitting || !title.trim()}
          >
            {isSubmitting ? 'Creating…' : 'Create task'}
          </Button>
        </div>
      }
    >
      <form id="vn-convert-task-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-sm bg-pill-danger px-3.5 py-2.5 text-meta font-medium text-pill-danger-text"
          >
            {errorMsg}
          </div>
        ) : null}

        <div>
          <label htmlFor="vn-task-title" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Task title
          </label>
          <Input
            id="vn-task-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
          />
        </div>

        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-foreground">Priority</span>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Task priority">
            {TASK_PRIORITIES.map((level) => {
              const active = priority === level;
              return (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPriority(level)}
                  className={cn(
                    'flex min-h-[44px] items-center justify-center rounded-sm border px-2 transition-all',
                    active
                      ? 'border-green-600 bg-accent/60 shadow-card dark:border-green-400'
                      : 'border-border bg-card hover:bg-secondary',
                  )}
                >
                  <PriorityPill priority={level} />
                  <span className="sr-only">{TASK_PRIORITY_META[level].label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="vn-task-due" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Due date & time (optional)
            </label>
            <Input
              id="vn-task-due"
              type="datetime-local"
              value={dueLocal}
              onChange={(e) => setDueLocal(e.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setDueLocal(buildPresetDatetime(0, 18, 0))}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[12px] font-medium text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Today 6 PM
              </button>
              <button
                type="button"
                onClick={() => setDueLocal(buildPresetDatetime(1, 11, 0))}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[12px] font-medium text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Tomorrow 11 AM
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="vn-task-type" className="mb-1.5 block text-[13px] font-semibold text-foreground">
              Category
            </label>
            <select
              id="vn-task-type"
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as TaskType)}
              className="flex h-12 w-full rounded-sm border border-input bg-card px-3 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {TASK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TASK_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="vn-task-est" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Estimated duration in minutes (optional)
          </label>
          <Input
            id="vn-task-est"
            type="number"
            min={5}
            max={10080}
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
            placeholder="e.g. 60"
          />
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-sm border border-border bg-secondary/50 px-3.5 py-2.5">
          <input
            type="checkbox"
            checked={isPromised}
            onChange={(e) => setIsPromised(e.target.checked)}
            className="mt-0.5 h-5 w-5 rounded border-input accent-green-700"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-foreground">
              Promised commitment to client
            </span>
            <span className="block text-[12px] text-muted-foreground">
              Triggers AI escalation vigilance if untouched.
            </span>
          </span>
        </label>

        {founders.length > 0 ? (
          <div>
            <span className="mb-1.5 block text-[13px] font-semibold text-foreground">Assign to</span>
            <div className="flex flex-wrap gap-2">
              {founders.map((founder) => {
                const selected = assigneeIds.includes(founder.userId);
                const label = founder.fullName ?? founder.email ?? 'Founder';
                return (
                  <button
                    key={founder.userId}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleAssignee(founder.userId)}
                    className={cn(
                      'inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-colors',
                      selected
                        ? 'border-green-600 bg-accent text-accent-foreground dark:border-green-400'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div>
          <label htmlFor="vn-task-desc" className="mb-1.5 block text-[13px] font-semibold text-foreground">
            Task description
          </label>
          <textarea
            id="vn-task-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-sm border border-input bg-card px-3.5 py-2.5 text-body text-foreground focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </form>
    </ModalSheet>
  );
}
