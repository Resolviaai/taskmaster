import * as React from 'react';
import { AlertCircle } from 'lucide-react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  JEE_BOOKS,
  JEE_SUBJECTS_CHAPTERS,
  MISTAKE_ERROR_TYPES,
  RAILWAY_BOOKS,
  RAILWAY_SUBJECTS_CHAPTERS,
  type CreateMistakeInput,
  type ExamType,
  type MistakeErrorType,
} from '@/schemas/exam-prep.schema';

export interface AddMistakeSheetProps {
  open: boolean;
  onClose: () => void;
  examType: ExamType;
  isSubmitting: boolean;
  onSubmit: (input: CreateMistakeInput) => Promise<void>;
}

const ERROR_TYPE_LABELS: Record<MistakeErrorType, string> = {
  calculation: 'Calculation / Silly Mistake (गणना त्रुटि)',
  conceptual: 'Conceptual Gap (अवधारणा में कमी)',
  formula: 'Formula / Identity Forgotten (सूत्र भूल गए)',
  misread: 'Misread Question / Trap Option (प्रश्न गलत पढ़ा)',
  time_rush: 'Time Pressure / Panic (समय की जल्दबाजी)',
  other: 'Other Error',
};

const SELECT_CLASS =
  'flex h-11 w-full rounded-sm border border-input bg-card px-3 text-[13px] text-foreground transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

const TEXTAREA_CLASS =
  'flex min-h-[72px] w-full resize-y rounded-sm border border-input bg-card px-3 py-2 text-[13px] text-foreground placeholder:text-faint transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring';

export function AddMistakeSheet({
  open,
  onClose,
  examType,
  isSubmitting,
  onSubmit,
}: AddMistakeSheetProps) {
  const books = examType === 'jee' ? JEE_BOOKS : RAILWAY_BOOKS;
  const subjectsChapters = examType === 'jee' ? JEE_SUBJECTS_CHAPTERS : RAILWAY_SUBJECTS_CHAPTERS;

  const [subject, setSubject] = React.useState(subjectsChapters[0]?.subject ?? '');
  const [topic, setTopic] = React.useState(subjectsChapters[0]?.chapters[0] ?? '');
  const [bookName, setBookName] = React.useState<string>(books[0] ?? '');
  const [customBook, setCustomBook] = React.useState('');
  const [pageNumber, setPageNumber] = React.useState('');
  const [questionNumber, setQuestionNumber] = React.useState('');
  const [errorType, setErrorType] = React.useState<MistakeErrorType>('calculation');
  const [description, setDescription] = React.useState('');
  const [myMistake, setMyMistake] = React.useState('');
  const [correctConcept, setCorrectConcept] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Synchronize chapters when subject changes
  const availableChapters = React.useMemo(() => {
    const found = subjectsChapters.find((s) => s.subject === subject);
    return found ? found.chapters : [];
  }, [subject, subjectsChapters]);

  React.useEffect(() => {
    if (availableChapters[0] && !availableChapters.includes(topic)) {
      setTopic(availableChapters[0]);
    }
  }, [availableChapters, topic]);

  React.useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setPageNumber('');
      setQuestionNumber('');
      setDescription('');
      setMyMistake('');
      setCorrectConcept('');
      setCustomBook('');
      setBookName(books[0] ?? '');
      setSubject(subjectsChapters[0]?.subject ?? '');
      setTopic(subjectsChapters[0]?.chapters[0] ?? '');
    }
  }, [open, books, subjectsChapters]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const resolvedBook =
      bookName === 'Other / Test Series' || bookName === 'Other / Coaching Sheet'
        ? customBook.trim() || 'Custom Book / Test Paper'
        : bookName;

    if (!pageNumber.trim()) {
      setErrorMsg('Page number is required.');
      return;
    }
    if (!questionNumber.trim()) {
      setErrorMsg('Question number or identifier is required.');
      return;
    }
    if (!description.trim()) {
      setErrorMsg('Please describe or summarize the question.');
      return;
    }
    if (!myMistake.trim()) {
      setErrorMsg('Please explain what mistake you made.');
      return;
    }
    if (!correctConcept.trim()) {
      setErrorMsg('Please write the correct concept or solution.');
      return;
    }

    try {
      await onSubmit({
        exam_type: examType,
        subject,
        topic,
        book_name: resolvedBook,
        page_number: pageNumber.trim(),
        question_number: questionNumber.trim(),
        error_type: errorType,
        description: description.trim(),
        my_mistake: myMistake.trim(),
        correct_concept: correctConcept.trim(),
        status: 'needs_revision',
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save mistake entry.');
    }
  };

  const isCustomBook =
    bookName === 'Other / Test Series' || bookName === 'Other / Coaching Sheet';

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={`Log ${examType === 'jee' ? 'JEE' : 'Railway'} Mistake`}
      description="Record problem source, page number, what went wrong, and correct approach."
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-mistake-form"
            variant="primary"
            disabled={isSubmitting || !pageNumber.trim() || !questionNumber.trim()}
          >
            {isSubmitting ? 'Saving…' : 'Add to Mistakes Notebook'}
          </Button>
        </div>
      }
    >
      <form id="add-mistake-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg ? (
          <div className="flex items-center gap-2 rounded-sm bg-rose-500/10 p-3 text-[12px] font-medium text-rose-500">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {/* Book Source & Question coordinates */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-3">
            <label className="text-[12px] font-semibold text-foreground">
              Book / Practice Material
            </label>
            <select
              value={bookName}
              onChange={(e) => setBookName(e.target.value)}
              className={SELECT_CLASS}
            >
              {books.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {isCustomBook ? (
            <div className="space-y-1.5 sm:col-span-3">
              <label className="text-[12px] font-semibold text-foreground">
                Enter Custom Book / Source Name
              </label>
              <Input
                value={customBook}
                onChange={(e) => setCustomBook(e.target.value)}
                placeholder="e.g. Resonance DPP #4, Testbook Mock #12..."
                required
              />
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-foreground">Page Number</label>
            <Input
              value={pageNumber}
              onChange={(e) => setPageNumber(e.target.value)}
              placeholder="e.g. 142 or Pg 88"
              required
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-[12px] font-semibold text-foreground">
              Question Number / Label
            </label>
            <Input
              value={questionNumber}
              onChange={(e) => setQuestionNumber(e.target.value)}
              placeholder="e.g. Q24 (b), Objective II Q3, Ex 4.2"
              required
            />
          </div>
        </div>

        {/* Subject & Chapter */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-foreground">Subject</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className={SELECT_CLASS}
            >
              {subjectsChapters.map((s) => (
                <option key={s.subject} value={s.subject}>
                  {s.subject}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-foreground">Chapter / Topic</label>
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className={SELECT_CLASS}
            >
              {availableChapters.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Error Type */}
        <div className="space-y-1.5">
          <label className="text-[12px] font-semibold text-foreground">Mistake Type</label>
          <select
            value={errorType}
            onChange={(e) => setErrorType(e.target.value as MistakeErrorType)}
            className={SELECT_CLASS}
          >
            {MISTAKE_ERROR_TYPES.map((et) => (
              <option key={et} value={et}>
                {ERROR_TYPE_LABELS[et]}
              </option>
            ))}
          </select>
        </div>

        {/* Problem Statement */}
        <div className="space-y-1.5">
          <label className="text-[12px] font-semibold text-foreground">
            Question Summary / Key Conditions
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Briefly state what the question asked and given values..."
            className={TEXTAREA_CLASS}
            rows={2}
            required
          />
        </div>

        {/* What went wrong & Correct approach */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-rose-500">
              What went wrong? (My Mistake)
            </label>
            <textarea
              value={myMistake}
              onChange={(e) => setMyMistake(e.target.value)}
              placeholder="e.g. Forgot minus sign in integration, misread 'not correct'..."
              className={TEXTAREA_CLASS}
              rows={3}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-emerald-500">
              Correct Concept / Solution
            </label>
            <textarea
              value={correctConcept}
              onChange={(e) => setCorrectConcept(e.target.value)}
              placeholder="e.g. Apply conservation of angular momentum about hinge point..."
              className={TEXTAREA_CLASS}
              rows={3}
              required
            />
          </div>
        </div>
      </form>
    </ModalSheet>
  );
}
