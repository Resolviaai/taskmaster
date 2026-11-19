import * as React from 'react';
import { AlertCircle } from 'lucide-react';

import { ModalSheet } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { CreateMockTestInput, ExamType } from '@/schemas/exam-prep.schema';

export interface AddMockTestSheetProps {
  open: boolean;
  onClose: () => void;
  examType: ExamType;
  isSubmitting: boolean;
  onSubmit: (input: CreateMockTestInput) => Promise<void>;
}

export function AddMockTestSheet({
  open,
  onClose,
  examType,
  isSubmitting,
  onSubmit,
}: AddMockTestSheetProps) {
  const defaultTotalMarks = examType === 'jee' ? 300 : 100;

  const [testName, setTestName] = React.useState('');
  const [testDate, setTestDate] = React.useState(new Date().toISOString().split('T')[0] ?? '');
  const [totalMarks, setTotalMarks] = React.useState(defaultTotalMarks);
  const [marksObtained, setMarksObtained] = React.useState<number | ''>('');
  const [correctCount, setCorrectCount] = React.useState<number | ''>('');
  const [incorrectCount, setIncorrectCount] = React.useState<number | ''>('');
  const [unattemptedCount, setUnattemptedCount] = React.useState<number | ''>('');
  const [notes, setNotes] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setTestName('');
      setTestDate(new Date().toISOString().split('T')[0] ?? '');
      setTotalMarks(defaultTotalMarks);
      setMarksObtained('');
      setCorrectCount('');
      setIncorrectCount('');
      setUnattemptedCount('');
      setNotes('');
      setErrorMsg(null);
    }
  }, [open, defaultTotalMarks]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!testName.trim()) {
      setErrorMsg('Test name is required.');
      return;
    }
    if (marksObtained === '') {
      setErrorMsg('Marks obtained is required.');
      return;
    }
    if (correctCount === '') {
      setErrorMsg('Correct questions count is required.');
      return;
    }
    if (incorrectCount === '') {
      setErrorMsg('Incorrect questions count is required.');
      return;
    }

    try {
      await onSubmit({
        exam_type: examType,
        test_name: testName.trim(),
        test_date: testDate,
        total_marks: Number(totalMarks),
        marks_obtained: Number(marksObtained),
        correct_count: Number(correctCount),
        incorrect_count: Number(incorrectCount),
        unattempted_count: Number(unattemptedCount) || 0,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record mock test.');
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={`Log ${examType === 'jee' ? 'JEE' : 'Railway'} Mock Test`}
      description="Record test score, accuracy %, negative marks, and analytical takeaways."
      size="md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-mock-test-form"
            variant="primary"
            disabled={isSubmitting || !testName.trim() || marksObtained === ''}
          >
            {isSubmitting ? 'Saving…' : 'Save Mock Test'}
          </Button>
        </div>
      }
    >
      <form id="add-mock-test-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg ? (
          <div className="flex items-center gap-2 rounded-sm bg-rose-500/10 p-3 text-[12px] font-medium text-rose-500">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label className="text-[12px] font-semibold text-foreground">Mock Test Name / Source</label>
          <Input
            value={testName}
            onChange={(e) => setTestName(e.target.value)}
            placeholder={
              examType === 'jee'
                ? 'e.g. Allen Score-1 Full Syllabus, MathonGo Test #4...'
                : 'e.g. Testbook RRB NTPC Mock #7, Kiran Model Paper...'
            }
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-foreground">Test Date</label>
            <Input
              type="date"
              value={testDate}
              onChange={(e) => setTestDate(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-foreground">Total Marks</label>
            <Input
              type="number"
              value={totalMarks}
              onChange={(e) => setTotalMarks(Number(e.target.value))}
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[12px] font-semibold text-foreground">Marks Obtained</label>
          <Input
            type="number"
            step="any"
            value={marksObtained}
            onChange={(e) => setMarksObtained(e.target.value === '' ? '' : Number(e.target.value))}
            placeholder="e.g. 184 or 72.5"
            required
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-emerald-500">Correct Qs</label>
            <Input
              type="number"
              value={correctCount}
              onChange={(e) => setCorrectCount(e.target.value === '' ? '' : Number(e.target.value))}
              placeholder="e.g. 48"
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-rose-500">Incorrect Qs</label>
            <Input
              type="number"
              value={incorrectCount}
              onChange={(e) =>
                setIncorrectCount(e.target.value === '' ? '' : Number(e.target.value))
              }
              placeholder="e.g. 12"
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-muted-foreground">Unattempted</label>
            <Input
              type="number"
              value={unattemptedCount}
              onChange={(e) =>
                setUnattemptedCount(e.target.value === '' ? '' : Number(e.target.value))
              }
              placeholder="e.g. 15"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[12px] font-semibold text-foreground">Post-Test Analysis Notes</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What went wrong? E.g. Speed was slow in Section B, lost 12 marks to negative marking in Physics..."
            className="flex min-h-[72px] w-full resize-y rounded-sm border border-input bg-card px-3 py-2 text-[13px] text-foreground placeholder:text-faint transition-colors focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-ring"
            rows={3}
          />
        </div>
      </form>
    </ModalSheet>
  );
}
