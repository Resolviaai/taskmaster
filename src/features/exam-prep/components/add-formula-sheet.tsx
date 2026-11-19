import * as React from 'react';
import { AlertCircle } from 'lucide-react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  JEE_SUBJECTS_CHAPTERS,
  RAILWAY_SUBJECTS_CHAPTERS,
  type CreateFormulaFactInput,
  type ExamType,
} from '@/schemas/exam-prep.schema';

export interface AddFormulaSheetProps {
  open: boolean;
  onClose: () => void;
  examType: ExamType;
  isSubmitting: boolean;
  onSubmit: (input: CreateFormulaFactInput) => Promise<void>;
}

export function AddFormulaSheet({
  open,
  onClose,
  examType,
  isSubmitting,
  onSubmit,
}: AddFormulaSheetProps) {
  const subjectsChapters = examType === 'jee' ? JEE_SUBJECTS_CHAPTERS : RAILWAY_SUBJECTS_CHAPTERS;

  const [subject, setSubject] = React.useState(subjectsChapters[0]?.subject ?? '');
  const [topic, setTopic] = React.useState(subjectsChapters[0]?.chapters[0] ?? '');
  const [title, setTitle] = React.useState('');
  const [content, setContent] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setTitle('');
      setContent('');
      setErrorMsg(null);
      setSubject(subjectsChapters[0]?.subject ?? '');
      setTopic(subjectsChapters[0]?.chapters[0] ?? '');
    }
  }, [open, subjectsChapters]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('Title / Formula name is required.');
      return;
    }
    if (!content.trim()) {
      setErrorMsg('Formula content or fact is required.');
      return;
    }

    try {
      await onSubmit({
        exam_type: examType,
        subject,
        topic,
        title: title.trim(),
        content: content.trim(),
        high_yield: true,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save formula.');
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={`Add ${examType === 'jee' ? 'Formula' : 'Key Fact / Formula'}`}
      description="Save a high-yield equation, theorem, or static GK fact for rapid revision."
      size="md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-formula-form"
            variant="primary"
            disabled={isSubmitting || !title.trim() || !content.trim()}
          >
            {isSubmitting ? 'Saving…' : 'Save to Vault'}
          </Button>
        </div>
      }
    >
      <form id="add-formula-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg ? (
          <div className="flex items-center gap-2 rounded-sm bg-rose-500/10 p-3 text-[12px] font-medium text-rose-500">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-foreground">Subject</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="flex h-11 w-full rounded-sm border border-input bg-card px-3 text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {subjectsChapters.map((s) => (
                <option key={s.subject} value={s.subject}>
                  {s.subject}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-foreground">Topic / Chapter</label>
            <Input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Rotational Motion, Indian Polity..."
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[12px] font-semibold text-foreground">Formula Name / Title</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              examType === 'jee'
                ? 'e.g. Moment of Inertia of Ring & Disc, Carnot Engine Efficiency...'
                : 'e.g. Ohm’s Law & Resistance in Parallel, Article 32 Fundamental Rights...'
            }
            required
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-[12px] font-semibold text-foreground">
            Equation / Rule / Key Fact
          </label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              examType === 'jee'
                ? 'e.g. I_cm = 1/2 M R^2. By parallel axis theorem: I = I_cm + M d^2\nEta = 1 - T_cold / T_hot'
                : 'e.g. Article 32: Right to Constitutional Remedies (Heart & Soul by Dr. Ambedkar). 5 Writs: Habeas Corpus, Mandamus, Prohibition, Quo-Warranto, Certiorari.'
            }
            className="flex min-h-[96px] w-full resize-y rounded-sm border border-input bg-card px-3 py-2 text-[13px] font-mono text-foreground placeholder:text-faint transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            rows={4}
            required
          />
        </div>
      </form>
    </ModalSheet>
  );
}
